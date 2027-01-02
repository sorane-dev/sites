import type { SecurityConfig } from "../config/config.ts";

export type CspProfile = "standard" | "strict";

export interface PathPolicyHeaders {
  readonly location: string;
  readonly tdmReservation?: 0 | 1;
  readonly tdmPolicy?: string;
  readonly contentSignal?: string;
}

export interface StandaloneViewerHeaderTarget {
  readonly path: string;
  readonly scriptHashes?: readonly string[];
  readonly styleHashes?: readonly string[];
}

export interface BuildSecurityHeadersOptions {
  readonly googleAnalyticsScriptHash?: string;
  readonly tdmReservation?: 0 | 1;
  readonly tdmPolicy?: string;
  readonly contentSignal?: string;
  readonly odrlPolicyUrl?: string;
  readonly websubHub?: string;
  readonly pathPolicies?: readonly PathPolicyHeaders[];
  /** Site-root paths (e.g. `"/xml-viewer.html"`) that host the client-side `@sorane/xml` Wasm viewer. */
  readonly viewerPaths?: readonly string[];
  /** Emit scoped CORS/CORP/Content-Type rules for soraneSend discovery endpoints under `/.well-known/` and portal companion packs. */
  readonly sendWellKnown?: {
    readonly descriptor?: boolean;
    readonly webfinger?: boolean;
    readonly portalPointer?: boolean;
    readonly faqData?: boolean;
    readonly okfc?: boolean;
  };
  /** Emit a scoped CSP override on the soraneSend E2EE contact page pinning relay origin(s) in `connect-src`. */
  readonly contactSendPage?: {
    readonly path: string;
    readonly relayOrigins: readonly string[];
  };
  /**
   * Site-root paths (e.g. `"/static/viewer.html"`, `"/viewer.html"`) hosting the self-contained
   * offline `@sorane/xml` single-file `viewer.html` (strict `default-src 'none'; connect-src 'none'`).
   */
  readonly standaloneViewerPaths?: readonly (string | StandaloneViewerHeaderTarget)[];
  /**
   * Site-root paths (e.g. `"/viewer-strict/index.html"`) hosting the split Strict-CSP `@sorane/xml`
   * viewer (`data-viewer-mode="strict-csp"`, zero `'unsafe-inline'`, SRI-verified scripts/styles).
   */
  readonly strictViewerPaths?: readonly (
    | string
    | { readonly path: string; readonly embedParentOrigin?: string }
  )[];
  /** Site-root subdirectory (e.g. `"schemas"`) hosting official Draft 2020-12 JSON Schemas with public CORS headers. */
  readonly xmlSchemasOutDir?: string;
  /** Emit scoped headers for RFC 9116 `/.well-known/security.txt`. */
  readonly hasSecurityTxt?: boolean;
}

export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
}

function sanitizeRelayOrigins(origins: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of origins) {
    const cleaned = sanitizeHeaderValue(raw);
    if (!cleaned) continue;
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      continue;
    }
    const isLocalHttp =
      parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.username || parsed.password || (parsed.protocol !== "https:" && !isLocalHttp)) {
      continue;
    }
    if (!seen.has(parsed.origin)) {
      seen.add(parsed.origin);
      out.push(parsed.origin);
    }
  }
  return out;
}

export function resolveCspProfile(security?: SecurityConfig): CspProfile {
  return security?.csp_profile === "standard" ? "standard" : "strict";
}

export function buildContentSecurityPolicy(
  profile: CspProfile,
  googleAnalyticsScriptHash?: string,
): string {
  const scriptSrc =
    profile === "strict" ? ["'self'"] : ["'self'", "https://static.cloudflareinsights.com"];
  const connectSrc = profile === "strict" ? ["'self'"] : ["'self'", "https:"];
  if (googleAnalyticsScriptHash) {
    scriptSrc.push("https://www.googletagmanager.com", googleAnalyticsScriptHash);
    if (profile === "strict") {
      connectSrc.push(
        "https://*.google-analytics.com",
        "https://*.analytics.google.com",
        "https://*.googletagmanager.com",
      );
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

/**
 * Build a scoped Content-Security-Policy for a `soraneSend` E2EE contact page:
 * keeps `script-src 'self'` and `style-src 'self'` (zero `'unsafe-inline'`, zero `'unsafe-eval'`)
 * while pinning only the organization's verified relay origin(s) in `connect-src`.
 */
export function buildContactSendContentSecurityPolicy(
  profile: CspProfile,
  relayOrigins: readonly string[],
  googleAnalyticsScriptHash?: string,
): string {
  const scriptSrc =
    profile === "strict" ? ["'self'"] : ["'self'", "https://static.cloudflareinsights.com"];
  // Always pin connect-src strictly to 'self' + verified relay origins on E2EE contact pages
  // regardless of profile so form payloads cannot be exfiltrated to arbitrary HTTPS hosts.
  const connectSrc = ["'self'"];
  for (const origin of sanitizeRelayOrigins(relayOrigins)) {
    if (!connectSrc.includes(origin)) {
      connectSrc.push(origin);
    }
  }
  if (googleAnalyticsScriptHash) {
    scriptSrc.push("https://www.googletagmanager.com", googleAnalyticsScriptHash);
    connectSrc.push(
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://*.googletagmanager.com",
    );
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

/**
 * Build a scoped Content-Security-Policy for client-side `@sorane/xml` Wasm viewer pages:
 * - Allows `'wasm-unsafe-eval'` for WebAssembly instantiation (never JS `'unsafe-eval'`).
 * - Allows `style-src 'self' blob:` and `frame-src 'self' blob:` so XSLT-transformed HTML forms
 *   render inside `sandbox=""` iframes with scripts blocked (zero `'unsafe-inline'`).
 * - Restricts `connect-src` to `'self'` (plus GA if configured) so local documents cannot be
 *   exfiltrated to third-party origins.
 */
export function buildViewerContentSecurityPolicy(
  profile: CspProfile,
  googleAnalyticsScriptHash?: string,
): string {
  const scriptSrc =
    profile === "strict"
      ? ["'self'", "'wasm-unsafe-eval'"]
      : ["'self'", "'wasm-unsafe-eval'", "https://static.cloudflareinsights.com"];
  const connectSrc = ["'self'"];
  if (googleAnalyticsScriptHash) {
    scriptSrc.push("https://www.googletagmanager.com", googleAnalyticsScriptHash);
    connectSrc.push(
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://*.googletagmanager.com",
    );
  }
  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' blob:",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return directives.join("; ");
}

function normalizeCspHashes(hashes?: readonly string[]): string[] {
  if (!hashes?.length) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of hashes) {
    const cleaned = sanitizeHeaderValue(raw);
    const unquoted = cleaned.replace(/^'(.*)'$/, "$1");
    if (!/^sha(?:256|384|512)-[A-Za-z0-9+/=]+$/.test(unquoted)) continue;
    const token = `'${unquoted}'`;
    if (!seen.has(token)) {
      seen.add(token);
      out.push(token);
    }
  }
  return out;
}

/**
 * Build a scoped Content-Security-Policy matching the self-contained offline `@sorane/xml`
 * single-file `viewer.html` (`default-src 'none'`, `connect-src 'none'`, `worker-src blob:`,
 * `'wasm-unsafe-eval'`, zero `'unsafe-inline'`, and `frame-ancestors 'none'`).
 */
export function buildStandaloneOfflineViewerContentSecurityPolicy(opts?: {
  readonly scriptHashes?: readonly string[];
  readonly styleHashes?: readonly string[];
}): string {
  const scriptHashes = normalizeCspHashes(opts?.scriptHashes);
  const styleHashes = normalizeCspHashes(opts?.styleHashes);
  const scriptSrc =
    scriptHashes.length > 0
      ? [...scriptHashes, "'wasm-unsafe-eval'"].join(" ")
      : "'self' 'wasm-unsafe-eval'";
  const styleSrc = styleHashes.length > 0 ? styleHashes.join(" ") : "'self' blob:";
  return [
    "default-src 'none'",
    `script-src ${scriptSrc}`,
    "worker-src blob:",
    "connect-src 'none'",
    `style-src ${styleSrc}`,
    "font-src data:",
    "img-src data:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * Return true when an HTML snippet matches the self-contained offline `@sorane/xml`
 * `viewer.html` meta CSP (`default-src 'none'`, `connect-src 'none'`, `'wasm-unsafe-eval'`,
 * `worker-src blob:`), guarding against weakening CSP for arbitrary static HTML files.
 */
export function isStandaloneOfflineViewerHtmlHead(headChunk: string): boolean {
  const metaMatch = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(
    headChunk,
  );
  if (!metaMatch) return false;
  const csp = metaMatch[1]!;
  return (
    csp.includes("default-src 'none'") &&
    csp.includes("connect-src 'none'") &&
    csp.includes("'wasm-unsafe-eval'") &&
    csp.includes("worker-src blob:")
  );
}

/**
 * Build a Strict-CSP Content-Security-Policy matching the split `@sorane/xml` `viewer-strict`
 * HTML document (`default-src 'none'`, zero `'unsafe-inline'`, `script-src 'self'` without
 * `'wasm-unsafe-eval'` — WASM compilation is isolated to `worker.js` via
 * `buildStrictCspViewerWorkerContentSecurityPolicy()`).
 * When `embedParentOrigin` is a valid HTTPS (or localhost HTTP) origin, permits framing solely by
 * that origin; otherwise keeps `frame-ancestors 'none'`.
 */
export function buildStrictCspViewerContentSecurityPolicy(embedParentOrigin?: string): string {
  const allowedOrigin =
    embedParentOrigin === "'self'"
      ? "'self'"
      : embedParentOrigin
        ? sanitizeRelayOrigins([embedParentOrigin])[0]
        : undefined;
  return [
    "default-src 'none'",
    "script-src 'self'",
    "worker-src 'self'",
    "connect-src 'self'",
    "style-src 'self' blob:",
    "font-src 'self' data:",
    "img-src 'self' data:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${allowedOrigin ?? "'none'"}`,
  ].join("; ");
}

/**
 * Build a Strict-CSP Content-Security-Policy for the split `@sorane/xml` `viewer-strict/worker.js`
 * Web Worker: isolates `'wasm-unsafe-eval'` strictly to the Worker execution context while keeping
 * `default-src 'none'`, `object-src 'none'`, `worker-src 'none'`, and `connect-src 'self'`.
 */
export function buildStrictCspViewerWorkerContentSecurityPolicy(): string {
  return [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "connect-src 'self'",
    "worker-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
  ].join("; ");
}

/**
 * Return true when an HTML head snippet matches the split Strict-CSP `@sorane/xml`
 * `viewer-strict/index.html` (`data-viewer-mode="strict-csp"`, meta CSP with `default-src 'none'`,
 * `script-src 'self'` (or legacy `'wasm-unsafe-eval'`), `worker-src 'self'`, and zero `'unsafe-inline'`).
 */
export function isStrictCspViewerHtmlHead(headChunk: string): boolean {
  if (!/<html\b[^>]*\bdata-viewer-mode="strict-csp"/i.test(headChunk)) return false;
  const metaMatch = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(
    headChunk,
  );
  if (!metaMatch) return false;
  const csp = metaMatch[1]!;
  return (
    !csp.includes("unsafe-inline") &&
    csp.includes("default-src 'none'") &&
    /(?:^|;\s*)script-src\s+'self'(?:\s+'wasm-unsafe-eval')?(?:;|$)/.test(csp) &&
    csp.includes("worker-src 'self'")
  );
}

/**
 * Extract the pinned `data-embed-parent-origin` attribute from a Strict-CSP viewer head, if any.
 */
export function extractStrictViewerEmbedOrigin(headChunk: string): string | undefined {
  const match = /<html\b[^>]*\bdata-embed-parent-origin="([^"]+)"/i.exec(headChunk);
  if (!match) return undefined;
  return sanitizeRelayOrigins([match[1]!])[0];
}

function expandStrictViewerLocations(rawPath: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (loc: string) => {
    if (!loc.startsWith("/") || seen.has(loc)) return;
    seen.add(loc);
    out.push(loc);
  };
  const loc = sanitizeHeaderValue(rawPath);
  if (!loc.startsWith("/")) return out;
  push(loc);
  if (loc.endsWith("/index.html")) {
    const dir = loc.slice(0, -"/index.html".length);
    if (dir.length > 0) {
      push(`${dir}/`);
      push(dir);
    } else {
      push("/");
    }
  } else if (loc.endsWith(".html") && loc !== "/index.html") {
    push(loc.slice(0, -".html".length));
  }
  return out;
}

function expandViewerLocations(rawPaths: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (loc: string) => {
    if (!loc.startsWith("/") || seen.has(loc)) return;
    seen.add(loc);
    out.push(loc);
  };
  for (const raw of rawPaths) {
    const loc = sanitizeHeaderValue(raw);
    if (!loc.startsWith("/")) continue;
    push(loc);
    // Cloudflare Pages Pretty URLs also serve `/foo.html` at `/foo`.
    if (loc.endsWith(".html") && loc !== "/index.html" && !loc.endsWith("/index.html")) {
      push(loc.slice(0, -".html".length));
    }
  }
  return out;
}

export function buildSecurityHeadersFile(
  security: SecurityConfig | undefined,
  opts: BuildSecurityHeadersOptions = {},
): string {
  const profile = resolveCspProfile(security);
  const csp = buildContentSecurityPolicy(profile, opts.googleAnalyticsScriptHash);
  const globalLines = [
    "/*",
    "  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload",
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
  if (odrlUrl && /^(?:https:\/\/[^\s<>";,]+|\/(?!\/)[^\s<>";,]*)$/i.test(odrlUrl)) {
    globalLines.push(`  Link: <${odrlUrl}>; rel="describedby"; type="application/ld+json"`);
  }

  const blocks = [
    globalLines.join("\n"),
    "/assets/*\n  Cache-Control: public, max-age=31536000, immutable",
  ];

  const websubHub = opts.websubHub ? sanitizeHeaderValue(opts.websubHub) : "";
  if (websubHub && /^https:\/\/[^\s<>";,]+$/i.test(websubHub)) {
    try {
      const parsedHub = new URL(websubHub);
      if (
        parsedHub.protocol === "https:" &&
        !parsedHub.username &&
        !parsedHub.password &&
        parsedHub.hostname
      ) {
        blocks.push(`/feed.xml\n  Link: <${parsedHub.href}>; rel="hub"`);
      }
    } catch {
      // Ignore malformed websub hub URL
    }
  }

  const pathHeaders = new Map<string, string[]>();
  const ensurePathLines = (loc: string): string[] => {
    let lines = pathHeaders.get(loc);
    if (!lines) {
      lines = [];
      pathHeaders.set(loc, lines);
    }
    return lines;
  };

  for (const p of opts.pathPolicies ?? []) {
    const loc = sanitizeHeaderValue(p.location);
    if (!loc.startsWith("/") || /\s/.test(loc)) continue;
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
      ensurePathLines(loc).push(...pathLines);
    }
  }

  const viewerLocations = expandViewerLocations(opts.viewerPaths ?? []);
  if (viewerLocations.length > 0) {
    const viewerCsp = buildViewerContentSecurityPolicy(profile, opts.googleAnalyticsScriptHash);
    for (const loc of viewerLocations) {
      ensurePathLines(loc).push(
        "  ! Content-Security-Policy",
        `  Content-Security-Policy: ${viewerCsp}`,
      );
    }
  }

  if (opts.contactSendPage) {
    const relayOrigins = sanitizeRelayOrigins(opts.contactSendPage.relayOrigins);
    const contactLocations = expandViewerLocations([opts.contactSendPage.path]);
    if (relayOrigins.length > 0 && contactLocations.length > 0) {
      const contactCsp = buildContactSendContentSecurityPolicy(
        profile,
        relayOrigins,
        opts.googleAnalyticsScriptHash,
      );
      for (const loc of contactLocations) {
        ensurePathLines(loc).push(
          "  ! Content-Security-Policy",
          `  Content-Security-Policy: ${contactCsp}`,
        );
      }
    }
  }

  if (opts.sendWellKnown?.descriptor) {
    ensurePathLines("/.well-known/sorane-send.json").push(
      "  Content-Type: application/json; charset=utf-8",
      "  Access-Control-Allow-Origin: *",
      "  ! Cross-Origin-Resource-Policy",
      "  Cross-Origin-Resource-Policy: cross-origin",
      "  Cache-Control: public, max-age=300",
    );
  }
  if (opts.sendWellKnown?.webfinger) {
    ensurePathLines("/.well-known/webfinger").push(
      "  Content-Type: application/jrd+json; charset=utf-8",
      "  Access-Control-Allow-Origin: *",
      "  ! Cross-Origin-Resource-Policy",
      "  Cross-Origin-Resource-Policy: cross-origin",
      "  Cache-Control: public, max-age=300",
    );
  }
  if (opts.sendWellKnown?.portalPointer) {
    ensurePathLines("/.well-known/sorane-portal.json").push(
      "  Content-Type: application/json; charset=utf-8",
      "  Access-Control-Allow-Origin: *",
      "  ! Cross-Origin-Resource-Policy",
      "  Cross-Origin-Resource-Policy: cross-origin",
      "  Cache-Control: public, max-age=300",
    );
    if (opts.sendWellKnown.faqData) {
      ensurePathLines("/data/faq.json").push(
        "  Content-Type: application/json; charset=utf-8",
        "  Access-Control-Allow-Origin: *",
        "  ! Cross-Origin-Resource-Policy",
        "  Cross-Origin-Resource-Policy: cross-origin",
        "  Cache-Control: public, max-age=300",
      );
    }
    if (opts.sendWellKnown.okfc) {
      ensurePathLines("/okf/site.okfc").push(
        "  Content-Type: application/vnd.sqlite3",
        "  Access-Control-Allow-Origin: *",
        "  ! Cross-Origin-Resource-Policy",
        "  Cross-Origin-Resource-Policy: cross-origin",
        "  Cache-Control: public, max-age=300",
      );
    }
  }

  for (const rawTarget of opts.standaloneViewerPaths ?? []) {
    const targetPath = typeof rawTarget === "string" ? rawTarget : rawTarget.path;
    const standaloneCsp = buildStandaloneOfflineViewerContentSecurityPolicy(
      typeof rawTarget === "string"
        ? undefined
        : { scriptHashes: rawTarget.scriptHashes, styleHashes: rawTarget.styleHashes },
    );
    for (const loc of expandViewerLocations([targetPath])) {
      ensurePathLines(loc).push(
        "  ! Content-Security-Policy",
        `  Content-Security-Policy: ${standaloneCsp}`,
        "  ! Referrer-Policy",
        "  Referrer-Policy: no-referrer",
        "  Cache-Control: no-transform",
      );
    }
  }
  if (opts.hasSecurityTxt) {
    ensurePathLines("/.well-known/security.txt").push(
      "  Content-Type: text/plain; charset=utf-8",
      "  Cache-Control: public, max-age=3600",
    );
  }
  const strictWorkerCsp = buildStrictCspViewerWorkerContentSecurityPolicy();
  for (const rawTarget of opts.strictViewerPaths ?? []) {
    const targetPath = typeof rawTarget === "string" ? rawTarget : rawTarget.path;
    const embedOrigin = typeof rawTarget === "string" ? undefined : rawTarget.embedParentOrigin;
    const allowedOrigin =
      embedOrigin === "'self'"
        ? "'self'"
        : embedOrigin
          ? sanitizeRelayOrigins([embedOrigin])[0]
          : undefined;
    const strictCsp = buildStrictCspViewerContentSecurityPolicy(allowedOrigin);
    for (const loc of expandStrictViewerLocations(targetPath)) {
      const lines = [
        "  ! Content-Security-Policy",
        `  Content-Security-Policy: ${strictCsp}`,
        "  ! Referrer-Policy",
        "  Referrer-Policy: no-referrer",
        "  Cache-Control: no-transform",
      ];
      if (allowedOrigin === "'self'") {
        lines.push("  ! X-Frame-Options", "  X-Frame-Options: SAMEORIGIN");
      } else if (allowedOrigin) {
        lines.push("  ! X-Frame-Options");
      }
      ensurePathLines(loc).push(...lines);
    }
    const cleanTarget = sanitizeHeaderValue(targetPath);
    if (cleanTarget.startsWith("/")) {
      const dir = cleanTarget.endsWith("/index.html")
        ? cleanTarget.slice(0, -"/index.html".length)
        : cleanTarget.endsWith("/")
          ? cleanTarget.slice(0, -1)
          : cleanTarget.slice(0, cleanTarget.lastIndexOf("/"));
      const workerLoc = dir ? `${dir}/worker.js` : "/worker.js";
      ensurePathLines(workerLoc).push(
        "  ! Content-Security-Policy",
        `  Content-Security-Policy: ${strictWorkerCsp}`,
        "  ! Referrer-Policy",
        "  Referrer-Policy: no-referrer",
        "  Cache-Control: no-transform",
      );
    }
  }
  if (opts.xmlSchemasOutDir) {
    const cleanedDir = sanitizeHeaderValue(opts.xmlSchemasOutDir).replace(/^\/+|\/+$/g, "");
    if (cleanedDir && !cleanedDir.includes("..") && !/\s/.test(cleanedDir)) {
      ensurePathLines(`/${cleanedDir}/*`).push(
        "  Content-Type: application/schema+json; charset=utf-8",
        "  Access-Control-Allow-Origin: *",
        "  ! Cross-Origin-Resource-Policy",
        "  Cross-Origin-Resource-Policy: cross-origin",
        "  Cache-Control: public, max-age=3600",
      );
    }
  }
  for (const [loc, lines] of pathHeaders.entries()) {
    blocks.push(`${loc}\n${lines.join("\n")}`);
  }

  return `${blocks.join("\n\n")}\n`;
}
