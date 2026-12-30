import type { Element, ElementContent, Root } from "hast";
import rehypeParse from "rehype-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { isSafeUrl } from "../safe-url.ts";
import { sanitizeSvgMarkup } from "./compile-mermaid.ts";

const BLOCKED_FENCE_TAGS = new Set([
  "script",
  "foreignobject",
  "object",
  "embed",
  "applet",
  "base",
  "meta",
  "link",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "template",
  "animate",
  "animatetransform",
  "animatemotion",
  "animatecolor",
  "set",
  "handler",
  "discard",
  "feimage",
  "xmp",
  "plaintext",
  "noembed",
  "noframes",
  "frameset",
  "frame",
]);

const URL_PRESENTATION_PROPS = new Set([
  "filter",
  "fill",
  "stroke",
  "clippath",
  "clip-path",
  "mask",
  "marker",
  "markerstart",
  "marker-start",
  "markermid",
  "marker-mid",
  "markerend",
  "marker-end",
  "cursor",
]);

function sanitizeCssText(css: string): string {
  // Strip CSS comments and backslash escapes before checking for @import / external url().
  let prev = "";
  let out = css.replace(/\/\*[\s\S]*?\*\//g, "");
  while (out !== prev) {
    prev = out;
    out = out
      .replace(/\\(?:[0-9a-f]{1,6}\s?|[\s\S])/gi, "")
      .replace(/@import\b[^;{}]*(?:;|$)/gi, "")
      .replace(/url\s*\(\s*(?!['"]?#[^'")\s]+['"]?\s*\))[^)]*\)/gi, "none");
  }
  return out;
}

function hasUnsafeCssUrl(value: string): boolean {
  const normalized = value
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\\(?:[0-9a-f]{1,6}\s?|[\s\S])/gi, "");
  if (/@import\b|expression\s*\(/i.test(normalized)) return true;
  for (const m of normalized.matchAll(/url\s*\(([^)]*)\)/gi)) {
    const target = (m[1] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!target.startsWith("#")) return true;
  }
  return false;
}

function isSafeSandboxedIframe(el: Element): boolean {
  const props = el.properties ?? {};
  const rawSandbox: unknown = props.sandbox;
  if (rawSandbox === undefined || rawSandbox === false || rawSandbox === null) {
    return false;
  }
  const sandboxStr = Array.isArray(rawSandbox)
    ? rawSandbox.map(String).join(" ")
    : String(rawSandbox === true ? "" : rawSandbox);
  if (/allow-scripts|allow-same-origin|allow-top-navigation/i.test(sandboxStr)) {
    return false;
  }
  if (props.src !== undefined) {
    const src = String(props.src).trim();
    if (!/^https:\/\//i.test(src) || !isSafeUrl(src)) return false;
  }
  return true;
}

function sanitizeFenceElement(el: Element): Element | null {
  const tag = el.tagName.toLowerCase();
  if (BLOCKED_FENCE_TAGS.has(tag)) return null;
  if (tag === "iframe" && !isSafeSandboxedIframe(el)) return null;

  const props = el.properties ?? {};
  const cleanProps: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(props)) {
    const lower = key.toLowerCase();
    if (lower.startsWith("on") || lower === "formaction" || lower === "action") continue;
    if (lower === "style") {
      const s = String(val ?? "");
      if (hasUnsafeCssUrl(s)) continue;
      cleanProps[key] = s;
      continue;
    }
    if (URL_PRESENTATION_PROPS.has(lower)) {
      const s = String(val ?? "");
      if (hasUnsafeCssUrl(s)) continue;
      cleanProps[key] = val;
      continue;
    }
    if (lower === "href" || lower === "xlinkhref" || lower === "xlink:href" || lower === "src") {
      const s = String(val ?? "").trim();
      if (tag === "use" || tag === "image" || tag === "tref") {
        if (s && !s.startsWith("#")) continue;
      } else if (tag === "img" && lower === "src" && s.startsWith("data:image/")) {
        const svgB64 = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/i.exec(s);
        if (svgB64) {
          const decoded = Buffer.from(svgB64[1]!, "base64").toString("utf8");
          const cleanedSvg = sanitizeSvgMarkup(decoded);
          cleanProps[key] = `data:image/svg+xml;base64,${Buffer.from(cleanedSvg, "utf8").toString("base64")}`;
          continue;
        }
        if (!/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) continue;
      } else if (!isSafeUrl(s)) {
        continue;
      }
      cleanProps[key] = val;
      continue;
    }
    cleanProps[key] = val;
  }
  el.properties = cleanProps as Element["properties"];

  if (tag === "style") {
    for (const child of el.children) {
      if (child.type === "text") {
        child.value = sanitizeCssText(child.value);
      }
    }
    return el;
  }

  const nextChildren: ElementContent[] = [];
  for (const child of el.children) {
    if (child.type === "element") {
      const sanitized = sanitizeFenceElement(child);
      if (sanitized) nextChildren.push(sanitized);
    } else if (child.type === "text") {
      nextChildren.push(child);
    }
  }
  el.children = nextChildren;
  return el;
}

// Insert the installed renderer's output after user-authored HTML has been sanitized,
// applying defense-in-depth HTML/SVG sanitization on external CLI output.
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
      const children = parser
        .parse(html)
        .children.filter((child): child is Element => child.type === "element")
        .map((child) => sanitizeFenceElement(child))
        .filter((child): child is Element => child !== null);
      parent.children.splice(index, 1, ...children);
      return index + children.length;
    });
  };
}
