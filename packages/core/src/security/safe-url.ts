/** URL スキーム・形式の検証（XSS / オープンリダイレクト対策）。 */

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const SCHEME_PREFIX_RE = /^[a-z][a-z0-9+.-]*:/i;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

function hasControlOrBackslashLead(raw: string, trimmed: string): boolean {
  if (CONTROL_CHAR_RE.test(raw)) return true;
  if (trimmed.startsWith("//") || trimmed.startsWith("\\") || trimmed.startsWith("/\\"))
    return true;
  return false;
}

export function isSafeUrl(url: string): boolean {
  if (CONTROL_CHAR_RE.test(url)) return false;
  const trimmed = url.trim();
  if (trimmed.length === 0) return true;
  if (hasControlOrBackslashLead(url, trimmed)) return false;
  if (SCHEME_PREFIX_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return ALLOWED_PROTOCOLS.has(parsed.protocol);
    } catch {
      return false;
    }
  }
  if (/^(javascript|data|vbscript|file)\s*:/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed, "https://sorane.invalid");
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** iframe / embed の src に許可する HTTPS のみ。 */
export function isSafeEmbedSrc(url: string): boolean {
  if (CONTROL_CHAR_RE.test(url)) return false;
  const trimmed = url.trim();
  if (trimmed.length === 0) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function unsafeUrlReason(url: string): string | undefined {
  if (CONTROL_CHAR_RE.test(url)) return "control characters are not allowed in URLs";
  const trimmed = url.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.startsWith("//")) return "protocol-relative URLs are not allowed";
  if (trimmed.startsWith("\\") || trimmed.startsWith("/\\")) {
    return "backslash-prefixed URLs are not allowed";
  }
  if (/^(javascript|data|vbscript|file)\s*:/i.test(trimmed)) return "blocked URL scheme";
  if (SCHEME_PREFIX_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
        return "unsupported URL scheme";
      }
      return undefined;
    } catch {
      return "invalid URL";
    }
  }
  return undefined;
}

export function validateLinkHref(url: string): string | undefined {
  const reason = unsafeUrlReason(url);
  return reason ? `unsafe link URL (${reason}): ${url}` : undefined;
}

export function validateHttpNavUrl(url: string): string | undefined {
  const trimmed = url.trim();
  if (trimmed.length === 0) return "URL is empty";
  if (!isSafeUrl(trimmed)) {
    const reason = unsafeUrlReason(trimmed) ?? "unsafe URL";
    return `${reason}: ${trimmed}`;
  }
  return undefined;
}

export function isSameOriginUrl(target: string, baseUrl: string): boolean {
  if (CONTROL_CHAR_RE.test(target) || /\s/.test(target.trim())) return false;
  const trimmed = target.trim();
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !trimmed.includes("\\")
  ) {
    return true;
  }
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const base = new URL(baseUrl);
    const dest = new URL(trimmed);
    return base.origin === dest.origin;
  } catch {
    return false;
  }
}

export function validateRedirectTarget(
  to: string,
  opts?: { readonly sameOriginBase?: string },
): string | undefined {
  if (CONTROL_CHAR_RE.test(to)) return "redirect target contains control characters";
  const trimmed = to.trim();
  if (!trimmed) return "redirect target is empty";
  if (trimmed.startsWith("\\") || trimmed.startsWith("/\\") || trimmed.includes("\\")) {
    return "redirect target must not contain backslashes";
  }
  if (trimmed.startsWith("//")) return "protocol-relative redirect targets are not allowed";
  if (/^https?:\/\//i.test(trimmed)) {
    if (/\s/.test(trimmed)) return "redirect target must not contain whitespace";
    if (!isSafeUrl(trimmed)) {
      return `redirect target uses unsafe URL: ${trimmed}`;
    }
    try {
      new URL(trimmed);
    } catch {
      return "redirect target is not a valid URL";
    }
    if (opts?.sameOriginBase && !isSameOriginUrl(trimmed, opts.sameOriginBase)) {
      return `redirect target must stay on ${new URL(opts.sameOriginBase).origin}`;
    }
    return undefined;
  }
  if (trimmed.startsWith("/")) {
    if (/\s/.test(trimmed)) return "redirect target must not contain whitespace";
    return undefined;
  }
  return "redirect target must be an absolute URL (http/https) or a path starting with /";
}
