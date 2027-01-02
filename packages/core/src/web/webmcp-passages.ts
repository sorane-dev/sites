import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

export interface MarkPassage {
  readonly id: string;
  readonly heading_id: string | null;
  readonly heading: readonly string[];
  readonly text: string;
  readonly policy_ids?: readonly string[];
  readonly policy_refs?: readonly string[];
  readonly entity_refs?: readonly string[];
}

function inside(root: string, file: string) {
  const path = relative(root, file);
  return !isAbsolute(path) && path !== ".." && !path.startsWith(".." + sep);
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

/** Import Mark output for emitted pages only. Source paths mirror the content directory. */
export function loadMarkPassages(project: string, directory: string, sources: Iterable<string>) {
  if (typeof directory !== "string" || !directory.trim() || isAbsolute(directory)) {
    throw new Error("search.webmcp.mark_chunks_dir must be project-relative");
  }
  const root = realpathSync(project);
  const base = realpathSync(resolve(root, directory));
  if (!inside(root, base) || !statSync(base).isDirectory()) {
    throw new Error("search.webmcp.mark_chunks_dir must resolve to a directory inside the project");
  }
  const pages = new Map<string, MarkPassage[]>();
  for (const source of sources) {
    const file = resolve(base, source.replace(/\.md$/i, ".chunks.json"));
    if (!inside(base, file) || !statSync(file, { throwIfNoEntry: false })) continue;
    const actual = realpathSync(file);
    if (!inside(base, actual) || !statSync(actual).isFile()) {
      throw new Error(`Invalid Mark chunk path for ${source}`);
    }
    const data = JSON.parse(readFileSync(actual, "utf8"));
    if (!Array.isArray(data?.chunks)) throw new Error(`Invalid Mark chunks for ${source}`);
    const seen = new Set<string>();
    const passages: MarkPassage[] = [];
    for (const chunk of data.chunks) {
      if (
        typeof chunk?.id !== "string" ||
        !chunk.id ||
        seen.has(chunk.id) ||
        (chunk.heading_id !== null && typeof chunk.heading_id !== "string") ||
        !strings(chunk.heading_path) ||
        typeof chunk.text !== "string"
      ) {
        throw new Error(`Invalid Mark passage for ${source}`);
      }
      seen.add(chunk.id);
      if (!chunk.text.trim()) continue;
      const ids = chunk.metadata?.policy_ids;
      const policyRefs = chunk.metadata?.policy_refs;
      const entityRefs = chunk.metadata?.entity_refs;
      passages.push({
        id: chunk.id,
        heading_id: chunk.heading_id,
        heading: chunk.heading_path,
        text: chunk.text,
        ...(strings(ids) ? { policy_ids: ids } : {}),
        ...(strings(policyRefs) && policyRefs.length > 0 ? { policy_refs: policyRefs } : {}),
        ...(strings(entityRefs) && entityRefs.length > 0 ? { entity_refs: entityRefs } : {}),
      });
    }
    if (passages.length) pages.set(source, passages);
  }
  if (!pages.size) throw new Error("No Mark passages matched published Markdown pages");
  return pages;
}
