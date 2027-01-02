import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SecurityTxtConfig } from "../config/config.ts";
import { sanitizeHeaderValue } from "./security-headers.ts";

export const SECURITY_TXT_WELL_KNOWN_PATH = ".well-known/security.txt";

export interface BuildSecurityTxtOptions {
  readonly securityTxt?: SecurityTxtConfig | boolean;
  readonly baseUrl?: string;
  readonly organizationEmail?: string;
  readonly contactPageUrl?: string;
  readonly preferredLanguages?: readonly string[];
  readonly now?: Date;
}

function asArray(value: string | readonly string[] | undefined): string[] {
  if (!value) return [];
  return typeof value === "string" ? [value] : [...value];
}

function hasControlChars(raw: string): boolean {
  return /[\r\n\x00-\x1f\x7f]/.test(raw);
}

function sanitizeContactValue(raw: string): string | null {
  if (hasControlChars(raw)) return null;
  const cleaned = sanitizeHeaderValue(raw);
  if (!cleaned) return null;
  if (cleaned.startsWith("mailto:") || cleaned.startsWith("https://")) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === "mailto:" && parsed.pathname.includes("@")) {
        return cleaned;
      }
      if (parsed.protocol === "https:" && parsed.hostname && !parsed.username && !parsed.password) {
        return parsed.href;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeHttpsUrl(raw: string): string | null {
  if (hasControlChars(raw)) return null;
  const cleaned = sanitizeHeaderValue(raw);
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "https:" && parsed.hostname && !parsed.username && !parsed.password) {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeEncryptionValue(raw: string): string | null {
  if (hasControlChars(raw)) return null;
  const cleaned = sanitizeHeaderValue(raw);
  if (!cleaned) return null;
  if (/^openpgp4fpr:[0-9a-fA-F]{40}$/.test(cleaned)) return cleaned;
  return sanitizeHttpsUrl(cleaned);
}

function defaultExpiresIso(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 180));
  return `${d.toISOString().slice(0, 10)}T00:00:00Z`;
}

function resolveExpires(raw: string | undefined, now: Date): string {
  if (raw && !hasControlChars(raw)) {
    const cleaned = sanitizeHeaderValue(raw);
    if (
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(cleaned) &&
      Number.isFinite(Date.parse(cleaned))
    ) {
      return cleaned;
    }
  }
  return defaultExpiresIso(now);
}

export function buildSecurityTxt(opts: BuildSecurityTxtOptions): string | null {
  if (opts.securityTxt === false) return null;
  const cfg: SecurityTxtConfig =
    opts.securityTxt && typeof opts.securityTxt === "object" ? opts.securityTxt : {};
  if (cfg.enabled === false) return null;

  const contacts: string[] = [];
  const addContact = (candidate: string | undefined) => {
    if (!candidate) return;
    const sanitized = sanitizeContactValue(candidate);
    if (sanitized && !contacts.includes(sanitized)) contacts.push(sanitized);
  };

  for (const raw of asArray(cfg.contact)) addContact(raw);
  if (contacts.length === 0) {
    const orgEmail =
      opts.organizationEmail && !hasControlChars(opts.organizationEmail)
        ? sanitizeHeaderValue(opts.organizationEmail)
        : "";
    if (orgEmail) {
      addContact(orgEmail.startsWith("mailto:") ? orgEmail : `mailto:${orgEmail}`);
    }
  }
  if (contacts.length === 0 && opts.contactPageUrl) {
    addContact(opts.contactPageUrl);
  }
  if (contacts.length === 0) return null;

  const lines: string[] = [];
  for (const contact of contacts) lines.push(`Contact: ${contact}`);
  lines.push(`Expires: ${resolveExpires(cfg.expires, opts.now ?? new Date())}`);

  const langs = [
    ...new Set(
      (cfg.preferred_languages ?? opts.preferredLanguages ?? [])
        .filter((l) => !hasControlChars(l))
        .map((l) => sanitizeHeaderValue(l))
        .filter((l) => /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(l)),
    ),
  ];
  if (langs.length > 0) {
    lines.push(`Preferred-Languages: ${langs.join(", ")}`);
  }

  const canonicals: string[] = [];
  const addCanonical = (raw: string) => {
    const url = sanitizeHttpsUrl(raw);
    if (url && !canonicals.includes(url)) canonicals.push(url);
  };
  for (const raw of asArray(cfg.canonical)) addCanonical(raw);
  if (canonicals.length === 0 && opts.baseUrl) {
    const base = sanitizeHttpsUrl(opts.baseUrl);
    if (base) {
      addCanonical(`${base.replace(/\/$/, "")}/${SECURITY_TXT_WELL_KNOWN_PATH}`);
    }
  }
  for (const canonical of canonicals) lines.push(`Canonical: ${canonical}`);

  for (const raw of asArray(cfg.encryption)) {
    const enc = sanitizeEncryptionValue(raw);
    if (enc) lines.push(`Encryption: ${enc}`);
  }
  if (cfg.policy) {
    const policy = sanitizeHttpsUrl(cfg.policy);
    if (policy) lines.push(`Policy: ${policy}`);
  }
  if (cfg.acknowledgments) {
    const ack = sanitizeHttpsUrl(cfg.acknowledgments);
    if (ack) lines.push(`Acknowledgments: ${ack}`);
  }
  if (cfg.hiring) {
    const hiring = sanitizeHttpsUrl(cfg.hiring);
    if (hiring) lines.push(`Hiring: ${hiring}`);
  }

  return `${lines.join("\n")}\n`;
}

export interface EmitSecurityTxtOptions extends BuildSecurityTxtOptions {
  readonly outDir: string;
}

export function emitSecurityTxt(opts: EmitSecurityTxtOptions): boolean {
  const outPath = join(opts.outDir, SECURITY_TXT_WELL_KNOWN_PATH);
  const explicitConfig = opts.securityTxt !== undefined && typeof opts.securityTxt === "object";
  if (existsSync(outPath) && !explicitConfig) {
    return false;
  }
  const content = buildSecurityTxt(opts);
  if (!content) return false;
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, content, "utf8");
  return true;
}
