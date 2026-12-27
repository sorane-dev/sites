/**
 * Shared fence-aware Markdown line scanner.
 * Skips lines inside ``` or ~~~ fenced code blocks and supports early exit by returning `false`.
 */

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/;

export function forEachBodyLine(
  body: string,
  fn: (line: string, lineNo: number, lines: readonly string[], index: number) => boolean | void,
): void {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  let fenceChar: string | null = null;
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (fenceChar !== null) {
      const closeRe = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(line)) {
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }
    const open = FENCE_OPEN_RE.exec(line);
    if (open) {
      const marker = open[1]!;
      fenceChar = marker[0]!;
      fenceLen = marker.length;
      continue;
    }
    if (fn(line, i + 1, lines, i) === false) return;
  }
}
