import type { Element, ElementContent, Root } from "hast";
import rehypeParse from "rehype-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { isSafeUrl } from "../security/safe-url.ts";
import {
  hasUnsafeCssUrl,
  sanitizeCssText,
  sanitizeSvgMarkup,
} from "./compile-mermaid.ts";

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
  "listener",
  "discard",
  "feimage",
  "xmp",
  "plaintext",
  "noembed",
  "noframes",
  "frameset",
  "frame",
  "fencedframe",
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

const BLOCKED_FENCE_ATTRS = new Set([
  "formaction",
  "action",
  "srcset",
  "imagesrcset",
  "poster",
  "background",
  "ping",
  "dynsrc",
  "lowsrc",
  "codebase",
  "xml:base",
  "xmlbase",
]);

// Strict allowlist for sandboxed iframes: only empty sandbox="" (no tokens) is allowed.
// All capability-granting tokens (allow-scripts, allow-same-origin, allow-popups,
// allow-popups-to-escape-sandbox, allow-top-navigation*, allow-forms, etc.) are rejected.
const ALLOWED_IFRAME_SANDBOX_TOKENS = new Set<string>();

function isSafeSandboxedIframe(el: Element): boolean {
  const props = el.properties ?? {};
  const rawSandbox: unknown = props.sandbox;
  if (rawSandbox === undefined || rawSandbox === false || rawSandbox === null) {
    return false;
  }
  const tokens = (
    Array.isArray(rawSandbox)
      ? rawSandbox.map(String)
      : String(rawSandbox === true ? "" : rawSandbox).split(/\s+/)
  )
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.some((token) => !ALLOWED_IFRAME_SANDBOX_TOKENS.has(token))) {
    return false;
  }
  if (props.src !== undefined) {
    const src = String(props.src).trim();
    if (!/^https:\/\//i.test(src) || !isSafeUrl(src)) return false;
  }
  return true;
}

function sanitizeFenceElement(el: Element): Element | null {
  if (el.tagName.includes(":")) return null;
  const tag = el.tagName.toLowerCase();
  if (BLOCKED_FENCE_TAGS.has(tag)) return null;
  if (tag === "iframe" && !isSafeSandboxedIframe(el)) return null;

  const props = el.properties ?? {};
  const cleanProps: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(props)) {
    const lower = key.toLowerCase();
    const local = lower.includes(":") ? lower.slice(lower.indexOf(":") + 1) : lower;
    if (lower.startsWith("on") || local.startsWith("on")) continue;
    if (BLOCKED_FENCE_ATTRS.has(lower) || BLOCKED_FENCE_ATTRS.has(local)) continue;
    if (lower === "srcdoc" && tag !== "iframe") continue;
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

const HTML_FRAGMENT_PARSER = unified().use(rehypeParse, { fragment: true }).freeze();

// Insert the installed renderer's output after user-authored HTML has been sanitized,
// applying defense-in-depth HTML/SVG sanitization on external CLI output.
export function rehypeNativeFences(fences: ReadonlyMap<string, string>) {
  return () => (tree: Root) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "pre" || index === undefined || parent === undefined) return;
      const code = node.children[0];
      if (code?.type !== "element" || code.tagName !== "code" || code.children.length !== 1) return;
      const marker = code.children[0];
      if (marker?.type !== "text") return;
      const html = fences.get(marker.value.trimEnd());
      if (html === undefined) return;
      const children = HTML_FRAGMENT_PARSER
        .parse(html)
        .children.filter((child): child is Element => child.type === "element")
        .map((child) => sanitizeFenceElement(child))
        .filter((child): child is Element => child !== null);
      parent.children.splice(index, 1, ...children);
      return index + children.length;
    });
  };
}
