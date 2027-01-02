import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "./_expect.ts";
import {
  contentHasMermaidFences,
  emitDiagramAssets,
  substituteMermaidVersion,
} from "../packages/core/src/diagrams/emit-diagram-assets.ts";
import { DEFAULT_DIAGRAMS_CONFIG } from "../packages/core/src/config/config.ts";
import { DIAGRAMS_ON } from "./_diagrams-config.ts";

describe("substituteMermaidVersion", () => {
  test("{{ MERMAID_VERSION }} を置換する", () => {
    const out = substituteMermaidVersion(
      'import("./mermaid-{{ MERMAID_VERSION }}/x.mjs")',
      "11.15.0",
    );
    expect(out).toContain("mermaid-11.15.0");
    expect(out.includes("MERMAID_VERSION")).toBe(false);
  });
});

describe("contentHasMermaidFences", () => {
  test("mermaid フェンスを検出する", () => {
    const tmp = mkdtempSync(join(tmpdir(), "sorane-mmd-"));
    try {
      const f = join(tmp, "a.md");
      writeFileSync(f, "# T\n\n```mermaid\nflowchart LR\n```\n");
      expect(contentHasMermaidFences([f])).toBe(true);
      writeFileSync(f, "# T\n\n```js\nx\n```\n");
      expect(contentHasMermaidFences([f])).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("emitDiagramAssets", () => {
  test("有効時は loader と mermaid dist をコピーする", () => {
    const require = createRequire(new URL("../packages/core/package.json", import.meta.url));
    const { version } = require("mermaid/package.json") as { version: string };
    const mermaidDir = `mermaid-${version}`;
    const tmp = mkdtempSync(join(tmpdir(), "sorane-emit-diag-"));
    const outDir = join(tmp, "dist");
    try {
      const result = emitDiagramAssets({
        cwd: process.cwd(),
        outDir,
        config: DIAGRAMS_ON,
        contentHasMermaid: true,
      });
      expect(result.copied).toBe(true);
      expect(result.version).toBe(version);
      const assetsDir = join(outDir, "assets", "diagrams");
      const loader = join(assetsDir, "sorane-mermaid-loader.mjs");
      expect(existsSync(loader)).toBe(true);
      const body = readFileSync(loader, "utf8");
      expect(body).toContain("import.meta.url");
      expect(body).toContain(`${mermaidDir}/mermaid.esm.min.mjs`);
      expect(existsSync(join(assetsDir, mermaidDir, "mermaid.esm.min.mjs"))).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("enabled: false ではスキップ", () => {
    const tmp = mkdtempSync(join(tmpdir(), "sorane-emit-diag-"));
    try {
      const result = emitDiagramAssets({
        cwd: process.cwd(),
        outDir: join(tmp, "dist"),
        config: { enabled: false },
        contentHasMermaid: true,
      });
      expect(result.copied).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("contentHasMermaid: false ではスキップ", () => {
    const result = emitDiagramAssets({
      cwd: process.cwd(),
      outDir: join(tmpdir(), "unused"),
      config: DEFAULT_DIAGRAMS_CONFIG,
      contentHasMermaid: false,
    });
    expect(result.copied).toBe(false);
  });

  test("mermaid.mode: off ではスキップ", () => {
    const result = emitDiagramAssets({
      cwd: process.cwd(),
      outDir: join(tmpdir(), "unused"),
      config: { ...DEFAULT_DIAGRAMS_CONFIG, mermaid: { mode: "off" } },
      contentHasMermaid: true,
    });
    expect(result.copied).toBe(false);
  });

  test("native: true ではクライアント Mermaid アセットをスキップ", () => {
    const result = emitDiagramAssets({
      cwd: process.cwd(),
      outDir: join(tmpdir(), "unused"),
      config: { ...DIAGRAMS_ON, native: true },
      contentHasMermaid: true,
    });
    expect(result.copied).toBe(false);
  });
});
