import { forEachBodyLine } from "../markup/markdown-lines.ts";

const HEADING_RE = /^(#{1,6})\s+/;

/** Markdown 本文の見出し階層を検査する（warning のみ）。 */
export function validateHeadingWarnings(body: string): readonly string[] {
  const warnings: string[] = [];
  let prevLevel = 0;

  forEachBodyLine(body, (line, lineNo) => {
    const hm = HEADING_RE.exec(line);
    if (!hm) return;
    const level = hm[1]!.length;

    if (level === 1) {
      warnings.push(
        `heading: h1 in body (line ${lineNo}); page title is already rendered as h1`,
      );
    }
    if (prevLevel === 0 && level >= 3) {
      warnings.push(
        `heading: first heading in body is h${level} (line ${lineNo}); prefer starting with h2`,
      );
    } else if (prevLevel > 0 && level > prevLevel + 1) {
      warnings.push(
        `heading: skip from h${prevLevel} to h${level} (line ${lineNo})`,
      );
    }
    prevLevel = level;
  });

  return warnings;
}