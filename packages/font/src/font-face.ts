export interface FontFaceEntry {
  readonly family: string;
  readonly url: string;
  readonly weight: string;
  readonly format?: "woff2" | "truetype" | "opentype";
}

function escapeCssQuoted(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/[\r\n\f]/g, " ")
    .replace(/<\/style/gi, "\\3c /style");
}

function sanitizeFontWeight(weight: string): string {
  const trimmed = weight.trim();
  return /^[a-zA-Z0-9\s-]+$/.test(trimmed) ? trimmed : "400";
}

function fontFaceRule(entry: FontFaceEntry): string {
  const format = entry.format ?? "woff2";
  const family = escapeCssQuoted(entry.family);
  const url = escapeCssQuoted(entry.url);
  const weight = sanitizeFontWeight(entry.weight);
  return (
    `@font-face {\n` +
    `  font-family: '${family}';\n` +
    `  src: url('${url}') format('${format}');\n` +
    `  font-weight: ${weight};\n` +
    `  font-style: normal;\n` +
    `  font-display: swap;\n` +
    `}`
  );
}

/** 複数フォントスタック。本文の font-family は main.css 側で定義する。 */
export function buildFontStackCss(faces: readonly FontFaceEntry[]): string {
  if (faces.length === 0) return "";
  return `<style>\n${faces.map(fontFaceRule).join("\n")}\n</style>`;
}
