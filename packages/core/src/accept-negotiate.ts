/**
 * Pure Web Standards (zero `node:*`) RFC 9110 `Accept` negotiation and RFC 8288 `Link` URL helpers.
 * Shared across `@sorane/core/pages-adapter` and `@sorane/public-worker`.
 */

export interface AcceptCandidate {
  readonly type: string;
  readonly q: number;
  readonly specificity: number;
}

/** Parse RFC 9110 `Accept` header into media-type candidates. */
export function parseAcceptHeader(header: string | null): AcceptCandidate[] {
  if (!header) return [];
  const out: AcceptCandidate[] = [];
  for (const part of header.split(",")) {
    const segments = part.trim().split(";");
    const type = segments[0]?.trim().toLowerCase() ?? "";
    if (!type || !type.includes("/")) continue;
    let q = 1;
    for (let i = 1; i < segments.length; i++) {
      const m = /^q\s*=\s*([0-9]+(?:\.[0-9]+)?)$/i.exec(segments[i]!.trim());
      if (m) {
        const parsed = Number(m[1]);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) q = parsed;
      }
    }
    const [major, minor] = type.split("/");
    const specificity = major === "*" ? 0 : minor === "*" ? 1 : 2;
    out.push({ type, q, specificity });
  }
  return out;
}

export function qForType(candidates: readonly AcceptCandidate[], mime: string): number {
  const [targetMajor, targetMinor] = mime.toLowerCase().split("/");
  let bestSpec = -1;
  let bestQ = 0;
  for (const c of candidates) {
    const [cMajor, cMinor] = c.type.split("/");
    const matches =
      c.type === "*/*" ||
      (cMajor === targetMajor && (cMinor === "*" || cMinor === targetMinor));
    if (!matches) continue;
    if (c.specificity > bestSpec || (c.specificity === bestSpec && c.q > bestQ)) {
      bestSpec = c.specificity;
      bestQ = c.q;
    }
  }
  return bestSpec >= 0 ? bestQ : 0;
}

export function exactQForType(candidates: readonly AcceptCandidate[], mime: string): number {
  const exact = candidates.filter((c) => c.type === mime);
  return exact.length > 0 ? Math.max(...exact.map((c) => c.q)) : 0;
}

/**
 * Validate and canonicalize an `https://` URL for safe embedding inside RFC 8288 `Link: <...>` headers.
 * Rejects control characters, whitespace, `<`, `>`, `"`, and embedded credentials to prevent parameter injection.
 */
export function validHttpsLinkUrl(raw: string | undefined, maxLength = 512): string | undefined {
  if (!raw) return undefined;
  if (/[\x00-\x1f\x7f\s<>"]/.test(raw)) return undefined;
  if (raw.length > maxLength) return undefined;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname) {
      return undefined;
    }
    const href = u.href;
    if (href.length > maxLength || /[\x00-\x1f\x7f\s<>"]/.test(href)) return undefined;
    return href;
  } catch {
    return undefined;
  }
}

/** Validate a site-relative path for safe embedding inside RFC 8288 `Link: <...>` headers. */
export function normalizeSafeMcpPath(rawPath: string | undefined): string {
  const trimmed = (rawPath ?? "/_mcp").trim();
  if (!trimmed || trimmed === "/" || /[\x00-\x1f\x7f\s<>";,\\?#]/.test(trimmed)) {
    return "/_mcp";
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}
