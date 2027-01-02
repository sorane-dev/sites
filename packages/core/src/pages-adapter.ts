/**
 * Cloudflare Pages Functions thin adapter for sorane static sites.
 *
 * Provides:
 * - RFC 9110 `Accept` Content Negotiation (`text/markdown`, `text/turtle`, `application/ld+json`)
 * - Read-only JSON-RPC 2.0 Remote MCP endpoint (`POST /_mcp`) backed by static `env.ASSETS`
 * - RFC 8288 `Link` discovery headers (`service-desc`, WebSub `hub` / `self`)
 *
 * Uses Web Standards APIs only (zero `node:*` imports) so it runs in default
 * Cloudflare Pages Functions workers without requiring `nodejs_compat`.
 */

import {
  exactQForType,
  normalizeSafeMcpPath,
  parseAcceptHeader,
  qForType,
  validHttpsLinkUrl,
  type AcceptCandidate,
} from "./web/accept-negotiate.ts";
import {
  DEFAULT_MCP_SERVER_VERSION,
  handleJsonRpcMcpRequest,
  isCloudflareReservedPath,
  readBoundedBytes,
} from "./web/mcp-protocol.ts";

export { parseAcceptHeader, type AcceptCandidate } from "./web/accept-negotiate.ts";

const DEFAULT_MAX_ASSET_BYTES = 1048576;

const READABLE_MIME_BY_EXT: ReadonlyMap<string, string> = new Map([
  [".md", "text/markdown; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".jsonld", "application/ld+json; charset=utf-8"],
  [".ttl", "text/turtle; charset=utf-8"],
  [".xml", "application/xml; charset=utf-8"],
  [".csv", "text/csv; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
]);

const WELL_KNOWN_DISCOVERY_FILES: ReadonlyArray<{
  readonly path: string;
  readonly mimeType: string;
}> = [
  { path: "llms.txt", mimeType: "text/plain" },
  { path: "catalog.jsonld", mimeType: "application/ld+json" },
  { path: "catalog-dcat.jsonld", mimeType: "application/ld+json" },
  { path: "catalog-dcat.ttl", mimeType: "text/turtle" },
  { path: "datapackage.json", mimeType: "application/json" },
  { path: "policy.odrl.jsonld", mimeType: "application/ld+json" },
  { path: ".well-known/tdmrep.json", mimeType: "application/json" },
  { path: ".well-known/security.txt", mimeType: "text/plain" },
  { path: ".well-known/sorane-send.json", mimeType: "application/json" },
  { path: ".well-known/sorane-portal.json", mimeType: "application/json" },
  { path: ".well-known/webfinger", mimeType: "application/jrd+json" },
  { path: "robots.txt", mimeType: "text/plain" },
  { path: "feed.xml", mimeType: "application/xml" },
  { path: "sitemap.xml", mimeType: "application/xml" },
];

export interface PagesAssetFetcher {
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>;
}

export interface PagesAdapterContext {
  readonly request: Request;
  readonly env: { readonly ASSETS: PagesAssetFetcher };
  readonly next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
}

export interface PagesAdapterOptions {
  /** Enable RFC 9110 `Accept` Content Negotiation (default `true`). */
  readonly contentNegotiation?: boolean;
  /** Enable read-only Remote MCP endpoint (default `true`). */
  readonly mcp?: boolean;
  /** Path for Remote MCP endpoint (default `"/_mcp"`). */
  readonly mcpPath?: string;
  /** Site identifier used in `sorane://<siteId>/...` resource URIs (default `url.hostname`). */
  readonly siteId?: string;
  /** Append RFC 8288 `Link` discovery headers when applicable (default `true`). */
  readonly discoveryLinks?: boolean;
  /** Optional `https://` WebSub hub URL for `/feed.xml` discovery headers. */
  readonly websubHub?: string;
  /** Server version advertised in MCP `initialize`. */
  readonly serverVersion?: string;
  /** Maximum readable asset size in bytes for MCP tools/resources (default `1048576`). */
  readonly maxAssetBytes?: number;
}

export interface NegotiationCandidate {
  readonly path: string;
  readonly mime: string;
}

export interface NegotiationPlan {
  readonly candidates: readonly NegotiationCandidate[];
  readonly varyAccept: boolean;
}

/** Validate a site-relative asset path for safe `ASSETS.fetch` lookups. */
export function safeAssetPath(path: string): boolean {
  if (!path || path.startsWith("/") || /[\\?#%]/.test(path) || /[\x00-\x1f\x7f]/.test(path)) {
    return false;
  }
  if (isCloudflareReservedPath(path)) {
    return false;
  }
  const segments = path.split("/");
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") return false;
    if (seg.startsWith(".") && seg !== ".well-known") return false;
    if (!/^[a-zA-Z0-9._-]+$/.test(seg)) return false;
  }
  return true;
}

/**
 * Plan alternate static asset probes based on RFC 9110 `Accept` while keeping
 * browser requests (`text/html` or wildcard `Accept`) untouched with zero extra asset fetches.
 */
export function planContentNegotiation(
  acceptHeader: string | null,
  requestedPath: string,
): NegotiationPlan {
  if (!safeAssetPath(requestedPath)) {
    return { candidates: [], varyAccept: false };
  }
  const candidates = parseAcceptHeader(acceptHeader);

  if (requestedPath === "index.html") {
    const htmlQ = qForType(candidates, "text/html");
    const groups: ReadonlyArray<{
      readonly mime: string;
      readonly q: number;
      readonly probes: readonly NegotiationCandidate[];
    }> = [
      {
        mime: "text/turtle",
        q: exactQForType(candidates, "text/turtle"),
        probes: [{ path: "catalog-dcat.ttl", mime: "text/turtle; charset=utf-8" }],
      },
      {
        mime: "application/ld+json",
        q: exactQForType(candidates, "application/ld+json"),
        probes: [
          { path: "catalog-dcat.jsonld", mime: "application/ld+json; charset=utf-8" },
          { path: "catalog.jsonld", mime: "application/ld+json; charset=utf-8" },
        ],
      },
      {
        mime: "text/markdown",
        q: exactQForType(candidates, "text/markdown"),
        probes: [
          { path: "llms.txt", mime: "text/markdown; charset=utf-8" },
          { path: "index.md", mime: "text/markdown; charset=utf-8" },
        ],
      },
    ];
    const winning = groups.filter((g) => g.q > 0 && g.q > htmlQ).sort((a, b) => b.q - a.q);
    return {
      candidates: winning.flatMap((g) => g.probes),
      varyAccept: true,
    };
  }

  if (requestedPath.endsWith(".html")) {
    const mdPath = requestedPath.replace(/\.html$/, ".md");
    if (!safeAssetPath(mdPath)) {
      return { candidates: [], varyAccept: false };
    }
    const htmlQ = qForType(candidates, "text/html");
    const mdQ = exactQForType(candidates, "text/markdown");
    return {
      candidates:
        mdQ > 0 && mdQ > htmlQ ? [{ path: mdPath, mime: "text/markdown; charset=utf-8" }] : [],
      varyAccept: true,
    };
  }

  if (requestedPath === "catalog-dcat.jsonld") {
    const jsonQ = qForType(candidates, "application/ld+json");
    const ttlQ = exactQForType(candidates, "text/turtle");
    return {
      candidates:
        ttlQ > 0 && ttlQ > jsonQ
          ? [{ path: "catalog-dcat.ttl", mime: "text/turtle; charset=utf-8" }]
          : [],
      varyAccept: true,
    };
  }

  if (requestedPath === "catalog-dcat.ttl") {
    const ttlQ = qForType(candidates, "text/turtle");
    const jsonQ = exactQForType(candidates, "application/ld+json");
    return {
      candidates:
        jsonQ > 0 && jsonQ > ttlQ
          ? [{ path: "catalog-dcat.jsonld", mime: "application/ld+json; charset=utf-8" }]
          : [],
      varyAccept: true,
    };
  }

  return { candidates: [], varyAccept: false };
}

/** Merge a header token into `Vary` without removing existing entries. */
export function mergeVaryHeader(headers: Headers, value: string): void {
  const existing = headers.get("Vary");
  if (!existing) {
    headers.set("Vary", value);
    return;
  }
  const tokens = existing
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const lowerTarget = value.toLowerCase();
  if (tokens.some((t) => t.toLowerCase() === lowerTarget || t === "*")) {
    return;
  }
  headers.set("Vary", [...tokens, value].join(", "));
}

/** Append RFC 8288 `Link` entries while preserving existing `Link` headers. */
export function appendLinkHeaders(headers: Headers, links: readonly string[]): void {
  const existing = headers.get("Link") ?? "";
  for (const link of links) {
    const sanitized = link.replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
    if (!sanitized) continue;
    if (existing.includes(sanitized)) continue;
    headers.append("Link", sanitized);
  }
}

function normalizeRequestedPath(pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  let rel = decoded.replace(/^\/+/, "");
  if (!rel || rel.endsWith("/")) {
    rel += "index.html";
  }
  return rel;
}

function isHtmlContentType(res: Response): boolean {
  const ct = res.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  return ct === "text/html";
}

function readableMimeForPath(path: string): string | undefined {
  const slash = path.lastIndexOf("/");
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  const lastDot = base.lastIndexOf(".");
  if (lastDot <= 0) return undefined;
  return READABLE_MIME_BY_EXT.get(base.slice(lastDot).toLowerCase());
}

async function readAssetText(
  assets: PagesAssetFetcher,
  origin: string,
  relPath: string,
  maxAssetBytes: number,
): Promise<{ text: string; mimeType: string } | null> {
  if (!safeAssetPath(relPath)) return null;
  const mimeType = readableMimeForPath(relPath);
  if (!mimeType) return null;
  const res = await assets.fetch(
    new Request(new URL(`/${relPath}`, origin).toString(), { method: "GET" }),
  );
  if (res.status !== 200) {
    await res.body?.cancel();
    return null;
  }
  if (!relPath.endsWith(".html") && isHtmlContentType(res)) {
    await res.body?.cancel();
    return null;
  }
  const bounded = await readBoundedBytes(res, maxAssetBytes);
  if (!bounded.ok) return null;
  return {
    text: new TextDecoder("utf-8").decode(bounded.bytes),
    mimeType: mimeType.split(";")[0]!.trim(),
  };
}

async function headAssetExists(
  assets: PagesAssetFetcher,
  origin: string,
  relPath: string,
): Promise<boolean> {
  if (!safeAssetPath(relPath)) return false;
  const res = await assets.fetch(
    new Request(new URL(`/${relPath}`, origin).toString(), { method: "HEAD" }),
  );
  await res.body?.cancel();
  if (res.status !== 200) return false;
  if (!relPath.endsWith(".html") && isHtmlContentType(res)) return false;
  return true;
}

function deriveMdPathFromCatalogUrl(rawUrl: unknown, origin: string): string | null {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  try {
    const resolved = new URL(rawUrl.trim(), origin);
    const decoded = decodeURIComponent(resolved.pathname);
    let rel = decoded.replace(/^\/+/, "");
    if (!rel || rel.endsWith("/")) rel += "index.html";
    if (!rel.endsWith(".html")) return null;
    const mdRel = rel.replace(/\.html$/, ".md");
    return safeAssetPath(mdRel) ? mdRel : null;
  } catch {
    return null;
  }
}

function extractContentSignals(robotsTxt: string): string[] {
  const out: string[] = [];
  for (const line of robotsTxt.split(/\r?\n/)) {
    const m = /^content-signal\s*:\s*(.+)$/i.exec(line.trim());
    if (m && m[1]) out.push(m[1].trim());
  }
  return out;
}

/**
 * Handle read-only JSON-RPC 2.0 MCP requests backed by Cloudflare Pages `env.ASSETS`.
 */
export async function handlePagesMcpRequest(
  request: Request,
  assets: PagesAssetFetcher,
  opts: {
    readonly siteId?: string;
    readonly serverVersion?: string;
    readonly maxAssetBytes?: number;
  } = {},
): Promise<Response> {
  const url = new URL(request.url);
  const siteId = opts.siteId?.trim() || url.hostname || "site";
  const serverVersion = opts.serverVersion ?? DEFAULT_MCP_SERVER_VERSION;
  const maxAssetBytes = opts.maxAssetBytes ?? DEFAULT_MAX_ASSET_BYTES;

  return handleJsonRpcMcpRequest(request, {
    siteId,
    serverName: "sorane-pages-mcp",
    serverVersion,
    readTextFile: (relPath) => readAssetText(assets, url.origin, relPath, maxAssetBytes),
    async listResources() {
      const resourceMap = new Map<string, string>();
      const [headResults, cat] = await Promise.all([
        Promise.all(
          WELL_KNOWN_DISCOVERY_FILES.map(async (f) => ({
            ...f,
            exists: await headAssetExists(assets, url.origin, f.path),
          })),
        ),
        readAssetText(assets, url.origin, "catalog.jsonld", maxAssetBytes),
      ]);
      for (const f of headResults) {
        if (f.exists) resourceMap.set(f.path, f.mimeType);
      }
      if (cat) {
        try {
          const parsed = JSON.parse(cat.text) as {
            url?: unknown;
            dataset?: Array<Record<string, unknown>>;
            hasPart?: Array<Record<string, unknown>>;
          };
          const catalogOrigin =
            typeof parsed.url === "string"
              ? (() => {
                  try {
                    return new URL(parsed.url).origin;
                  } catch {
                    return url.origin;
                  }
                })()
              : url.origin;
          for (const item of [...(parsed.dataset ?? []), ...(parsed.hasPart ?? [])]) {
            const mdPath = deriveMdPathFromCatalogUrl(item.url ?? item["@id"], catalogOrigin);
            if (mdPath && !resourceMap.has(mdPath)) {
              resourceMap.set(mdPath, "text/markdown");
            }
          }
        } catch {
          // Ignore malformed catalog when listing discovery files
        }
      }
      return [...resourceMap.entries()].map(([path, mimeType]) => ({
        uri: `sorane://${siteId}/${path}`,
        name: path,
        mimeType,
      }));
    },
    async getUsagePolicyPayload() {
      const [odrl, tdmrep, robots] = await Promise.all([
        readAssetText(assets, url.origin, "policy.odrl.jsonld", maxAssetBytes),
        readAssetText(assets, url.origin, ".well-known/tdmrep.json", maxAssetBytes),
        readAssetText(assets, url.origin, "robots.txt", maxAssetBytes),
      ]);
      const contentSignals = robots ? extractContentSignals(robots.text) : [];
      return {
        odrl: odrl ? JSON.parse(odrl.text) : null,
        tdmrep: tdmrep ? JSON.parse(tdmrep.text) : null,
        contentSignal: contentSignals[0] ?? null,
        contentSignals,
      };
    },
  });
}

/**
 * Process an incoming Cloudflare Pages Functions request with optional
 * Content Negotiation, Remote MCP (`/_mcp`), and discovery `Link` headers.
 */
export async function handlePagesRequest(
  context: PagesAdapterContext,
  options: PagesAdapterOptions = {},
): Promise<Response> {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const mcpEnabled = options.mcp !== false;
  const mcpPath = normalizeSafeMcpPath(options.mcpPath);

  if (mcpEnabled && url.pathname === mcpPath) {
    if (request.method !== "POST" && request.method !== "OPTIONS") {
      return new Response("Method not allowed", {
        status: 405,
        headers: {
          Allow: "POST, OPTIONS",
          "Cache-Control": "no-store",
        },
      });
    }
    return handlePagesMcpRequest(request, env.ASSETS, {
      siteId: options.siteId ?? url.hostname,
      serverVersion: options.serverVersion,
      maxAssetBytes: options.maxAssetBytes,
    });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return next();
  }

  const requestedPath = normalizeRequestedPath(url.pathname);
  if (requestedPath === null) {
    return new Response("Bad Request", { status: 400 });
  }

  const negotiationEnabled = options.contentNegotiation !== false;
  const plan = negotiationEnabled
    ? planContentNegotiation(request.headers.get("Accept"), requestedPath)
    : { candidates: [], varyAccept: false };

  for (const candidate of plan.candidates) {
    const altRes = await env.ASSETS.fetch(
      new Request(new URL(`/${candidate.path}`, url.origin).toString(), { method: request.method }),
    );
    if (altRes.status === 200 && !isHtmlContentType(altRes)) {
      const h = new Headers(altRes.headers);
      h.set("Content-Type", candidate.mime);
      h.set("Content-Location", `/${candidate.path}`);
      h.set("X-Content-Type-Options", "nosniff");
      mergeVaryHeader(h, "Accept");
      return new Response(request.method === "HEAD" ? null : altRes.body, {
        status: altRes.status,
        statusText: altRes.statusText,
        headers: h,
      });
    }
    await altRes.body?.cancel();
  }

  const response = await next();
  if (response.status !== 200) {
    return response;
  }

  const links: string[] = [];
  if (options.discoveryLinks !== false) {
    if (requestedPath.endsWith(".html") && mcpEnabled) {
      links.push(
        `<${url.origin}${mcpPath}>; rel="service-desc"; type="application/json"; title="MCP"`,
      );
    }
    if (requestedPath === "feed.xml") {
      const hub = validHttpsLinkUrl(options.websubHub);
      if (hub) {
        links.push(`<${hub}>; rel="hub"`);
        links.push(`<${url.origin}/feed.xml>; rel="self"`);
      }
    }
  }

  if (!plan.varyAccept && links.length === 0) {
    return response;
  }

  const headers = new Headers(response.headers);
  if (plan.varyAccept) {
    mergeVaryHeader(headers, "Accept");
  }
  if (links.length > 0) {
    appendLinkHeaders(headers, links);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Create a Cloudflare Pages Functions `onRequest` middleware handler. */
export function createPagesMiddleware(
  options: PagesAdapterOptions = {},
): (context: PagesAdapterContext) => Promise<Response> {
  return (context: PagesAdapterContext) => handlePagesRequest(context, options);
}
