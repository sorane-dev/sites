import type { Element, Root } from "hast";
import rehypeParse from "rehype-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";

// Insert the installed renderer's output after user-authored HTML has been sanitized.
export function rehypeNativeFences(fences: ReadonlyMap<string, string>) {
  const parser = unified().use(rehypeParse, { fragment: true });
  return () => (tree: Root) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "pre" || index === undefined || parent === undefined) return;
      const code = node.children[0];
      if (code?.type !== "element" || code.tagName !== "code" || code.children.length !== 1) return;
      const marker = code.children[0];
      if (marker?.type !== "text") return;
      const html = fences.get(marker.value.trimEnd());
      if (html === undefined) return;
      const children = parser.parse(html).children.filter(
        (child): child is Element => child.type === "element",
      );
      parent.children.splice(index, 1, ...children);
      return index + children.length;
    });
  };
}
