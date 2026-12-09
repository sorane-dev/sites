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
]);

function isSafeSvgHref(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || trimmed.startsWith("#")) return true;
  try {
    const parsed = new URL(trimmed, "https://sorane.invalid");
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function sanitizeSvgElement(svg) {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) {
    return null;
  }
  const walk = (node) => {
    for (const child of [...node.children]) {
      if (BLOCKED_SVG_TAGS.has(child.tagName.toLowerCase())) {
        child.remove();
      } else {
        walk(child);
      }
    }
    for (const attr of [...node.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        node.removeAttribute(attr.name);
      } else if ((name === "href" || name === "xlink:href") && !isSafeSvgHref(attr.value)) {
        node.removeAttribute(attr.name);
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