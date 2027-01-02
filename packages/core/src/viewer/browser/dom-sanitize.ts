// SPDX-License-Identifier: MIT

import {
  VIEWER_BLOCKED_HTML_TAGS,
  VIEWER_BLOCKED_SVG_TAGS,
  VIEWER_SVG_NS,
  VIEWER_SVG_URL_PRESENTATION_ATTRS,
  VIEWER_XML_NS,
  hasUnsafeSvgXmlConstruct,
  isSafeSvgPresentationValue,
  isSafeViewerUrl,
} from "./sanitize.ts";

/** Belt-and-suspenders DOM sanitizer for HTML fragments returned by `@sorane/xml`. */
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
