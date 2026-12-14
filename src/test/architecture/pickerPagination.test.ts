import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");

type PickerRule = "eager-infinite-pagination" | "unbounded-picker-loading" | "remote-picker-without-open" | "picker-page-size";

/**
 * R5, desplegables de a 20 (paso 16 de la revisión integral del 12/12, AB-349): lo que ya violaba una regla cuando se escribió,
 * por archivo y con su ticket. Si un archivo listado deja de violar su regla, el test falla para que la entrada no quede abierta.
 */
const KNOWN_PICKER_DEBT: Readonly<Record<string, { rule: PickerRule; ticket: `AB-${number}` }>> = {
  // «es» de una condición sobre un catálogo: el detalle y la primera página de opciones se piden con la lista cerrada.
  "features/business-forms/components/ConditionSettings.tsx": { rule: "remote-picker-without-open", ticket: "AB-362" },
  // Los formularios de una carpeta: la primera página de la lista se pide al abrir el diálogo, no la lista. También pide de a 50
  // (`useFolderFormChoices`, con `useQuery`), que `picker-page-size` no ve.
  "features/business-forms/components/FolderFormsDialog.tsx": { rule: "remote-picker-without-open", ticket: "AB-362" },
  // La persona de muestra de los filtros de un catálogo llega en `filters/options`, que la página pide al montarse.
  "features/business-forms/pages/CatalogFiltersEditorPage.tsx": { rule: "remote-picker-without-open", ticket: "AB-362" },
  // El formulario para mandar por WhatsApp: la primera página se pide al abrir el diálogo, no la lista.
  "features/whatsapp/components/FormComposer.tsx": { rule: "remote-picker-without-open", ticket: "AB-363" },
  // Las opciones de un dato de catálogo de una persona, de a 50.
  "features/business-forms/hooks/usePersonData.ts": { rule: "picker-page-size", ticket: "AB-362" },
  // Las opciones de una pregunta de catálogo para quien carga, de a 50 (`fetchFormEntryOptions`).
  "features/business-forms/hooks/useFormEntry.ts": { rule: "picker-page-size", ticket: "AB-362" },
};

const PAGE_SIZE = 20;
/** Lo que pide la página siguiente: el de TanStack Query y el de `Picker`. */
const PAGING_CALLS = new Set(["fetchNextPage", "onLoadMore"]);
const HAS_NEXT = new Set(["hasNextPage", "hasNext"]);
const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect"]);

function productionFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "test" ? [] : productionFiles(fullPath);
    }

    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") && !entry.name.endsWith(".d.ts")
      ? [fullPath]
      : [];
  });
}

function resolveLocalModulePath(importerRelativePath: string, specifier: string): string | null {
  let basePath: string;
  if (specifier.startsWith("@/")) {
    basePath = path.join(root, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    basePath = path.resolve(root, path.dirname(importerRelativePath), specifier);
  } else {
    return null;
  }

  for (const candidate of [`${basePath}.ts`, `${basePath}.tsx`, path.join(basePath, "index.ts"), path.join(basePath, "index.tsx")]) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

/** Quita paréntesis, `as`, `satisfies` y `!`: `50 as const` sigue siendo 50. */
function unwrap(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current)
    || ts.isNonNullExpression(current) || ts.isTypeAssertionExpression(current)) {
    current = current.expression;
  }
  return current;
}

function propertyName(name: ts.PropertyName): string | null {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
}

/** El nombre de lo que se llama cuando es un identificador suelto: `useEffect(...)`, `fetchPage(...)`. */
function calleeName(call: ts.CallExpression): string | null {
  const callee = unwrap(call.expression);
  return ts.isIdentifier(callee) ? callee.text : null;
}

/** Las declaraciones con nombre de un archivo: la función, o el valor inicial de la variable. */
function declarationsOf(sourceFile: ts.SourceFile): Map<string, ts.Node> {
  const declarations = new Map<string, ts.Node>();
  function collect(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name) {
      declarations.set(node.name.text, node);
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      declarations.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, collect);
  }
  collect(sourceFile);
  return declarations;
}

/** El primer `pageSize` con un número que no es 20, o nada; `declarations` resuelve las constantes. */
function offendingPageSize(node: ts.Node, declarations: ReadonlyMap<string, ts.Node>): ts.Node | null {
  function numberOf(expression: ts.Expression, seen: Set<string>): number | null {
    const value = unwrap(expression);
    if (ts.isNumericLiteral(value)) return Number(value.text);
    if (ts.isStringLiteral(value) && /^\d+$/.test(value.text)) return Number(value.text);
    if (ts.isIdentifier(value) && !seen.has(value.text)) {
      const initializer = declarations.get(value.text);
      seen.add(value.text);
      return initializer && ts.isExpression(initializer) ? numberOf(initializer, seen) : null;
    }
    return null;
  }

  let found: ts.Node | null = null;
  function walk(current: ts.Node) {
    if (found) return;
    const size = ts.isPropertyAssignment(current) && propertyName(current.name) === "pageSize"
      ? numberOf(current.initializer, new Set())
      : ts.isShorthandPropertyAssignment(current) && current.name.text === "pageSize"
        ? numberOf(current.name, new Set())
        : null;
    if (size !== null && size !== PAGE_SIZE) {
      found = current;
      return;
    }
    ts.forEachChild(current, walk);
  }
  walk(node);
  return found;
}

const importedPageSizeCache = new Map<string, boolean>();

/** Si la función exportada `name` del módulo pide con un `pageSize` que no es 20 (un salto: no sigue sus propias llamadas). */
function importedFunctionUsesOtherPageSize(modulePath: string, name: string): boolean {
  const cacheKey = `${modulePath}#${name}`;
  const cached = importedPageSizeCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const sourceFile = ts.createSourceFile(modulePath, readFileSync(modulePath, "utf8"), ts.ScriptTarget.Latest, true);
  const declarations = declarationsOf(sourceFile);
  const declaration = declarations.get(name);
  const result = declaration !== undefined && offendingPageSize(declaration, declarations) !== null;
  importedPageSizeCache.set(cacheKey, result);
  return result;
}

interface Finding { readonly node: ts.Node; readonly rule: PickerRule }

function findPickerViolations(relativePath: string, source: string): { sourceFile: ts.SourceFile; findings: Finding[] } {
  const sourceFile = ts.createSourceFile(relativePath, source, ts.ScriptTarget.Latest, true);
  const declarations = declarationsOf(sourceFile);
  const findings: Finding[] = [];

  // Los alias: `const { fetchNextPage: more } = list`, `import { useEffect as useMount } from "react"`, `import { Picker as Choice }`.
  const pagingAliases = new Set<string>();
  const hasNextAliases = new Set<string>();
  const effectHooks = new Set(EFFECT_HOOKS);
  const infiniteQueryHooks = new Set(["useInfiniteQuery"]);
  const pickerTags = new Set(["Picker"]);
  const importedFunctions = new Map<string, { modulePath: string; name: string }>();

  function collectAliases(node: ts.Node) {
    if (ts.isBindingElement(node) && node.propertyName && ts.isIdentifier(node.name)) {
      const original = propertyName(node.propertyName);
      if (original && PAGING_CALLS.has(original)) pagingAliases.add(node.name.text);
      if (original && HAS_NEXT.has(original)) hasNextAliases.add(node.name.text);
    }

    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.importClause?.namedBindings
      && ts.isNamedImports(node.importClause.namedBindings) && !node.importClause.isTypeOnly) {
      const specifier = node.moduleSpecifier.text;
      const modulePath = resolveLocalModulePath(relativePath, specifier);
      for (const element of node.importClause.namedBindings.elements) {
        if (element.isTypeOnly) continue;
        const imported = (element.propertyName ?? element.name).text;
        const local = element.name.text;
        if (specifier === "react" && EFFECT_HOOKS.has(imported)) effectHooks.add(local);
        if (specifier === "@tanstack/react-query" && imported === "useInfiniteQuery") infiniteQueryHooks.add(local);
        if (imported === "Picker") pickerTags.add(local);
        if (modulePath) importedFunctions.set(local, { modulePath, name: imported });
      }
    }

    ts.forEachChild(node, collectAliases);
  }
  collectAliases(sourceFile);

  const isFunctionLike = (node: ts.Node) => ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node);

  /** `list.fetchNextPage`, `fetchNextPage`, `onLoadMore` o una constante que vale eso. */
  function isPagingReference(expression: ts.Expression, seen: Set<string>): boolean {
    const value = unwrap(expression);
    if (ts.isPropertyAccessExpression(value)) return PAGING_CALLS.has(value.name.text);
    if (!ts.isIdentifier(value)) return false;
    if (PAGING_CALLS.has(value.text) || pagingAliases.has(value.text)) return true;
    const initializer = declarations.get(value.text);
    if (!initializer || isFunctionLike(initializer) || !ts.isExpression(initializer) || seen.has(value.text)) return false;
    seen.add(value.text);
    return isPagingReference(initializer, seen);
  }

  /** Si `node` pide la página siguiente, directo o por una función local que llama. */
  function callsPaging(node: ts.Node, seen: Set<string>): boolean {
    let found = false;
    function walk(current: ts.Node) {
      if (found) return;
      if (ts.isCallExpression(current)) {
        if (isPagingReference(current.expression, new Set())) {
          found = true;
          return;
        }
        const callee = calleeName(current);
        if (callee !== null && !seen.has(callee)) {
          const declaration = declarations.get(callee);
          seen.add(callee);
          if (declaration && callsPaging(declaration, seen)) {
            found = true;
            return;
          }
        }
      }
      ts.forEachChild(current, walk);
    }
    walk(node);
    return found;
  }

  /** Si la expresión menciona `hasNextPage` o `hasNext`, también por una constante local. `list.loading` no se resuelve. */
  function mentionsHasNext(node: ts.Node, seen: Set<string>): boolean {
    if (ts.isIdentifier(node)) {
      if (HAS_NEXT.has(node.text) || hasNextAliases.has(node.text)) return true;
      const declaration = declarations.get(node.text);
      if (!declaration || seen.has(node.text)) return false;
      seen.add(node.text);
      return mentionsHasNext(declaration, seen);
    }
    if (ts.isPropertyAccessExpression(node)) {
      if (HAS_NEXT.has(node.name.text)) return true;
      return ts.isIdentifier(unwrap(node.expression)) ? false : mentionsHasNext(node.expression, seen);
    }
    return ts.forEachChild(node, child => mentionsHasNext(child, seen) || undefined) ?? false;
  }

  /** Las props de un `<Picker>`, también las de un `{...field}` declarado en el archivo: nombre → expresión y dónde está. */
  function pickerProps(element: ts.JsxOpeningLikeElement): Map<string, { value: ts.Expression | null; at: ts.Node }[]> {
    const props = new Map<string, { value: ts.Expression | null; at: ts.Node }[]>();
    const add = (name: string, value: ts.Expression | null, at: ts.Node) => props.set(name, [...(props.get(name) ?? []), { value, at }]);
    function spread(expression: ts.Expression, seen: Set<string>) {
      let value = unwrap(expression);
      if (ts.isIdentifier(value)) {
        const initializer = declarations.get(value.text);
        if (!initializer || !ts.isExpression(initializer) || seen.has(value.text)) return;
        seen.add(value.text);
        value = unwrap(initializer);
      }
      if (!ts.isObjectLiteralExpression(value)) return;
      for (const property of value.properties) {
        if (ts.isPropertyAssignment(property)) {
          const name = propertyName(property.name);
          if (name) add(name, property.initializer, property);
        } else if (ts.isShorthandPropertyAssignment(property)) {
          add(property.name.text, property.name, property);
        } else if (ts.isMethodDeclaration(property)) {
          const name = propertyName(property.name);
          if (name) add(name, null, property);
        } else if (ts.isSpreadAssignment(property)) {
          spread(property.expression, seen);
        }
      }
    }
    for (const attribute of element.attributes.properties) {
      if (ts.isJsxSpreadAttribute(attribute)) {
        spread(attribute.expression, new Set());
      } else if (ts.isIdentifier(attribute.name)) {
        const initializer = attribute.initializer;
        add(attribute.name.text, initializer && ts.isJsxExpression(initializer) ? initializer.expression ?? null : null, attribute);
      }
    }
    return props;
  }

  function isEffectCall(call: ts.CallExpression): boolean {
    const callee = unwrap(call.expression);
    return ts.isIdentifier(callee) ? effectHooks.has(callee.text) : ts.isPropertyAccessExpression(callee) && EFFECT_HOOKS.has(callee.name.text);
  }

  const isInfiniteQueryCall = (call: ts.CallExpression) => infiniteQueryHooks.has(calleeName(call) ?? "");

  function visit(node: ts.Node) {
    // 1. La página siguiente pedida desde un efecto: encadena todas las páginas sin que nadie las pida.
    if (ts.isCallExpression(node) && isEffectCall(node) && node.arguments[0]) {
      const callback = unwrap(node.arguments[0]);
      const body = ts.isIdentifier(callback) ? declarations.get(callback.text) : callback;
      if (body && callsPaging(body, new Set())) findings.push({ node, rule: "eager-infinite-pagination" });
    }

    // 2 y 3. Un `<Picker>` que espera todas las páginas o que pide al servidor sin saber si su lista está abierta.
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && ts.isIdentifier(node.tagName) && pickerTags.has(node.tagName.text)) {
      const props = pickerProps(node);
      for (const loading of props.get("loading") ?? []) {
        if (loading.value && mentionsHasNext(loading.value, new Set())) findings.push({ node: loading.at, rule: "unbounded-picker-loading" });
      }
      if (props.has("onLoadMore") && !props.has("onOpenChange")) findings.push({ node, rule: "remote-picker-without-open" });
    }

    // 4. Una lista infinita con páginas de otro tamaño, en sus argumentos o en la función que llama para pedir (un salto).
    if (ts.isCallExpression(node) && isInfiniteQueryCall(node)) {
      for (const argument of node.arguments) {
        const direct = offendingPageSize(argument, declarations);
        if (direct) {
          findings.push({ node: direct, rule: "picker-page-size" });
          continue;
        }
        const fetcher = firstCallWithOtherPageSize(argument);
        if (fetcher) findings.push({ node: fetcher, rule: "picker-page-size" });
      }
    }

    ts.forEachChild(node, visit);
  }

  function firstCallWithOtherPageSize(argument: ts.Node): ts.Node | null {
    let found: ts.Node | null = null;
    function walk(current: ts.Node) {
      if (found) return;
      const name = ts.isCallExpression(current) ? calleeName(current) : null;
      if (name !== null) {
        const local = declarations.get(name);
        const imported = importedFunctions.get(name);
        if ((local && isFunctionLike(local) && offendingPageSize(local, declarations))
          || (!local && imported && importedFunctionUsesOtherPageSize(imported.modulePath, imported.name))) {
          found = current;
          return;
        }
      }
      ts.forEachChild(current, walk);
    }
    walk(argument);
    return found;
  }

  visit(sourceFile);
  return { sourceFile, findings };
}

/** Los desvíos de R5 de un archivo, como `"<ruta>:<línea> (<regla>)"`. */
export function detectPickerPaginationViolations(relativePath: string, source: string): string[] {
  const normalizedPath = relativePath.replaceAll("\\", "/");
  const { sourceFile, findings } = findPickerViolations(normalizedPath, source);
  return findings.map(({ node, rule }) => `${normalizedPath}:${sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1} (${rule})`);
}

describe("pickers ask for pages of 20, only while their list is open (R5)", () => {
  it("flags pages chained from an effect, directly, through a local function or a destructured alias", () => {
    expect(detectPickerPaginationViolations("features/demo/Chain.tsx", `
      import { useEffect } from "react";
      export function Chain({ list }: { list: { hasNextPage: boolean; fetchNextPage: () => Promise<unknown> } }) {
        useEffect(() => { if (list.hasNextPage) void list.fetchNextPage(); }, [list]);
        return null;
      }
    `)).toEqual(["features/demo/Chain.tsx:4 (eager-infinite-pagination)"]);

    // Como la regresión de «Formularios de una carpeta»: lo pedía con la función sacada del resultado.
    expect(detectPickerPaginationViolations("features/demo/Destructured.tsx", `
      import { useEffect as useMount } from "react";
      export function Destructured({ choices }: { choices: { hasNextPage: boolean; fetchNextPage: () => Promise<unknown> } }) {
        const { hasNextPage, fetchNextPage: more } = choices;
        useMount(() => { if (hasNextPage) void more(); }, [hasNextPage, more]);
        return null;
      }
    `)).toEqual(["features/demo/Destructured.tsx:5 (eager-infinite-pagination)"]);

    expect(detectPickerPaginationViolations("features/demo/Local.tsx", `
      import { useLayoutEffect } from "react";
      export function Local({ hasNext, onLoadMore }: { hasNext: boolean; onLoadMore: () => void }) {
        const loadAll = () => { if (hasNext) onLoadMore(); };
        useLayoutEffect(() => { loadAll(); }, [hasNext]);
        return null;
      }
    `)).toEqual(["features/demo/Local.tsx:5 (eager-infinite-pagination)"]);
  });

  it("flags a Picker that waits for every page, also through a local constant", () => {
    expect(detectPickerPaginationViolations("features/demo/Waits.tsx", `
      export function Waits({ list, setOpen }: { list: { isLoading: boolean; hasNextPage: boolean }; setOpen: (open: boolean) => void }) {
        return <Picker label="Opción" value={null} onChange={() => undefined} options={[]} onOpenChange={setOpen}
          loading={list.isLoading || list.hasNextPage} />;
      }
    `)).toEqual(["features/demo/Waits.tsx:4 (unbounded-picker-loading)"]);

    expect(detectPickerPaginationViolations("features/demo/WaitsConst.tsx", `
      export function WaitsConst({ pending, hasNext }: { pending: boolean; hasNext: boolean }) {
        const busy = pending || hasNext === true;
        return <Picker label="Opción" value={null} onChange={() => undefined} options={[]} loading={busy} />;
      }
    `)).toEqual(["features/demo/WaitsConst.tsx:4 (unbounded-picker-loading)"]);
  });

  it("flags a Picker that asks the server for pages without knowing when its list opens, also through a spread", () => {
    expect(detectPickerPaginationViolations("features/demo/Closed.tsx", `
      export function Closed({ q }: { q: { fetchNextPage: () => Promise<unknown> } }) {
        return <Picker label="Opción" value={null} onChange={() => undefined} options={[]}
          onLoadMore={() => void q.fetchNextPage()} />;
      }
    `)).toEqual(["features/demo/Closed.tsx:3 (remote-picker-without-open)"]);

    expect(detectPickerPaginationViolations("features/demo/Spread.tsx", `
      export function Spread({ more }: { more: () => void }) {
        const field = { label: "Opción", options: [], onLoadMore: more };
        return <Picker {...field} value={null} onChange={() => undefined} />;
      }
    `)).toEqual(["features/demo/Spread.tsx:4 (remote-picker-without-open)"]);
  });

  it("flags an infinite list with pages of another size, literal, constant or in the function it calls", () => {
    expect(detectPickerPaginationViolations("features/demo/Fifty.ts", `
      import { useInfiniteQuery } from "@tanstack/react-query";
      export const useOptions = (search: string, enabled: boolean) => useInfiniteQuery({ queryKey: ["options", search],
        queryFn: ({ pageParam }) => fetchOptions({ page: pageParam, pageSize: 50, search }), initialPageParam: 1,
        getNextPageParam: (last: { hasNext: boolean; page: number }) => last.hasNext ? last.page + 1 : undefined, enabled });
    `)).toEqual(["features/demo/Fifty.ts:4 (picker-page-size)"]);

    expect(detectPickerPaginationViolations("features/demo/Constant.ts", `
      import { useInfiniteQuery as useMore } from "@tanstack/react-query";
      const pageSize = 50 as const;
      const fetchPage = (page: number) => fetchOptions({ page, pageSize });
      export const useOptions = (enabled: boolean) => useMore({ queryKey: ["options"], queryFn: ({ pageParam }) => fetchPage(pageParam),
        initialPageParam: 1, getNextPageParam: () => undefined, enabled });
    `)).toEqual(["features/demo/Constant.ts:5 (picker-page-size)"]);
  });

  it("allows a Picker that asks for pages of 20 only while open and for more only with «Mostrar N más»", () => {
    expect(detectPickerPaginationViolations("features/demo/RemoteChoice.tsx", `
      import { useEffect, useRef, useState } from "react";
      import { useInfiniteQuery } from "@tanstack/react-query";
      import { Picker } from "@/shared/ui/Picker";
      import { fetchOptions } from "../api/options";
      export function RemoteChoice() {
        const [open, setOpen] = useState(false);
        const q = useInfiniteQuery({ queryKey: ["options"], queryFn: ({ pageParam }) => fetchOptions({ page: pageParam, pageSize: 20 }),
          initialPageParam: 1, getNextPageParam: last => last.hasNext ? last.page + 1 : undefined, enabled: open });
        const seen = useRef(0);
        useEffect(() => { seen.current = q.data?.pages.length ?? 0; }, [q.data]);
        return <Picker label="Opción" value={null} onChange={() => undefined} options={[]} loading={q.isLoading} onOpenChange={setOpen}
          onLoadMore={q.hasNextPage ? () => void q.fetchNextPage() : undefined} loadingMore={q.isFetchingNextPage} />;
      }
    `)).toEqual([]);
  });

  it("keeps every Picker of the app within the rules, except the known debt, and rejects stale debt entries", () => {
    const unexpected: string[] = [];
    const stillOwed = new Set<string>();

    for (const file of productionFiles(root)) {
      const relative = path.relative(root, file).replaceAll("\\", "/");
      const { sourceFile, findings } = findPickerViolations(relative, readFileSync(file, "utf8"));
      for (const { node, rule } of findings) {
        if (KNOWN_PICKER_DEBT[relative]?.rule === rule) {
          stillOwed.add(relative);
        } else {
          unexpected.push(`${relative}:${sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1} (${rule})`);
        }
      }
    }

    expect(unexpected, `Pickers outside R5:\n${unexpected.join("\n")}`).toEqual([]);

    const stale = Object.keys(KNOWN_PICKER_DEBT).filter(file => !stillOwed.has(file));
    expect(stale, `Remove the fixed files from KNOWN_PICKER_DEBT:\n${stale.join("\n")}`).toEqual([]);
  });
});
