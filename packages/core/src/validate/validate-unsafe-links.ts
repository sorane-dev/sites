import { validateLinkHref, validateHttpNavUrl } from "../security/safe-url.ts";
import type { QualityGateSeverity } from "../config/config.ts";
import type { SoraneConfig } from "../config/config.ts";
import { resolveSecurityConfig } from "../config/config.ts";

const MD_LINK_RE = /!?\[[^\]]*\]\(([^)]+)\)/g;
const MD_REF_DEF_RE = /^[ \t]{0,3}\[[^\]]+\]:[ \t]*(<[^>\r\n]+>|[^\s]+)/;
const MD_AUTOLINK_RE = /<([a-zA-Z][a-zA-Z0-9+.-]*:[^\s<>]*)>/g;
const HTML_URL_ATTR_RE =
  /\b(?:href|src|action|formaction|xlink:href|poster|background|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
const RAW_EMBED_RE = /<(iframe|embed|object|script)\b/i;
const HTML_SRCDOC_RE = /\bsrcdoc\s*=/i;

export interface UnsafeLinkFinding {
  readonly message: string;
  readonly line?: number;
}

function gateSeverity(
  config: SoraneConfig,
): QualityGateSeverity | false {
  const security = resolveSecurityConfig(config);
  const mode = security.link_scheme_check;
  if (mode === false) return false;
  return mode === "error" ? "error" : "warn";
}

function extractMarkdownDestination(rawDest: string): string {
  const trimmed = rawDest.trim();
  if (trimmed.startsWith("<")) {
    const close = trimmed.indexOf(">");
    if (close > 0) return trimmed.slice(1, close).trim();
  }
  const spaceIdx = trimmed.search(/\s/);
  return spaceIdx >= 0 ? trimmed.slice(0, spaceIdx) : trimmed;
}

export function validateMarkdownLinkSchemes(
  body: string,
): readonly UnsafeLinkFinding[] {
  const findings: UnsafeLinkFinding[] = [];
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    MD_LINK_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = MD_LINK_RE.exec(line)) !== null) {
      const href = decodeHtmlAttrEntities(extractMarkdownDestination(m[1] ?? "")).trim();
      if (!href || href.startsWith("#")) continue;
      const err = validateLinkHref(href);
      if (err) findings.push({ message: `${err} (line ${i + 1})`, line: i + 1 });
    }
    const refMatch = MD_REF_DEF_RE.exec(line);
    if (refMatch) {
      const href = decodeHtmlAttrEntities(extractMarkdownDestination(refMatch[1] ?? "")).trim();
      if (href && !href.startsWith("#")) {
        const err = validateLinkHref(href);
        if (err) findings.push({ message: `${err} (line ${i + 1})`, line: i + 1 });
      }
    }
    MD_AUTOLINK_RE.lastIndex = 0;
    while ((m = MD_AUTOLINK_RE.exec(line)) !== null) {
      const href = decodeHtmlAttrEntities(m[1] ?? "").trim();
      if (!href || href.startsWith("#")) continue;
      const err = validateLinkHref(href);
      if (err) findings.push({ message: `${err} (line ${i + 1})`, line: i + 1 });
    }
  }
  return findings;
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  colon: ":",
  tab: "\t",
  newline: "\n",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeHtmlAttrEntities(raw: string): string {
  return raw.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);?/gi, (m, body: string) => {
    if (body.startsWith("#x") || body.startsWith("#X")) {
      const cp = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    if (body.startsWith("#")) {
      const cp = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return NAMED_HTML_ENTITIES[body.toLowerCase()] ?? m;
  });
}

function lineNumberAtOffset(body: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < body.length; i++) {
    if (body.charCodeAt(i) === 10) line++;
  }
  return line;
}

export function validateHtmlUnsafeEmbeds(body: string): readonly UnsafeLinkFinding[] {
  const findings: UnsafeLinkFinding[] = [];
  if (RAW_EMBED_RE.test(body) || HTML_SRCDOC_RE.test(body)) {
    findings.push({
      message:
        "raw HTML contains iframe/embed/object/script; use strict import or remove embeds",
    });
  }
  HTML_URL_ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = HTML_URL_ATTR_RE.exec(body)) !== null) {
    const href = decodeHtmlAttrEntities(m[1] ?? m[2] ?? m[3] ?? "").trim();
    if (!href || href.startsWith("#")) continue;
    const err = validateLinkHref(href);
    if (err) {
      const line = lineNumberAtOffset(body, m.index);
      findings.push({ message: `${err} (line ${line})`, line });
    }
  }
  return findings;
}

export function validateEmergencyBannerUrls(
  site: SoraneConfig["site"],
): readonly UnsafeLinkFinding[] {
  const findings: UnsafeLinkFinding[] = [];
  const raw = site.emergency;
  if (!raw) return findings;
  const specs = [raw, ...Object.values(raw.locales ?? {})];
  for (const spec of specs) {
    if (!spec?.href) continue;
    const err = validateHttpNavUrl(spec.href);
    if (err) findings.push({ message: `emergency banner href ${err}` });
  }
  return findings;
}

export function validateUnsafeLinkFindings(
  body: string,
  config: SoraneConfig,
): readonly UnsafeLinkFinding[] {
  const security = resolveSecurityConfig(config);
  const findings = [...validateMarkdownLinkSchemes(body)];
  for (const f of validateHtmlUnsafeEmbeds(body)) {
    if (f.message.includes("iframe/embed/object/script")) {
      if (security.strict_html || !security.allow_embeds) findings.push(f);
      continue;
    }
    findings.push(f);
  }
  return findings;
}

export function linkSchemeGateEnabled(config: SoraneConfig): boolean {
  return gateSeverity(config) !== false;
}

export function linkSchemeGateSeverity(
  config: SoraneConfig,
): "error" | "warning" {
  const mode = gateSeverity(config);
  if (mode === false || mode === "warn") return "warning";
  return "error";
}