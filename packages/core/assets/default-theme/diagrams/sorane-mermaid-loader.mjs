// sorane-mermaid-loader.mjs — client-side Mermaid rendering (bunsen 013 pattern).

const BLOCKED_SVG_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "animate",
  "animatetransform",
  "animatemotion",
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

function isSafeSvgHref(value, tagName) {
  const cleaned = String(value ?? "").replace(/[\x00-\x1f\x7f]/g, "").trim();
  if (!cleaned) return true;
  if (cleaned.startsWith("#")) return true;
  // Restrict <use> / <image> strictly to same-document fragments to prevent external resource loading.
  if (tagName === "use" || tagName === "image") return false;
  if (cleaned.startsWith("//") || cleaned.startsWith("\\")) return false;
  if (cleaned.startsWith("/") || cleaned.startsWith("./") || cleaned.startsWith("../")) return true;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

function sanitizeSvgElement(svg) {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || (root.localName ?? root.tagName).toLowerCase() !== "svg" || doc.querySelector("parsererror")) {
    return null;
  }
  const walk = (node) => {
    const nodeTag = (node.localName ?? node.tagName).toLowerCase();
    for (const child of [...node.children]) {
      const childTag = (child.localName ?? child.tagName).toLowerCase();
      if (BLOCKED_SVG_TAGS.has(childTag)) {
        child.remove();
      } else {
        if (childTag === "style") {
          const css = child.textContent ?? "";
          if (/@import\b|url\s*\(/i.test(css)) {
            child.textContent = css
              .replace(/@import[^;]*;?/gi, "")
              .replace(/url\s*\([^)]*\)/gi, "none");
          }
        }
        walk(child);
      }
    }
    for (const attr of [...node.attributes]) {
      const local = (attr.localName ?? attr.name).toLowerCase();
      const full = attr.name.toLowerCase();
      if (local.startsWith("on") || full.startsWith("on")) {
        node.removeAttributeNode(attr);
      } else if (
        (local === "href" || local === "src" || local === "action" || local === "formaction") &&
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