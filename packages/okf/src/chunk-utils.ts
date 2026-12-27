/**
 * Shared mdast text-extraction and paragraph-splitting utilities for OKF chunkers.
 */

import type { RootContent, Heading, Table, TableRow, TableCell } from "mdast";

export function nodeToText(node: RootContent | Heading): string {
  const anyNode = node as { type: string; value?: string; children?: RootContent[] };
  if (anyNode.type === "text" || anyNode.type === "inlineCode") return anyNode.value ?? "";
  if (anyNode.children) return anyNode.children.map((c) => nodeToText(c as RootContent)).join("");
  return "";
}

export function tableToText(node: Table): string {
  return node.children
    .map((row) =>
      (row as TableRow).children
        .map((cell) => nodeToText(cell as TableCell))
        .join(" | "),
    )
    .join("\n");
}

export function blockToText(node: RootContent): string {
  switch (node.type) {
    case "paragraph":
    case "heading":
    case "blockquote":
      return nodeToText(node);
    case "list":
      return node.children.map((li) => nodeToText(li as RootContent)).join("\n");
    case "table":
      return tableToText(node);
    case "code":
      return node.value ?? "";
    case "html":
    case "thematicBreak":
      return "";
    default:
      return nodeToText(node);
  }
}

export function splitOversized(body: string, maxBody: number): string[] {
  if (body.length <= maxBody) return [body];
  const parts: string[] = [];
  for (const para of body.split(/\n\s*\n/)) {
    const p = para.trim();
    if (!p) continue;
    const last = parts[parts.length - 1];
    if (last === undefined || last.length + p.length + 2 > maxBody) parts.push(p);
    else parts[parts.length - 1] = `${last}\n\n${p}`;
  }
  return parts.length ? parts : [body];
}
