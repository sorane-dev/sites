import type { SecurityConfig } from "./config.ts";

export type CspProfile = "standard" | "strict";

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
  opts: { readonly googleAnalyticsScriptHash?: string } = {},
): string {
  const profile = resolveCspProfile(security);
  const csp = buildContentSecurityPolicy(profile, opts.googleAnalyticsScriptHash);
  return (
    "/*\n" +
    "  Strict-Transport-Security: max-age=63072000; includeSubDomains\n" +
    "  X-Content-Type-Options: nosniff\n" +
    "  Referrer-Policy: strict-origin-when-cross-origin\n" +
    "  Cross-Origin-Opener-Policy: same-origin\n" +
    "  Cross-Origin-Resource-Policy: same-origin\n" +
    "  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), microphone=()\n" +
    `  Content-Security-Policy: ${csp}\n` +
    "  X-Frame-Options: DENY\n" +
    "\n" +
    "/assets/*\n" +
    "  Cache-Control: public, max-age=31536000, immutable\n"
  );
}
