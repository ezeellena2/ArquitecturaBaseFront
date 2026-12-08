import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");

/**
 * Archivos transitorios de los cortes LV2 a LV4 (ADR 0043, AB-305).
 * Cada corte que migra una pantalla debe quitarla de acá: si un archivo de esta lista deja de sondear, el test falla
 * para que la excepción no quede abierta. En LV5 esta lista queda vacía.
 */
const TRANSITIONAL_ALLOWED_POLLING_FILES: Readonly<Record<string, "LV2" | "LV3" | "LV4">> = {
  "features/helpdesk/pages/HelpdeskPage.tsx": "LV2",
  "features/helpdesk/components/RequestPanel.tsx": "LV2",
  "features/artificial-intelligence/hooks/useAssistantConversation.ts": "LV3",
  "features/artificial-intelligence/hooks/useAssistantDictation.ts": "LV3",
  "features/artificial-intelligence/hooks/useAssistantDocument.ts": "LV3",
  "features/business-forms/hooks/useDocumentFormProposal.ts": "LV3",
  "features/business-forms/hooks/useReceivedDocuments.ts": "LV3",
  "features/whatsapp/hooks/useAssistantAgentTests.ts": "LV3",
  "features/arca/connection/robot.ts": "LV4",
  "features/business-forms/hooks/useResponseWorkflow.ts": "LV4",
  "features/business-forms/hooks/useFormPublication.ts": "LV4",
};

// Piezas técnicas exentas por diseño: el transporte SSE (reconexión y watchdog) y el reintento acotado (3 intentos) de subida Blob.
const EXEMPT_TRANSPORT_FILES = new Set([
  "shared/api/liveNotices.ts",
  "features/helpdesk/videoUpload.ts",
]);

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

function isApiModuleSpecifier(specifier: string): boolean {
  return specifier === "@/shared/api/httpClient"
    || specifier === "./httpClient"
    || /(?:^|\/)api\/[^/]+$/.test(specifier);
}

const exportedTimerHelperCache = new Map<string, ReadonlySet<string>>();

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

function containsTimerCall(node: ts.Node, target: "setTimeout" | "setInterval"): boolean {
  let found = false;
  function walk(current: ts.Node) {
    if (found) return;
    if (ts.isCallExpression(current) && isGlobalOrWindowCall(current.expression, target)) {
      found = true;
      return;
    }
    ts.forEachChild(current, walk);
  }
  walk(node);
  return found;
}

function exportedTimerHelpersForFile(filePath: string): ReadonlySet<string> {
  const cached = exportedTimerHelperCache.get(filePath);
  if (cached) {
    return cached;
  }

  const ast = ts.createSourceFile(filePath, readFileSync(filePath, "utf8"), ts.ScriptTarget.Latest, true);
  const helpers = new Set<string>();
  function collect(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name && containsTimerCall(node, "setTimeout")) {
      helpers.add(node.name.text);
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && containsTimerCall(node.initializer, "setTimeout")) {
      helpers.add(node.name.text);
    }
    ts.forEachChild(node, collect);
  }
  collect(ast);

  exportedTimerHelperCache.set(filePath, helpers);
  return helpers;
}

export function detectPollingViolations(relativePath: string, source: string): string[] {
  const normalizedPath = relativePath.replaceAll("\\", "/");
  if (EXEMPT_TRANSPORT_FILES.has(normalizedPath)) {
    return [];
  }

  const ast = ts.createSourceFile(normalizedPath, source, ts.ScriptTarget.Latest, true);
  const violations: string[] = [];

  const apiIdentifiers = new Set<string>(["fetch"]);
  const timerHelperNames = new Set<string>();
  const namedDeclarations = new Map<string, ts.Node>();

  function collectTopLevelAndLocalDeclarations(node: ts.Node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      if (isApiModuleSpecifier(specifier) && node.importClause) {
        if (node.importClause.name) {
          apiIdentifiers.add(node.importClause.name.text);
        }
        const bindings = node.importClause.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) {
          for (const element of bindings.elements) {
            if (!element.isTypeOnly) {
              apiIdentifiers.add(element.name.text);
            }
          }
        } else if (bindings && ts.isNamespaceImport(bindings)) {
          apiIdentifiers.add(bindings.name.text);
        }
      }

      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) {
        const resolvedModule = resolveLocalModulePath(normalizedPath, specifier);
        if (resolvedModule) {
          const exportedHelpers = exportedTimerHelpersForFile(resolvedModule);
          for (const element of bindings.elements) {
            if (element.isTypeOnly) continue;
            const exportedName = (element.propertyName ?? element.name).text;
            if (exportedHelpers.has(exportedName)) {
              timerHelperNames.add(element.name.text);
            }
          }
        }
      }
    }

    if (ts.isFunctionDeclaration(node) && node.name) {
      namedDeclarations.set(node.name.text, node);
    }

    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      namedDeclarations.set(node.name.text, node.initializer);
    }

    ts.forEachChild(node, collectTopLevelAndLocalDeclarations);
  }

  collectTopLevelAndLocalDeclarations(ast);

  for (const [name, decl] of namedDeclarations) {
    if (containsTimerCall(decl, "setTimeout")) {
      timerHelperNames.add(name);
    }
  }

  function callsHttp(node: ts.Node, visited = new Set<string>()): boolean {
    let found = false;
    function walk(current: ts.Node) {
      if (found) return;
      if (ts.isCallExpression(current)) {
        const expr = current.expression;
        if (ts.isIdentifier(expr)) {
          if (apiIdentifiers.has(expr.text)) {
            found = true;
            return;
          }
          const target = namedDeclarations.get(expr.text);
          if (target && !visited.has(expr.text)) {
            visited.add(expr.text);
            if (callsHttp(target, visited)) {
              found = true;
              return;
            }
          }
        } else if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression)) {
          if (apiIdentifiers.has(expr.expression.text)) {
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

  // También si pasan una función HTTP como referencia directa: window.setInterval(poll, 5000)
  function argumentCallsHttp(arg: ts.Expression): boolean {
    if (ts.isIdentifier(arg)) {
      if (apiIdentifiers.has(arg.text)) return true;
      const target = namedDeclarations.get(arg.text);
      return target ? callsHttp(target, new Set([arg.text])) : false;
    }
    return callsHttp(arg);
  }

  function callsTimerPause(node: ts.Node): boolean {
    if (containsTimerCall(node, "setTimeout")) return true;
    let found = false;
    function walk(current: ts.Node) {
      if (found) return;
      if (ts.isCallExpression(current) && ts.isIdentifier(current.expression) && timerHelperNames.has(current.expression.text)) {
        found = true;
        return;
      }
      ts.forEachChild(current, walk);
    }
    walk(node);
    return found;
  }

  function recordViolation(node: ts.Node, reason: string) {
    const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
    violations.push(`${normalizedPath}:${line} (${reason})`);
  }

  function visit(node: ts.Node) {
    // 1. TanStack Query refetchInterval / refetchIntervalInBackground
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) {
      if (node.name.text === "refetchInterval" || node.name.text === "refetchIntervalInBackground") {
        if (node.initializer.kind !== ts.SyntaxKind.FalseKeyword) {
          recordViolation(node.name, node.name.text);
        }
      }
    } else if (ts.isShorthandPropertyAssignment(node)) {
      if (node.name.text === "refetchInterval" || node.name.text === "refetchIntervalInBackground") {
        recordViolation(node.name, node.name.text);
      }
    }

    // 2. setInterval que invoca llamadas HTTP
    if (ts.isCallExpression(node) && isGlobalOrWindowCall(node.expression, "setInterval") && node.arguments[0]) {
      if (argumentCallsHttp(node.arguments[0])) {
        recordViolation(node, "setInterval HTTP polling");
      }
    }

    // 3. Bucles while / for / do..while que esperan un setTimeout y hacen llamadas HTTP
    if (ts.isWhileStatement(node) || ts.isDoStatement(node) || ts.isForStatement(node)) {
      if (callsTimerPause(node.statement) && callsHttp(node.statement)) {
        recordViolation(node, "loop + setTimeout HTTP polling");
      }
    }

    // 4. useEffect que reprograma setTimeout con una lectura HTTP a partir del estado/reloj del servidor (ej. nextCheckAtUtc / state)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "useEffect") {
      const effectCallback = node.arguments[0];
      const depsArg = node.arguments[1];
      if (effectCallback && depsArg && ts.isArrayLiteralExpression(depsArg) && effectSchedulesStateReRead(effectCallback, depsArg)) {
        recordViolation(node, "useEffect + setTimeout state polling");
      }
    }

    ts.forEachChild(node, visit);
  }

  function effectSchedulesStateReRead(effectCallback: ts.Expression, deps: ts.ArrayLiteralExpression): boolean {
    const depsText = deps.getText(ast);
    const dependsOnServerCheckOrStatus = /\b(nextCheckAtUtc|pollingAfterSeconds|status|state)\b/.test(depsText);
    if (!dependsOnServerCheckOrStatus) return false;

    let schedulesHttpTimeout = false;
    function walk(current: ts.Node) {
      if (schedulesHttpTimeout) return;
      if (ts.isCallExpression(current) && isGlobalOrWindowCall(current.expression, "setTimeout") && current.arguments[0]) {
        if (argumentCallsHttp(current.arguments[0])) {
          schedulesHttpTimeout = true;
          return;
        }
      }
      ts.forEachChild(current, walk);
    }
    walk(effectCallback);
    return schedulesHttpTimeout;
  }

  visit(ast);
  return violations;
}

function isGlobalOrWindowCall(expr: ts.Expression, method: "setInterval" | "setTimeout"): boolean {
  if (ts.isIdentifier(expr)) {
    return expr.text === method;
  }
  if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression)) {
    return (expr.expression.text === "window" || expr.expression.text === "globalThis") && expr.name.text === method;
  }
  return false;
}

describe("no HTTP polling in screens and hooks (ADR 0043)", () => {
  it("flags refetchInterval, setInterval HTTP polling, while/for + setTimeout HTTP loops, and self-rearming setTimeout effects", () => {
    expect(detectPollingViolations("features/demo/Page.tsx", `
      import { api } from "@/shared/api/httpClient";
      useQuery({ queryKey: ["demo"], queryFn: () => api.get("/api/demo"), refetchInterval: 5000 });
    `)).toEqual(["features/demo/Page.tsx:3 (refetchInterval)"]);

    expect(detectPollingViolations("features/demo/Hook.ts", `
      import { getSuggestion } from "../api/assistant";
      const poll = () => { void getSuggestion("1"); };
      window.setInterval(poll, 5000);
    `)).toEqual(["features/demo/Hook.ts:4 (setInterval HTTP polling)"]);

    expect(detectPollingViolations("features/demo/Loop.ts", `
      import { api } from "@/shared/api/httpClient";
      const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
      async function follow() {
        while (true) {
          const item = await api.get<{ state: string }>("/api/item");
          if (item.state !== "pending") return;
          await wait(1500);
        }
      }
    `)).toEqual(["features/demo/Loop.ts:5 (loop + setTimeout HTTP polling)"]);

    expect(detectPollingViolations("features/demo/EffectLoop.ts", `
      import { fetchStatus } from "../api/publication";
      const consult = () => fetchStatus("1");
      useEffect(() => {
        const timer = window.setTimeout(() => { void consult(); }, 30000);
        return () => window.clearTimeout(timer);
      }, [session.status?.state, session.status?.nextCheckAtUtc]);
    `)).toEqual(["features/demo/EffectLoop.ts:4 (useEffect + setTimeout state polling)"]);
  });

  it("allows local UI clocks, input debounces, and DOM focus ticks that make no recurring server polling", () => {
    const cleanSource = `
      import { useEffect, useState } from "react";
      import { searchPlaces } from "../api/places";
      export function CleanPiece({ query }: { query: string }) {
        const [now, setNow] = useState(() => Date.now());
        useEffect(() => {
          const clock = window.setInterval(() => setNow(Date.now()), 1000);
          return () => window.clearInterval(clock);
        }, []);
        useEffect(() => {
          const debounce = setTimeout(() => { void searchPlaces(query); }, 300);
          return () => clearTimeout(debounce);
        }, [query]);
        setTimeout(() => document.getElementById("title")?.focus(), 0);
        return now;
      }
    `;
    expect(detectPollingViolations("features/demo/CleanPiece.tsx", cleanSource)).toEqual([]);
  });

  it("forbids polling outside the transitional LV2-LV4 allowlist and rejects stale allowlist entries", () => {
    const files = productionFiles(root);
    const unexpectedViolations: string[] = [];
    const stillPollingAllowedFiles = new Set<string>();

    for (const file of files) {
      const relative = path.relative(root, file).replaceAll("\\", "/");
      const findings = detectPollingViolations(relative, readFileSync(file, "utf8"));
      if (findings.length === 0) continue;

      if (relative in TRANSITIONAL_ALLOWED_POLLING_FILES) {
        stillPollingAllowedFiles.add(relative);
      } else {
        unexpectedViolations.push(...findings);
      }
    }

    expect(unexpectedViolations, `Unexpected HTTP polling detected:\n${unexpectedViolations.join("\n")}`).toEqual([]);

    const staleAllowed = Object.keys(TRANSITIONAL_ALLOWED_POLLING_FILES)
      .filter(allowed => !stillPollingAllowedFiles.has(allowed));
    expect(
      staleAllowed,
      `Remove migrated files from TRANSITIONAL_ALLOWED_POLLING_FILES:\n${staleAllowed.join("\n")}`,
    ).toEqual([]);
  });
});
