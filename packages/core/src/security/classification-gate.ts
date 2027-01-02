/**
 * Fail-closed classification gate & 0-leak scrubber for public/AI outputs (`SEC-DATA-03`).
 */

const PUBLIC_LABELS = new Set(["PUBLIC", "TLP:CLEAR", "公開"]);
const RESTRICTED_LABELS = new Set(["RESTRICTED", "TLP:RED", "極秘"]);

export function resolveClassification(
  frontmatter: Record<string, unknown> | null | undefined,
): string | null {
  if (!frontmatter || typeof frontmatter !== "object") return null;
  for (const key of [
    "classification",
    "tlp",
    "sensitivity",
    "security_classification",
    "機密区分",
  ]) {
    const val = frontmatter[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

/**
 * Under `strict = true` (default), unclassified content defaults to `CONFIDENTIAL`
 * (fail-closed) and only explicit `PUBLIC`, `TLP:CLEAR`, or `公開` pass.
 */
export function isPubliclyReleasable(
  frontmatter: Record<string, unknown> | null | undefined,
  strict = true,
): boolean {
  const cls = resolveClassification(frontmatter)?.toUpperCase() ?? null;
  if (strict) {
    return cls !== null && PUBLIC_LABELS.has(cls);
  }
  return cls === null || !RESTRICTED_LABELS.has(cls);
}

/**
 * Remove `:::internal-only ... :::` blocks and replace `[redacted: ...]` / `[redacted]`
 * spans (outside fenced code blocks) so zero internal or redacted text leaks.
 */
export function stripInternalAndRedacted(text: string): string {
  const lines = text.split(/(?<=\n)/);
  let codeFence: { ch: string; len: number } | null = null;
  let internalLen: number | null = null;
  const out: string[] = [];

  for (const line of lines) {
    const stripped = line.replace(/\r?\n$/, "");
    const trimmed = stripped.replace(/^[ \t]+/, "");

    if (codeFence) {
      out.push(line);
      const m = trimmed.match(/^([`~]{3,})\s*$/);
      if (m && m[1]![0] === codeFence.ch && m[1]!.length >= codeFence.len) {
        codeFence = null;
      }
      continue;
    }

    if (internalLen !== null) {
      const m = trimmed.match(/^(:{3,})\s*$/);
      if (m && m[1]!.length >= internalLen) {
        internalLen = null;
      }
      continue;
    }

    const openCode = trimmed.match(/^([`~]{3,})/);
    if (openCode) {
      codeFence = { ch: openCode[1]![0]!, len: openCode[1]!.length };
      out.push(line);
      continue;
    }

    const openInternal = trimmed.match(/^(:{3,})\s*(?:\{)?internal-only(?:\})?(?:\s|$)/i);
    if (openInternal) {
      internalLen = openInternal[1]!.length;
      continue;
    }

    out.push(scrubRedactedSpans(line));
  }

  return out.join("");
}

function scrubRedactedSpans(input: string): string {
  let out = "";
  let pos = 0;
  while (pos < input.length) {
    const open = input.indexOf("[", pos);
    if (open === -1) {
      out += input.slice(pos);
      break;
    }
    out += input.slice(pos, open);
    const prefix = input.slice(open + 1, open + 9).toLowerCase();
    if (prefix === "redacted") {
      const nextChar = input[open + 9];
      if (nextChar === "]" || nextChar === ":") {
        const close = input.indexOf("]", open + 9);
        if (close !== -1) {
          out += "[REDACTED]";
          pos = close + 1;
          continue;
        }
      }
    }
    out += "[";
    pos = open + 1;
  }
  return out;
}
