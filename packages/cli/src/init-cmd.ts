import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { SoranePreset } from "@sorane/core";

export interface InitOptions {
  readonly targetDir: string;
  readonly preset: SoranePreset;
  readonly title: string;
  readonly force: boolean;
}

function parseFlag(argv: readonly string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const val = argv[i + 1];
  if (!val || val.startsWith("--")) {
    throw new Error(`${name} requires a value`);
  }
  return val;
}

export function parseInitArgs(argv: readonly string[]): InitOptions {
  const rawPreset = parseFlag(argv, "--preset") ?? "okf-site";
  if (rawPreset !== "blog" && rawPreset !== "okf-site" && rawPreset !== "gov") {
    throw new Error(
      `unsupported --preset "${rawPreset}" (expected: blog | okf-site | gov)`,
    );
  }
  const force = argv.includes("--force");
  const cwdFlag = parseFlag(argv, "--cwd");

  let positionalDir: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--preset" || arg === "--title" || arg === "--cwd") {
      i++;
      continue;
    }
    if (arg.startsWith("-")) continue;
    positionalDir = arg;
    break;
  }

  const targetDir = resolve(cwdFlag ?? positionalDir ?? process.cwd());
  const defaultTitle = basename(targetDir) || "My Sorane Site";
  const title = parseFlag(argv, "--title") ?? defaultTitle;

  return {
    targetDir,
    preset: rawPreset,
    title,
    force,
  };
}

export function initSite(opts: InitOptions): readonly string[] {
  const configPath = join(opts.targetDir, "sorane.yaml");
  if (existsSync(configPath) && !opts.force) {
    throw new Error(
      `sorane.yaml already exists in ${opts.targetDir} (pass --force to overwrite)`,
    );
  }

  const contentDir = join(opts.targetDir, "content");
  mkdirSync(contentDir, { recursive: true });

  const today = new Date().toISOString().slice(0, 10);
  const safeTitle = JSON.stringify(opts.title);

  const soraneYaml = `preset: ${opts.preset}

site:
  title: ${safeTitle}
  description: "Built with sorane"
  base_url: "https://example.com/"
  lang: ja

build:
  content_dir: content
  out_dir: dist
  permalink: "{{slug}}.html"
`;

  const indexMd = `---
type: index
title: ${safeTitle}
profile: sorane-okf/0.3
description: "Built with sorane"
---

Welcome to ${opts.title}.
`;

  const helloMd = `---
type: article
title: "Hello, Sorane"
profile: sorane-okf/0.3
timestamp: "${today}"
tags: [getting-started]
description: "First article created with sorane init."
---

This site was initialized with \`sorane init --preset ${opts.preset}\`.

## Next steps

- Edit \`sorane.yaml\` to configure your site URL, metadata, and outputs.
- Add Markdown pages under \`content/\`.
- Run \`sorane validate --json\` and \`sorane build\`.
`;

  const gitignore = `dist/
.sorane/
node_modules/
`;

  const written: string[] = [];
  const write = (rel: string, body: string) => {
    const abs = join(opts.targetDir, rel);
    if (!existsSync(abs) || opts.force) {
      writeFileSync(abs, body, "utf8");
      written.push(rel);
    }
  };

  write("sorane.yaml", soraneYaml);
  write("content/index.md", indexMd);
  write("content/hello.md", helloMd);
  write(".gitignore", gitignore);

  return written;
}

export async function runInitCmd(argv: string[]): Promise<void> {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(
      "usage: sorane init [dir] [--preset blog|okf-site|gov] [--title <title>] [--force]\n",
    );
    return;
  }
  const opts = parseInitArgs(argv);
  const written = initSite(opts);
  process.stdout.write(
    `[sorane] initialized ${opts.preset} site in ${opts.targetDir}\n` +
      written.map((f) => `  + ${f}\n`).join("") +
      `\nNext steps:\n` +
      `  sorane validate --cwd ${JSON.stringify(opts.targetDir)} --json\n` +
      `  sorane build --cwd ${JSON.stringify(opts.targetDir)}\n`,
  );
}
