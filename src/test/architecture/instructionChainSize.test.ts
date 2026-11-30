import { Buffer } from "node:buffer";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { instructionChainBytes, instructionChainFiles, instructionFolders, oversizedInstructionChains } from "./instructionChains";

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");
const maxChainBytes = 30_000;

const trees: string[] = [];
afterEach(() => trees.splice(0).forEach(tree => rmSync(tree, { recursive: true, force: true })));

function guideTree(files: Record<string, string>) {
  const root = mkdtempSync(path.join(tmpdir(), "instruction-chains-"));
  trees.push(root);
  for (const [relative, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    writeFileSync(path.join(root, relative), content);
  }
  const relative = (file: string) => path.relative(root, file).replaceAll("\\", "/");
  return { root, at: (folder: string) => path.join(root, folder), relative };
}

describe("instruction chains stay readable by an agent", () => {
  it("keeps every folder with instructions under 30 KB", () => {
    expect(instructionFolders(repositoryRoot).length).toBeGreaterThan(0);
    expect(oversizedInstructionChains(repositoryRoot, maxChainBytes),
      "Shorten these instruction chains (docs/mapa-de-instrucciones.md, «Documentos de detalle»)").toEqual([]);
  });

  it("adds the guides from the root down and each import once", () => {
    const tree = guideTree({
      "AGENTS.md": "root rules",
      "CLAUDE.md": "@AGENTS.md\nclaude",
      "area/AGENTS.md": "area rules",
      "area/CLAUDE.md": "@AGENTS.md @../docs/extra.md",
      "docs/extra.md": "extra",
      "other/AGENTS.md": "not read from area",
    });

    expect(instructionChainFiles(tree.root, tree.at("area")).map(tree.relative).sort())
      .toEqual(["AGENTS.md", "CLAUDE.md", "area/AGENTS.md", "area/CLAUDE.md", "docs/extra.md"]);
    expect(instructionChainBytes(tree.root, tree.at("area")))
      .toBe("root rules".length + "@AGENTS.md\nclaude".length + "area rules".length + "@AGENTS.md @../docs/extra.md".length + "extra".length);
  });

  it("does not follow an import inside code or to a missing file", () => {
    const tree = guideTree({
      "AGENTS.md": "Each CLAUDE.md imports `@notes.md`.\n```\n@notes.md\n```\nSee @missing.md.",
      "notes.md": "never read",
    });

    expect(instructionChainFiles(tree.root, tree.root).map(tree.relative)).toEqual(["AGENTS.md"]);
  });

  it("counts UTF-8 bytes with one byte per line ending, as Git keeps them", () => {
    const tree = guideTree({ "AGENTS.md": "año\r\ntwo\r\n" });

    expect(instructionChainBytes(tree.root, tree.root)).toBe(Buffer.byteLength("año\ntwo\n", "utf8"));
  });

  it("flags the chain over the limit and skips generated folders and working copies", () => {
    const tree = guideTree({
      "AGENTS.md": "r".repeat(20),
      "short/AGENTS.md": "s".repeat(10),
      "long/AGENTS.md": "l".repeat(25),
      "long/node_modules/AGENTS.md": "n".repeat(100),
      "dist/AGENTS.md": "d".repeat(100),
      ".claude/worktrees/copy/AGENTS.md": "c".repeat(100),
      ".github/AGENTS.md": "g".repeat(5),
    });

    expect(oversizedInstructionChains(tree.root, 40)).toEqual([{ folder: "long", bytes: 45 }]);
    expect(instructionFolders(tree.root).map(tree.relative).sort()).toEqual([".github", "", "long", "short"].sort());
  });
});
