import type { SecurityConfig } from "./config.ts";

export type CspProfile = "standard" | "strict";

export interface PathPolicyHeaders {
  readonly location: string;
  readonly tdmReservation?: 0 | 1;
  readonly tdmPolicy?: string;
  readonly contentSignal?: string;
}

export interface BuildSecurityHeadersOptions {
  readonly googleAnalyticsScriptHash?: string;
  readonly tdmReservation?: 0 | 1;
  readonly tdmPolicy?: string;
  readonly contentSignal?: string;
  readonly odrlPolicyUrl?: string;
  readonly websubHub?: string;
  readonly pathPolicies?: readonly PathPolicyHeaders[];
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
}

export function resolveCspProfile(security?: SecurityConfig): CspProfile {
  return security?.csp_profile === "strict" ? "strict" : "standard";
}

export function buildContentSecurityPolicy(profile: CspProfile, googleAnalyticsScriptHash?: string): string {
  const scriptSrc =
    profile === "strict"
      ? ["'self'"]
      : ["'self'", "https://static.cloudflareinsights.com"];
  const connectSrc = profile === "strict" ? ["'self'"] : ["'self'", "https:"];
  if (googleAnalyticsScriptHash) {
    scriptSrc.push("https://www.googletagmanager.com", googleAnalyticsScriptHash);
    if (profile === "strict") {
      connectSrc.push("https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com");
    }
  }
  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return directives.join("; ");
}

export function buildSecurityHeadersFile(
  security: SecurityConfig | undefined,
  opts: BuildSecurityHeadersOptions = {},
): string {
  const profile = resolveCspProfile(security);
  const csp = buildContentSecurityPolicy(profile, opts.googleAnalyticsScriptHash);
  const globalLines = [
    "/*",
    "  Strict-Transport-Security: max-age=63072000; includeSubDomains",
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: strict-origin-when-cross-origin",
    "  Cross-Origin-Opener-Policy: same-origin",
    "  Cross-Origin-Resource-Policy: same-origin",
    "  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), microphone=()",
    `  Content-Security-Policy: ${csp}`,
    "  X-Frame-Options: DENY",
  ];

  if (opts.tdmReservation === 0 || opts.tdmReservation === 1) {
    globalLines.push(`  TDM-Reservation: ${opts.tdmReservation}`);
  }
  const tdmPolicy = opts.tdmPolicy ? sanitizeHeaderValue(opts.tdmPolicy) : "";
  if (tdmPolicy) {
    globalLines.push(`  TDM-Policy: ${tdmPolicy}`);
  }
  const signal = opts.contentSignal ? sanitizeHeaderValue(opts.contentSignal) : "";
  if (signal) {
    globalLines.push(`  Content-Signal: ${signal}`);
  }
  const odrlUrl = opts.odrlPolicyUrl ? sanitizeHeaderValue(opts.odrlPolicyUrl) : "";
  if (odrlUrl) {
    globalLines.push(`  Link: <${odrlUrl}>; rel="describedby"; type="application/ld+json"`);
  }

  const blocks = [
    globalLines.join("\n"),
    "/assets/*\n  Cache-Control: public, max-age=31536000, immutable",
  ];

  const websubHub = opts.websubHub ? sanitizeHeaderValue(opts.websubHub) : "";
  if (websubHub && /^https:\/\/[^\s<>"]+$/i.test(websubHub)) {
    blocks.push(`/feed.xml\n  Link: <${websubHub}>; rel="hub"`);
  }

  for (const p of opts.pathPolicies ?? []) {
    const loc = sanitizeHeaderValue(p.location);
    if (!loc.startsWith("/")) continue;
    const pathLines: string[] = [];
    if (p.tdmReservation === 0 || p.tdmReservation === 1) {
      pathLines.push(`  TDM-Reservation: ${p.tdmReservation}`);
    }
    const pPolicy = p.tdmPolicy ? sanitizeHeaderValue(p.tdmPolicy) : "";
    if (pPolicy) {
      pathLines.push(`  TDM-Policy: ${pPolicy}`);
    }
    const pSignal = p.contentSignal ? sanitizeHeaderValue(p.contentSignal) : "";
    if (pSignal) {
      pathLines.push(`  Content-Signal: ${pSignal}`);
    }
    if (pathLines.length > 0) {
      blocks.push(`${loc}\n${pathLines.join("\n")}`);
    }
  }

  return `${blocks.join("\n\n")}\n`;
}
