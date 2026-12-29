#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { OptionalPackageMissingError } from "@sorane/core";
import { runBuildCmd } from "./build.ts";
import { runWatchCmd } from "./watch.ts";
import { runPreviewCmd } from "./preview.ts";
import { runExportCmd } from "./export.ts";
import { runImportCmd } from "./import-cmd.ts";
import { runValidateCmd } from "./validate.ts";
import { runInitCmd } from "./init-cmd.ts";

const [, , command, ...rest] = process.argv;

function readCliVersion(): string {
  try {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version?: string };
    return pkg.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

const USAGE_TEXT =
  "usage: sorane <init|build|validate|verify-viewer|verify-provenance|policy|index|search|export|import|okfc|office-render|watch|preview> [options]\n" +
  "  init              [dir] [--preset blog|okf-site|gov] [--title <title>] [--force]\n" +
  "  build             --cwd <dir> [--clean] [--skip-c2pa] [--drafts] [--preview]\n" +
  "  watch             --cwd <dir> [--clean] [--drafts] [--preview]\n" +
  "  preview           --cwd <dir> [--port 4321] [--watch]\n" +
  "  validate          --cwd <dir> [--json] [--mark-lint] [--mark-lint-profile <gov-accessible|agent-skill|madr|standards>]\n" +
  "  verify-viewer     <url-or-dir> [--manifest <path-or-url>] [--expected-manifest-sha384 <sri>] [--expected-wasm-sha384 <sri>] [--signature <path-or-url>] [--public-key <pem>] [--pqc-public-key <pem>] [--require-alg <alg>] [--json]\n" +
  "  verify-provenance <url-or-dir> [--manifest <path-or-url>] [--expected-manifest-sha384 <sri>] [--signature <path-or-url>] [--public-key <pem>] [--pqc-public-key <pem>] [--require-alg <alg>] [--verify-c2pa] [--json]\n" +
  "  policy            --cwd <dir> [--path <url-or-file>] [--json]\n" +
  "  index             --cwd <dir> [--index <path>] [--force] [--drafts] [--yes]\n" +
  "  search            <query> [--cwd <dir>] [--okfc <path>] [--prefer-index] [--index <path>] [--type …] [--tag <slug>] [--k 10] [--json]\n" +
  "                    (prefers dist/okf/site.okfc when present; else .sorane/index.db)\n" +
  "  export            --format docx|pdf --cwd <dir> --out <file|dir> [--file <rel.md>] [--html <rel.html>] [--engine <auto|typeset|vivliostyle>] [--pdf-standard <default|pdf-a2b|pdf-ua1|pdf-a2b-ua1>]\n" +
  "  import            --input <file> --cwd <dir> [--format auto|mt|hatena-diary|wordpress] [--out content/article] [--encoding auto] [--dry-run] [--fetch-images] [--glyph-map <tsv>] [--no-normalize-html]\n" +
  "  okfc pack         --cwd <dir> [--unit <id>] [--out <path>] [--drafts]\n" +
  "  office-render     <file.docx|xlsx|pptx> [--format pdf|png|pdf-image] [--out <dir>] [--width <px>] [--slides <range>]\n" +
  "\n" +
  "  Global flags:\n" +
  "    -h, --help     Show this help message and exit\n" +
  "    -V, --version  Show CLI version and exit\n" +
  "\n" +
  "  Optional packages (install when a command needs them):\n" +
  "    @sorane/search   index, search (index.db path)\n" +
  "    @sorane/font     fonts.enabled in sorane.yaml\n" +
  "    mermaid          build.diagrams.enabled (client mode)\n" +
  "    better-sqlite3   okfc pack / query / search via site.okfc\n";

async function main(): Promise<void> {
  switch (command) {
    case "--version":
    case "-V":
    case "-v":
      process.stdout.write(`sorane ${readCliVersion()}\n`);
      return;
    case "--help":
    case "-h":
    case "help":
      process.stdout.write(USAGE_TEXT);
      return;
    case "init":
      await runInitCmd(rest);
      break;
    case "build":
      await runBuildCmd(rest);
      break;
    case "watch":
      await runWatchCmd(rest);
      break;
    case "preview":
      await runPreviewCmd(rest);
      break;
    case "validate":
      await runValidateCmd(rest);
      break;
    case "verify-viewer": {
      const { runVerifyViewerCmd } = await import("./verify-viewer-cmd.ts");
      await runVerifyViewerCmd(rest);
      break;
    }
    case "verify-provenance": {
      const { runVerifyProvenanceCmd } = await import("./verify-provenance-cmd.ts");
      await runVerifyProvenanceCmd(rest);
      break;
    }
    case "policy": {
      const { runPolicyCmd } = await import("./policy-cmd.ts");
      await runPolicyCmd(rest);
      break;
    }
    case "index": {
      const { runIndexCmd } = await import("./index-cmd.ts");
      await runIndexCmd(rest);
      break;
    }
    case "search": {
      const { runSearchCmd } = await import("./search-cmd.ts");
      await runSearchCmd(rest);
      break;
    }
    case "export":
      await runExportCmd(rest);
      break;
    case "import":
      await runImportCmd(rest);
      break;
    case "okfc": {
      const { runOkfcCmd } = await import("./okfc-cmd.ts");
      await runOkfcCmd(rest);
      break;
    }
    case "office-render": {
      const { runOfficeRenderCmd } = await import("./office-cmd.ts");
      await runOfficeRenderCmd(rest);
      break;
    }
    default:
      process.stderr.write(USAGE_TEXT);
      process.exit(command === undefined ? 0 : 1);
  }
}

main().catch((err) => {
  if (err instanceof OptionalPackageMissingError) {
    process.exit(1);
  }
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
