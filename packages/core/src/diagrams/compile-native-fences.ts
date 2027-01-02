import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import type { Code, Root } from "mdast";
import { visit } from "unist-util-visit";
import type { DiagramsConfig } from "../config/config.ts";

interface FenceOutput {
  readonly html: string | null;
  readonly error: string | null;
}

export function isNativeFenceCompileEnabled(config?: DiagramsConfig): boolean {
  return config?.enabled !== false && config?.native === true;
}

function inside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

/** Resolve a project-relative file path and reject escapes outside `cwd`. */
export function resolveConfinedProjectFile(cwd: string, rawPath: string, label: string): string {
  const trimmed = typeof rawPath === "string" ? rawPath.trim() : "";
  if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed) || isAbsolute(trimmed)) {
    throw new Error(`${label} must be a project-relative file path`);
  }
  const root = realpathSync(resolve(cwd));
  const candidate = resolve(root, trimmed);
  if (!inside(root, candidate)) {
    throw new Error(`${label} must resolve inside the project`);
  }
  const stat = statSync(candidate, { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    throw new Error(`${label} not found: ${trimmed}`);
  }
  const actual = realpathSync(candidate);
  if (!inside(root, actual) || !statSync(actual).isFile()) {
    throw new Error(`${label} must resolve to a file inside the project`);
  }
  return actual;
}

/** Build `sorane-render` CLI arguments for `--fences-json -`. */
export function buildNativeFenceArgs(config: DiagramsConfig, cwd?: string): string[] {
  const args: string[] = [];
  if (config.no_config !== false) {
    args.push("--no-config");
  }

  const rawTheme = config.theme?.trim() ?? "";
  const lowerTheme = rawTheme.toLowerCase();
  const hasCssTokens = Boolean(config.theme_tokens_css?.trim());
  const hasJsonTokens = Boolean(config.theme_tokens_json?.trim());

  if (hasCssTokens && hasJsonTokens) {
    throw new Error("build.diagrams.theme_tokens_css and theme_tokens_json cannot both be set");
  }

  const isBuiltinTheme = lowerTheme === "light" || lowerTheme === "dark";
  if (lowerTheme === "auto") {
    throw new Error(
      'build.diagrams.theme "auto" (dual theme) is not supported by sorane-render --fences-json; use "light", "dark", or a project-relative YAML theme file',
    );
  }

  if (rawTheme) {
    if (isBuiltinTheme) {
      if (hasCssTokens || hasJsonTokens) {
        throw new Error(
          "build.diagrams.theme_tokens_* requires build.diagrams.theme to point to a theme YAML file",
        );
      }
      args.push("--theme", lowerTheme);
    } else {
      if (!cwd) {
        throw new Error("build.diagrams.theme file path requires cwd");
      }
      args.push("--theme", resolveConfinedProjectFile(cwd, rawTheme, "build.diagrams.theme"));
    }
  } else if (hasCssTokens || hasJsonTokens) {
    throw new Error(
      "build.diagrams.theme_tokens_* requires build.diagrams.theme to point to a theme YAML file",
    );
  }

  if (hasCssTokens) {
    if (!cwd) {
      throw new Error("build.diagrams.theme_tokens_css requires cwd");
    }
    args.push(
      "--theme-tokens-css",
      resolveConfinedProjectFile(cwd, config.theme_tokens_css!, "build.diagrams.theme_tokens_css"),
    );
  } else if (hasJsonTokens) {
    if (!cwd) {
      throw new Error("build.diagrams.theme_tokens_json requires cwd");
    }
    args.push(
      "--theme-tokens-json",
      resolveConfinedProjectFile(
        cwd,
        config.theme_tokens_json!,
        "build.diagrams.theme_tokens_json",
      ),
    );
  }

  args.push("--fences-json", "-");
  return args;
}

export async function compileNativeFences(
  tree: Root,
  config: DiagramsConfig,
  warn?: (message: string) => void,
  cwd?: string,
): Promise<ReadonlyMap<string, string>> {
  const fences: Code[] = [];
  visit(tree, "code", (node) => {
    if (node.lang === "sorane-native") return;
    if (node.lang === "mermaid" && config.mermaid?.mode === "off") return;
    if (node.lang) fences.push(node);
  });
  if (fences.length === 0) return new Map();

  const args = buildNativeFenceArgs(config, cwd);
  const binary = process.env.SORANE_MARKUP_BIN || "sorane-render";
  const output = await new Promise<string>((resolvePromise, reject) => {
    const child = execFile(
      binary,
      args,
      {
        encoding: "utf8",
        timeout: 15_000,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout) => {
        if (error) reject(new Error(`sorane-render failed: ${error.message}`, { cause: error }));
        else resolvePromise(stdout);
      },
    );
    child.stdin?.on("error", reject);
    child.stdin?.end(
      JSON.stringify(
        fences.map((node) => ({
          info: node.meta ? `${node.lang} ${node.meta}` : node.lang,
          source: node.value,
        })),
      ),
    );
  });
  const results = JSON.parse(output) as FenceOutput[];
  if (!Array.isArray(results) || results.length !== fences.length) {
    throw new Error("sorane-render returned an unexpected fence response");
  }

  const compiled = new Map<string, string>();
  for (const [index, fence] of fences.entries()) {
    const result = results[index]!;
    if (typeof result.html === "string") {
      // Match only these code nodes after the Markdown and HTML passes.
      fence.value = `sorane-native-fence-${randomUUID()}`;
      fence.lang = "sorane-native";
      compiled.set(fence.value, result.html);
    } else if (typeof result.error === "string") {
      warn?.(`diagrams: ${result.error}`);
    }
  }
  return compiled;
}
