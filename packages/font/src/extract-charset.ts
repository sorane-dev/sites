import { BASELINE_CODEPOINTS } from "./baseline-charset.ts";

function isHtmlTagBoundary(ch: string | undefined): boolean {
  return (
    ch === undefined ||
    ch === ">" ||
    ch === "/" ||
    ch === " " ||
    ch === "\t" ||
    ch === "\n" ||
    ch === "\r" ||
    ch === "\f"
  );
}

/** HTML からタグを除いた可視テキスト（フォントサブセット用） */
export function plainTextFromHtml(html: string): string {
  const lower = html.toLowerCase();
  let out = "";
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    const gt = html.indexOf(">", lt + 1);
    if (gt === -1) {
      out += html.slice(lt);
      break;
    }
    let rawTag: "script" | "style" | null = null;
    if (lower.startsWith("<script", lt) && isHtmlTagBoundary(lower[lt + 7])) {
      rawTag = "script";
    } else if (lower.startsWith("<style", lt) && isHtmlTagBoundary(lower[lt + 6])) {
      rawTag = "style";
    }
    if (rawTag && html[gt - 1] !== "/") {
      const closeMarker = `</${rawTag}`;
      let searchFrom = gt + 1;
      let closedAt = -1;
      while (searchFrom < html.length) {
        const closeStart = lower.indexOf(closeMarker, searchFrom);
        if (closeStart === -1) break;
        if (!isHtmlTagBoundary(lower[closeStart + closeMarker.length])) {
          searchFrom = closeStart + closeMarker.length;
          continue;
        }
        const closeEnd = html.indexOf(">", closeStart + closeMarker.length);
        closedAt = closeEnd === -1 ? html.length : closeEnd + 1;
        break;
      }
      if (closedAt === -1) break;
      i = closedAt;
      continue;
    }
    i = gt + 1;
  }
  return out;
}

export function extractCharset(
  body: string,
  title = "",
  baseline: ReadonlySet<number> = BASELINE_CODEPOINTS,
  extra = "",
): string {
  const codepoints = new Set<number>(baseline);
  for (const ch of title + body + extra) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) codepoints.add(cp);
  }
  const sorted = [...codepoints].sort((a, b) => a - b);
  return String.fromCodePoint(...sorted);
}
