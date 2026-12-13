import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Code, Root } from "mdast";
import { visit } from "unist-util-visit";
import type { DiagramsConfig } from "../config.ts";

interface FenceOutput {
  readonly html: string | null;
  readonly error: string | null;
}

export function isNativeFenceCompileEnabled(config?: DiagramsConfig): boolean {
  return config?.enabled !== false && config?.native === true;
}

export async function compileNativeFences(
  tree: Root,
  config: DiagramsConfig,
  warn?: (message: string) => void,
): Promise<ReadonlyMap<string, string>> {
  const fences: Code[] = [];
  visit(tree, "code", (node) => {
    if (node.lang === "mermaid" && config.mermaid?.mode === "off") return;
    if (node.lang) fences.push(node);
  });
  if (fences.length === 0) return new Map();

  const binary = process.env.SORANE_MARKUP_BIN || "sorane-render";
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile(binary, ["--fences-json", "-"], {
      encoding: "utf8",
      timeout: 15_000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    }, (error, stdout) => {
      if (error) reject(new Error(`sorane-render failed: ${error.message}`, { cause: error }));
      else resolve(stdout);
    });
    child.stdin?.on("error", reject);
    child.stdin?.end(JSON.stringify(fences.map((node) => ({
      info: node.meta ? `${node.lang} ${node.meta}` : node.lang,
      source: node.value,
    }))));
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
