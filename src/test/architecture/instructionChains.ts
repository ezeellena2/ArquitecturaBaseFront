import { Buffer } from "node:buffer";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";

/// La cadena de guías de una carpeta: el AGENTS.md (Codex) y el CLAUDE.md (Claude Code) de cada carpeta desde la raíz hasta
/// ella, más lo que importan con `@ruta`, cada archivo una vez. Como en Claude Code, un import dentro de código (entre comillas
/// invertidas o en un bloque) no se sigue, ni uno a un archivo que no existe, y la cadena de imports llega hasta cinco saltos.
/// Es la regla de `InstructionChains` del backend («Tamaño de las guías» en su docs/guides/instrucciones-por-carpeta.md).

const maxImportDepth = 5;
const guides = ["AGENTS.md", "CLAUDE.md"];
/// Lo que genera una compilación o una herramienta y las copias de trabajo de los agentes; `.github` y las demás carpetas con guía sí cuentan.
const skippedFolders = new Set([".git", ".claude", ".agents", ".artifacts", ".test-artifacts", ".vite", "node_modules", "dist", "coverage", "test-results", "playwright-report"]);

const pathKey = (file: string) => (process.platform === "win32" ? file.toLowerCase() : file);
const isFile = (file: string) => existsSync(file) && statSync(file).isFile();

/// Cada carpeta con un AGENTS.md debajo de `root`, incluida la raíz.
export function instructionFolders(root: string): string[] {
  const folders: string[] = [];
  const pending = [path.resolve(root)];
  for (let folder = pending.pop(); folder !== undefined; folder = pending.pop()) {
    if (isFile(path.join(folder, "AGENTS.md"))) folders.push(folder);
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.isDirectory() && !skippedFolders.has(entry.name)) pending.push(path.join(folder, entry.name));
    }
  }
  return folders;
}

/// Los archivos que lee un agente que trabaja en `folder`, sin repetir.
export function instructionChainFiles(root: string, folder: string): string[] {
  const directories = [path.resolve(root)];
  const relative = path.relative(directories[0], path.resolve(folder));
  if (relative) for (const segment of relative.split(/[\\/]/)) directories.push(path.join(directories[directories.length - 1], segment));

  const chain = new Map<string, string>();
  const add = (file: string, depth: number) => {
    const full = path.resolve(file);
    if (depth > maxImportDepth || chain.has(pathKey(full)) || !isFile(full)) return;
    chain.set(pathKey(full), full);
    for (const target of imports(readFileSync(full, "utf8"))) add(path.join(path.dirname(full), target), depth + 1);
  };
  for (const directory of directories) for (const guide of guides) add(path.join(directory, guide), 0);
  return [...chain.values()];
}

/// El tamaño de la cadena en bytes UTF-8 con fin de línea LF, como la guarda Git aunque el checkout tenga CRLF.
export const instructionChainBytes = (root: string, folder: string) => instructionChainFiles(root, folder)
  .reduce((total, file) => total + Buffer.byteLength(readFileSync(file, "utf8").replaceAll("\r\n", "\n"), "utf8"), 0);

/// Las cadenas que pasan de `limit` bytes, de la más larga a la más corta, con la carpeta relativa a `root`.
export function oversizedInstructionChains(root: string, limit: number): { folder: string; bytes: number }[] {
  return instructionFolders(root)
    .map(folder => ({ folder: path.relative(path.resolve(root), folder).replaceAll("\\", "/") || ".", bytes: instructionChainBytes(root, folder) }))
    .filter(chain => chain.bytes > limit)
    .sort((first, second) => second.bytes - first.bytes);
}

function imports(content: string): string[] {
  const prose = content.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  return [...prose.matchAll(/(?<![^\s])@(?<target>[^\s]+)/g)].flatMap(match => match.groups?.target ?? []);
}
