// SPDX-License-Identifier: MIT

export const VIEWER_SVG_NS = "http://www.w3.org/2000/svg";

export const VIEWER_BLOCKED_HTML_TAGS = new Set([
  "script",
  "iframe",
  "object",
  "embed",
  "base",
  "meta",
  "link",
  "style",
  "svg",
  "math",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "template",
  "audio",
  "video",
  "source",
  "marquee",
  "xmp",
  "noscript",
  "plaintext",
  "frameset",
  "frame",
  "applet",
  "portal",
  "fencedframe",
]);

export const VIEWER_BLOCKED_SVG_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "style",
  "animate",
  "animatetransform",
  "animatemotion",
  "animatecolor",
  "set",
  "tref",
  "mpath",
  "audio",
  "video",
  "handler",
  "discard",
  "feimage",
  "base",
  "meta",
  "link",
  "form",
  "template",
]);

export const VIEWER_SVG_URL_PRESENTATION_ATTRS = new Set([
  "fill",
  "stroke",
  "filter",
  "clip-path",
  "mask",
  "marker",
  "marker-start",
  "marker-mid",
  "marker-end",
  "cursor",
]);

export function isSafeViewerUrl(raw: unknown, allowExternal = true): boolean {
  const str = String(raw ?? "");
  if (/[\x00-\x1f\x7f]/.test(str)) return false;
  const cleaned = str.trim();
  if (!cleaned || cleaned.startsWith("#")) return true;
  if (!allowExternal) return false;
  if (cleaned.startsWith("//") || cleaned.startsWith("/\\") || cleaned.startsWith("\\")) {
    return false;
  }
  if (cleaned.startsWith("/") || cleaned.startsWith("./") || cleaned.startsWith("../")) {
    return true;
  }
  try {
    const parsed = new URL(cleaned);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

export function isSameOriginViewerUrl(url: string): boolean {
  const origin = globalThis.location?.origin;
  if (!origin || origin === "null") return true;
  try {
    return new URL(url, document.baseURI).origin === origin;
  } catch {
    return false;
  }
}

export function isSafeSvgPresentationValue(value: unknown): boolean {
  const raw = String(value ?? "");
  if (raw.includes("\\")) return false;
  let text = raw;
  let prev = "";
  while (text !== prev) {
    prev = text;
    text = text.replace(/\/\*[\s\S]*?\*\//g, "");
  }
  if (/\/\*|\*\/|@import\b|expression\s*\(|image-set\s*\(|(?<![a-z0-9_-])src\s*\(/i.test(text)) {
    return false;
  }
  if (!/url\s*\(/i.test(text)) return true;
  const urls = [...text.matchAll(/url\s*\(([^)]*)(\)?)/gi)];
  if (urls.length === 0) return false;
  for (const m of urls) {
    if (!m[2]) return false;
    const target = (m[1] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!/^#[A-Za-z0-9._:-]+$/.test(target)) return false;
  }
  return true;
}

/** Belt-and-suspenders DOM sanitizer for HTML fragments returned by `@sorane/xml`. */
export const VIEWER_XML_NS = "http://www.w3.org/XML/1998/namespace";

export function hasUnsafeSvgXmlConstruct(rawXml: unknown): boolean {
  const text = String(rawXml ?? "");
  if (!text) return false;
  if (/^\s*\+(?:\/v[89+/]|AD[wxyz])/i.test(text)) return true;
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(text)) return true;
  if (/<\?xml-stylesheet\b/i.test(text)) return true;
  if (/https?:\/\/www\.w3\.org\/200[13]\/XInclude/i.test(text)) return true;
  return false;
}

export function toSafeFragment(rawHtml: string): DocumentFragment {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  const walk = (node: Element): void => {
    for (const child of [...node.children]) {
      const tag = (child.localName ?? child.tagName).toLowerCase();
      if (VIEWER_BLOCKED_HTML_TAGS.has(tag)) {
        child.remove();
      } else {
        walk(child);
      }
    }
    if (node.attributes) {
      for (const attr of [...node.attributes]) {
        const local = (attr.localName ?? attr.name).toLowerCase();
        const full = attr.name.toLowerCase();
        if (
          local.startsWith("on") ||
          full.startsWith("on") ||
          full === "xml:base" ||
          (attr.namespaceURI === VIEWER_XML_NS && local === "base") ||
          full === "xlink:actuate" ||
          full === "xlink:show" ||
          local === "srcdoc" ||
          local === "style" ||
          local === "srcset" ||
          local === "ping" ||
          local === "codebase" ||
          local === "data" ||
          local === "name" ||
          local === "id"
        ) {
          node.removeAttributeNode(attr);
        } else if (
          (local === "href" ||
            full === "xlink:href" ||
            local === "src" ||
            local === "action" ||
            local === "formaction" ||
            local === "poster" ||
            local === "background") &&
          !isSafeViewerUrl(attr.value, true)
        ) {
          node.removeAttributeNode(attr);
        }
      }
    }
  };
  walk(doc.body);
  const frag = document.createDocumentFragment();
  while (doc.body.firstChild) {
    frag.appendChild(doc.body.firstChild);
  }
  return frag;
}

/** Safely parse a summary SVG returned by `@sorane/xml`. */
export function toSafeSvgElement(rawSvg: string): Node | null {
  if (hasUnsafeSvgXmlConstruct(rawSvg)) {
    return null;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  if (
    doc.doctype ||
    !svg ||
    svg.namespaceURI !== VIEWER_SVG_NS ||
    (svg.localName ?? svg.nodeName).toLowerCase() !== "svg" ||
    doc.querySelector("parsererror")
  ) {
    return null;
  }
  const walk = (node: Element): void => {
    const nodeTag = (node.localName ?? node.nodeName).toLowerCase();
    for (const child of [...node.children]) {
      const tag = (child.localName ?? child.nodeName).toLowerCase();
      if (child.namespaceURI !== VIEWER_SVG_NS || VIEWER_BLOCKED_SVG_TAGS.has(tag)) {
        child.remove();
      } else {
        walk(child);
      }
    }
    for (const attr of [...node.attributes]) {
      const local = (attr.localName ?? attr.name).toLowerCase();
      const full = attr.name.toLowerCase();
      if (
        local.startsWith("on") ||
        full.startsWith("on") ||
        full === "xml:base" ||
        (attr.namespaceURI === VIEWER_XML_NS && local === "base") ||
        full === "xlink:actuate" ||
        full === "xlink:show" ||
        local === "style" ||
        local === "srcdoc" ||
        local === "srcset" ||
        local === "name"
      ) {
        node.removeAttributeNode(attr);
      } else if (local === "href" || full === "xlink:href" || local === "src") {
        const allowExternal = nodeTag !== "use" && nodeTag !== "image";
        if (!isSafeViewerUrl(attr.value, allowExternal)) {
          node.removeAttributeNode(attr);
        }
      } else if (
        VIEWER_SVG_URL_PRESENTATION_ATTRS.has(local) &&
        !isSafeSvgPresentationValue(attr.value)
      ) {
        node.removeAttributeNode(attr);
      }
    }
  };
  walk(svg);
  return document.importNode(svg, true);
}
