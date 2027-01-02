// sorane-mermaid-loader.mjs — client-side Mermaid rendering (bunsen 013 pattern).

const SVG_NS = "http://www.w3.org/2000/svg";

const BLOCKED_SVG_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "animate",
  "animatetransform",
  "animatemotion",
  "animatecolor",
  "set",
  "handler",
  "discard",
  "feimage",
  "base",
  "meta",
  "link",
  "form",
  "input",
  "button",
  "template",
]);

const URL_PRESENTATION_ATTRS = new Set([
  "filter",
  "fill",
  "stroke",
  "clip-path",
  "mask",
  "marker",
  "marker-start",
  "marker-mid",
  "marker-end",
  "cursor",
]);

function hasUnsafeCssUrl(value) {
  const raw = String(value ?? "");
  if (raw.includes("\\")) return true;
  let normalized = raw;
  let prev = "";
  while (normalized !== prev) {
    prev = normalized;
    normalized = normalized.replace(/\/\*[\s\S]*?\*\//g, "");
  }
  if (/\/\*|\*\//.test(normalized)) return true;
  if (/@import\b|expression\s*\(|image-set\s*\(|(?<![a-z0-9_-])src\s*\(/i.test(normalized)) {
    return true;
  }
  for (const m of normalized.matchAll(/url\s*\(([^)]*)(\)?)/gi)) {
    if (!m[2]) return true;
    const target = (m[1] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!target.startsWith("#") || target.length < 2) return true;
  }
  return false;
}

function decodeCssEscapes(css) {
  return css
    .replace(/\\([0-9a-f]{1,6})[\t\r\n\f ]?/gi, (_m, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/\\([\s\S])/g, "$1");
}

function sanitizeSvgStyleText(css) {
  let prev = "";
  let out = String(css ?? "");
  while (out !== prev) {
    prev = out;
    out = decodeCssEscapes(out.replace(/\/\*[\s\S]*?\*\//g, ""))
      .replace(/@import\b[^;{}]*(?:;|$)/gi, "")
      .replace(/expression\s*\([^)]*\)/gi, "none")
      .replace(/image-set\s*\([^)]*\)/gi, "none")
      .replace(/(?<![a-z0-9_-])src\s*\([^)]*\)/gi, "none")
      .replace(/url\s*\(\s*(?!['"]?#[^'")\s]+['"]?\s*\))[^)]*\)/gi, "none");
  }
  return out
    .replace(/\\/g, "")
    .replace(/\/\*|\*\//g, "")
    .replace(/(?:expression|image-set)\s*\(/gi, "none(")
    .replace(/(?<![a-z0-9_-])src\s*\(/gi, "none(")
    .replace(/url\s*\((?!\s*['"]?#[^'")\s]+['"]?\s*\))/gi, "none(");
}

function isSafeSvgHref(value, tagName) {
  const raw = String(value ?? "");
  if (/[\x00-\x1f\x7f]/.test(raw)) return false;
  const cleaned = raw.trim();
  if (!cleaned) return true;
  if (cleaned.startsWith("#")) return true;
  // Restrict <use> / <image> / <tref> strictly to same-document fragments to prevent external resource loading.
  if (tagName === "use" || tagName === "image" || tagName === "tref") return false;
  if (cleaned.startsWith("//") || cleaned.startsWith("\\") || cleaned.startsWith("/\\")) return false;
  const beforeQuery = cleaned.split(/[?#]/)[0] ?? "";
  if (beforeQuery.includes("\\")) return false;
  if (cleaned.startsWith("/") || cleaned.startsWith("./") || cleaned.startsWith("../")) return true;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

const XML_NS = "http://www.w3.org/XML/1998/namespace";

function hasUnsafeSvgXmlConstruct(rawXml) {
  const text = String(rawXml ?? "");
  if (!text) return false;
  if (/^\s*\+(?:\/v[89+\/]|AD[wxyz])/i.test(text)) return true;
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(text)) return true;
  if (/<\?xml-stylesheet\b/i.test(text)) return true;
  if (/https?:\/\/www\.w3\.org\/200[13]\/XInclude/i.test(text)) return true;
  return false;
}

function sanitizeSvgElement(svg) {
  if (hasUnsafeSvgXmlConstruct(svg)) {
    return null;
  }
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (
    doc.doctype ||
    !root ||
    root.namespaceURI !== SVG_NS ||
    (root.localName ?? root.tagName).toLowerCase() !== "svg" ||
    doc.querySelector("parsererror")
  ) {
    return null;
  }
  const walk = (node) => {
    const nodeTag = (node.localName ?? node.tagName).toLowerCase();
    for (const child of [...node.children]) {
      const childTag = (child.localName ?? child.tagName).toLowerCase();
      if (child.namespaceURI !== SVG_NS || BLOCKED_SVG_TAGS.has(childTag)) {
        child.remove();
      } else {
        if (childTag === "style") {
          child.textContent = sanitizeSvgStyleText(child.textContent ?? "");
        }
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
        (attr.namespaceURI === XML_NS && local === "base") ||
        full === "xlink:actuate" ||
        full === "xlink:show" ||
        local === "formaction" ||
        local === "action"
      ) {
        node.removeAttributeNode(attr);
      } else if (local === "style" || URL_PRESENTATION_ATTRS.has(local)) {
        if (hasUnsafeCssUrl(attr.value)) {
          node.removeAttributeNode(attr);
        }
      } else if (
        (local === "href" || full === "xlink:href" || local === "src") &&
        !isSafeSvgHref(attr.value, nodeTag)
      ) {
        node.removeAttributeNode(attr);
      }
    }
  };
  walk(root);
  return document.importNode(root, true);
}

(async () => {
  const fences = document.querySelectorAll("pre > code.language-mermaid");
  if (fences.length === 0) return;

  let mermaid;
  try {
    const mod = await import(
      new URL("./mermaid-{{ MERMAID_VERSION }}/mermaid.esm.min.mjs", import.meta.url).href
    );
    mermaid = mod.default;
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });
  } catch (err) {
    console.error("[sorane-mermaid] failed to load mermaid module:", err);
    return;
  }

  const lang = document.documentElement.lang ?? "";
  const defaultAlt = lang.startsWith("ja") ? "図" : "Diagram";

  let i = 0;
  for (const code of fences) {
    const pre = code.parentElement;
    if (!pre) continue;
    const source = code.textContent ?? "";
    const alt =
      pre.dataset.soraneAlt && pre.dataset.soraneAlt.length > 0
        ? pre.dataset.soraneAlt
        : defaultAlt;
    try {
      const { svg } = await mermaid.render(`sorane-mermaid-${i}`, source);
      const figure = document.createElement("figure");
      figure.setAttribute("role", "img");
      figure.setAttribute("aria-label", alt);
      const safeSvg = sanitizeSvgElement(svg);
      if (safeSvg) {
        figure.replaceChildren(safeSvg);
        pre.replaceWith(figure);
      }
    } catch (err) {
      console.error(`[sorane-mermaid] render failed (idx=${i}):`, err);
    } finally {
      i += 1;
    }
  }
})();