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

const MAX_MCP_BODY = 16384;
const DEFAULT_MAX_ASSET_BYTES = 1048576;
const DEFAULT_SERVER_VERSION = "0.8.0";

const CLOUDFLARE_RESERVED_PATHS = new Set([
  "_headers",
  "_redirects",
  "_routes.json",
  "_worker.js",
]);

const READABLE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jsonld": "application/ld+json; charset=utf-8",
  ".ttl": "text/turtle; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".html": "text/html; charset=utf-8",
};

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
  { path: ".well-known/sorane-send.json", mimeType: "application/json" },
  { path: ".well-known/webfinger", mimeType: "application/jrd+json" },
  { path: "robots.txt", mimeType: "text/plain" },
  { path: "feed.xml", mimeType: "application/xml" },
  { path: "sitemap.xml", mimeType: "application/xml" },
];

const MCP_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "MCP-Protocol-Version": "2025-03-26",
  "Access-Control-Allow-Origin": "*",
} as const;

const MCP_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version",
  "Access-Control-Max-Age": "600",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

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
  /** Server version advertised in MCP `initialize` (default `"0.8.0"`). */
  readonly serverVersion?: string;
  /** Maximum readable asset size in bytes for MCP tools/resources (default `1048576`). */
  readonly maxAssetBytes?: number;
}

export interface AcceptCandidate {
  readonly type: string;
  readonly q: number;
  readonly specificity: number;
}

export interface NegotiationCandidate {
  readonly path: string;
  readonly mime: string;
}

export interface NegotiationPlan {
  readonly candidates: readonly NegotiationCandidate[];
  readonly varyAccept: boolean;
}

interface JsonRpcRequest {
  readonly jsonrpc: "2.0";
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

const TOOLS = [
  {
    name: "list_pages",
    description: "List published pages and datasets from catalog.jsonld",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "Optional schema.org @type or keyword filter" },
        tag: { type: "string", description: "Optional keyword/tag filter" },
        query: { type: "string", description: "Optional case-insensitive title/description substring" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_page",
    description: "Fetch the published Markdown alternate for a page path",
    inputSchema: {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", description: "Site-relative .md or .html path" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "list_datasets",
    description: "List published DCAT datasets (from catalog-dcat.jsonld or catalog.jsonld)",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "get_usage_policy",
    description: "Return machine-readable ODRL 2.2, TDMRep, and Content-Signal usage policy for this site",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "search_content",
    description: "Full-text search across published site content and datasets",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "Search query terms" },
        doc_type: { type: "string", description: "Optional doc_type / @type filter" },
        tag: { type: "string", description: "Optional keyword/tag filter" },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Max results (default 5)" },
      },
      additionalProperties: false,
    },
  },
] as const;

/** Validate a site-relative asset path for safe `ASSETS.fetch` lookups. */
export function safeAssetPath(path: string): boolean {
  if (!path || path.startsWith("/") || /[\\?#%]/.test(path) || /[\x00-\x1f\x7f]/.test(path)) {
    return false;
  }
  const lower = path.toLowerCase();
  if (CLOUDFLARE_RESERVED_PATHS.has(lower) || lower === "functions" || lower.startsWith("functions/")) {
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

function qForType(candidates: readonly AcceptCandidate[], mime: string): number {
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

function exactQForType(candidates: readonly AcceptCandidate[], mime: string): number {
  const exact = candidates.filter((c) => c.type === mime);
  return exact.length > 0 ? Math.max(...exact.map((c) => c.q)) : 0;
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
    const winning = groups
      .filter((g) => g.q > 0 && g.q > htmlQ)
      .sort((a, b) => b.q - a.q);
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
        mdQ > 0 && mdQ > htmlQ
          ? [{ path: mdPath, mime: "text/markdown; charset=utf-8" }]
          : [],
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

function normalizeMcpPath(rawPath: string | undefined): string {
  const trimmed = (rawPath ?? "/_mcp").trim();
  if (!trimmed || trimmed === "/") return "/_mcp";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function validHttpsHub(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname) {
      return undefined;
    }
    return trimmed;
  } catch {
    return undefined;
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
  const lastDot = path.lastIndexOf(".");
  if (lastDot < 0) return undefined;
  const ext = path.slice(lastDot).toLowerCase();
  return READABLE_MIME_BY_EXT[ext];
}

function rpcResult(id: string | number | null | undefined, result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, result }), {
    status: 200,
    headers: MCP_HEADERS,
  });
}

function rpcError(
  id: string | number | null | undefined,
  code: number,
  message: string,
  status = 200,
): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }), {
    status,
    headers: MCP_HEADERS,
  });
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
  const res = await assets.fetch(new Request(new URL(`/${relPath}`, origin).toString(), { method: "GET" }));
  if (res.status !== 200) return null;
  if (!relPath.endsWith(".html") && isHtmlContentType(res)) {
    return null;
  }
  const cl = Number(res.headers.get("Content-Length"));
  if (Number.isFinite(cl) && cl > maxAssetBytes) return null;
  const buf = await res.arrayBuffer();
  if (buf.byteLength > maxAssetBytes) return null;
  return {
    text: new TextDecoder("utf-8").decode(buf),
    mimeType: mimeType.split(";")[0]!.trim(),
  };
}

async function headAssetExists(
  assets: PagesAssetFetcher,
  origin: string,
  relPath: string,
): Promise<boolean> {
  if (!safeAssetPath(relPath)) return false;
  const res = await assets.fetch(new Request(new URL(`/${relPath}`, origin).toString(), { method: "HEAD" }));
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

function scoreSearchTerms(
  terms: readonly string[],
  fields: { title: string; headingPath: string; tags: string; body: string },
): number {
  const titleL = fields.title.toLowerCase();
  const headingL = fields.headingPath.toLowerCase();
  const tagsL = fields.tags.toLowerCase();
  const bodyL = fields.body.toLowerCase();
  let score = 0;
  for (const term of terms) {
    let matched = false;
    if (titleL.includes(term)) {
      score += 3;
      matched = true;
    }
    if (headingL.includes(term)) {
      score += 2;
      matched = true;
    }
    if (tagsL.includes(term)) {
      score += 2;
      matched = true;
    }
    if (bodyL.includes(term)) {
      score += 1;
      matched = true;
    }
    if (!matched) return 0;
  }
  return score;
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
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: MCP_CORS_HEADERS });
  }
  const url = new URL(request.url);
  const siteId = opts.siteId?.trim() || url.hostname || "site";
  const serverVersion = opts.serverVersion ?? DEFAULT_SERVER_VERSION;
  const maxAssetBytes = opts.maxAssetBytes ?? DEFAULT_MAX_ASSET_BYTES;

  const ct = request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
  if (ct !== "application/json") {
    return rpcError(null, -32700, "Content-Type must be application/json", 415);
  }

  let bodyText: string;
  try {
    bodyText = await request.text();
  } catch {
    return rpcError(null, -32700, "Invalid request body", 400);
  }
  if (new TextEncoder().encode(bodyText).byteLength > MAX_MCP_BODY) {
    return rpcError(null, -32600, "Request body too large", 413);
  }

  let req: JsonRpcRequest;
  try {
    const parsed = JSON.parse(bodyText) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      parsed.jsonrpc !== "2.0" ||
      typeof parsed.method !== "string"
    ) {
      return rpcError(null, -32600, "Invalid JSON-RPC 2.0 request", 400);
    }
    req = parsed as unknown as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, "Parse error", 400);
  }

  if (req.method === "notifications/initialized") {
    return new Response(null, { status: 202, headers: { "Cache-Control": "no-store" } });
  }
  if (req.method === "ping") {
    return rpcResult(req.id, {});
  }
  if (req.method === "initialize") {
    return rpcResult(req.id, {
      protocolVersion: "2025-03-26",
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "sorane-pages-mcp", version: serverVersion },
    });
  }
  if (req.method === "tools/list") {
    return rpcResult(req.id, { tools: TOOLS });
  }

  if (req.method === "resources/list") {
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
    const resources = [...resourceMap.entries()].map(([path, mimeType]) => ({
      uri: `sorane://${siteId}/${path}`,
      name: path,
      mimeType,
    }));
    return rpcResult(req.id, { resources });
  }

  if (req.method === "resources/read") {
    const uri = typeof req.params?.uri === "string" ? req.params.uri : "";
    const prefix = `sorane://${siteId}/`;
    if (!uri.startsWith(prefix)) {
      return rpcError(req.id, -32602, "Invalid resource URI");
    }
    const rel = uri.slice(prefix.length);
    const loaded = await readAssetText(assets, url.origin, rel, maxAssetBytes);
    if (!loaded) {
      return rpcError(req.id, -32002, "Resource not found");
    }
    return rpcResult(req.id, {
      contents: [
        {
          uri,
          mimeType: loaded.mimeType,
          text: loaded.text,
        },
      ],
    });
  }

  if (req.method === "tools/call") {
    const name = typeof req.params?.name === "string" ? req.params.name : "";
    const args =
      req.params?.arguments &&
      typeof req.params.arguments === "object" &&
      !Array.isArray(req.params.arguments)
        ? (req.params.arguments as Record<string, unknown>)
        : {};

    if (name === "list_pages") {
      const cat = await readAssetText(assets, url.origin, "catalog.jsonld", maxAssetBytes);
      if (!cat) {
        return rpcResult(req.id, {
          content: [{ type: "text", text: JSON.stringify({ items: [] }) }],
        });
      }
      const parsed = JSON.parse(cat.text) as {
        dataset?: Record<string, unknown>[];
        hasPart?: Record<string, unknown>[];
      };
      const all = [...(parsed.dataset ?? []), ...(parsed.hasPart ?? [])];
      const typeFilter = typeof args.type === "string" ? args.type.trim().toLowerCase() : "";
      const tagFilter = typeof args.tag === "string" ? args.tag.trim().toLowerCase() : "";
      const queryFilter = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
      const filtered = all.filter((item) => {
        const itemType = String(item["@type"] ?? "").toLowerCase();
        const kws = Array.isArray(item.keywords)
          ? item.keywords.map((k) => String(k).toLowerCase())
          : [];
        if (typeFilter && itemType !== typeFilter && !kws.includes(typeFilter)) return false;
        if (tagFilter && !kws.includes(tagFilter)) return false;
        if (queryFilter) {
          const hay = `${String(item.name ?? "")} ${String(item.description ?? "")}`.toLowerCase();
          if (!hay.includes(queryFilter)) return false;
        }
        return true;
      });
      return rpcResult(req.id, {
        content: [{ type: "text", text: JSON.stringify({ items: filtered }, null, 2) }],
      });
    }

    if (name === "get_page") {
      const rawPath = typeof args.path === "string" ? args.path.trim().replace(/^\/+/, "") : "";
      if (!rawPath) {
        return rpcError(req.id, -32602, "Missing required argument: path");
      }
      const mdPath = rawPath.endsWith(".html") ? rawPath.replace(/\.html$/, ".md") : rawPath;
      const loaded = await readAssetText(assets, url.origin, mdPath, maxAssetBytes);
      if (!loaded) {
        return rpcResult(req.id, {
          isError: true,
          content: [{ type: "text", text: `Page not found: ${mdPath}` }],
        });
      }
      return rpcResult(req.id, {
        content: [{ type: "text", text: loaded.text }],
      });
    }

    if (name === "list_datasets") {
      const dcat = await readAssetText(assets, url.origin, "catalog-dcat.jsonld", maxAssetBytes);
      if (dcat) {
        return rpcResult(req.id, {
          content: [{ type: "text", text: dcat.text }],
        });
      }
      const cat = await readAssetText(assets, url.origin, "catalog.jsonld", maxAssetBytes);
      const datasets = cat
        ? ((JSON.parse(cat.text) as { dataset?: unknown[] }).dataset ?? [])
        : [];
      return rpcResult(req.id, {
        content: [{ type: "text", text: JSON.stringify({ dataset: datasets }, null, 2) }],
      });
    }

    if (name === "get_usage_policy") {
      const [odrl, tdmrep, robots] = await Promise.all([
        readAssetText(assets, url.origin, "policy.odrl.jsonld", maxAssetBytes),
        readAssetText(assets, url.origin, ".well-known/tdmrep.json", maxAssetBytes),
        readAssetText(assets, url.origin, "robots.txt", maxAssetBytes),
      ]);
      const contentSignals = robots ? extractContentSignals(robots.text) : [];
      return rpcResult(req.id, {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                odrl: odrl ? JSON.parse(odrl.text) : null,
                tdmrep: tdmrep ? JSON.parse(tdmrep.text) : null,
                contentSignal: contentSignals[0] ?? null,
                contentSignals,
              },
              null,
              2,
            ),
          },
        ],
      });
    }

    if (name === "search_content") {
      const rawQuery = typeof args.query === "string" ? args.query.trim() : "";
      if (!rawQuery || rawQuery.length > 200) {
        return rpcError(req.id, -32602, "query must be a non-empty string up to 200 chars");
      }
      const docTypeFilter =
        typeof args.doc_type === "string" ? args.doc_type.trim().toLowerCase() : "";
      const tagFilter = typeof args.tag === "string" ? args.tag.trim().toLowerCase() : "";
      const rawLimit = typeof args.limit === "number" ? args.limit : 5;
      const limit = Number.isInteger(rawLimit) ? Math.min(20, Math.max(1, rawLimit)) : 5;
      const terms = rawQuery.toLowerCase().split(/\s+/).filter(Boolean);
      if (terms.length === 0) {
        return rpcError(req.id, -32602, "query must contain search terms");
      }

      const idxFile = await readAssetText(assets, url.origin, "assets/search-index.json", maxAssetBytes);
      if (idxFile) {
        const parsed = JSON.parse(idxFile.text) as {
          chunks?: Array<{
            url?: string;
            title?: string;
            heading_path?: string;
            doc_type?: string;
            tags?: string;
            snippet?: string;
            text?: string;
          }>;
        };
        const hits = (parsed.chunks ?? [])
          .filter((c) => {
            if (docTypeFilter && String(c.doc_type ?? "").toLowerCase() !== docTypeFilter) {
              return false;
            }
            if (
              tagFilter &&
              !String(c.tags ?? "")
                .toLowerCase()
                .split(/[\s,]+/)
                .includes(tagFilter)
            ) {
              return false;
            }
            return true;
          })
          .map((c) => {
            const score = scoreSearchTerms(terms, {
              title: String(c.title ?? ""),
              headingPath: String(c.heading_path ?? ""),
              tags: String(c.tags ?? ""),
              body: `${String(c.snippet ?? "")} ${String(c.text ?? "")}`,
            });
            return {
              url: String(c.url ?? ""),
              title: String(c.title ?? ""),
              heading_path: String(c.heading_path ?? ""),
              doc_type: String(c.doc_type ?? ""),
              snippet: String(c.snippet ?? ""),
              score,
            };
          })
          .filter((h) => h.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit);
        return rpcResult(req.id, {
          content: [{ type: "text", text: JSON.stringify({ source: "search-index", hits }, null, 2) }],
        });
      }

      const cat = await readAssetText(assets, url.origin, "catalog.jsonld", maxAssetBytes);
      const parsedCat = cat
        ? (JSON.parse(cat.text) as {
            dataset?: Record<string, unknown>[];
            hasPart?: Record<string, unknown>[];
          })
        : { dataset: [], hasPart: [] };
      const all = [...(parsedCat.dataset ?? []), ...(parsedCat.hasPart ?? [])];
      const hits = all
        .filter((item) => {
          const itemType = String(item["@type"] ?? "").toLowerCase();
          const kws = Array.isArray(item.keywords)
            ? item.keywords.map((k) => String(k).toLowerCase())
            : [];
          if (docTypeFilter && itemType !== docTypeFilter) return false;
          if (tagFilter && !kws.includes(tagFilter)) return false;
          return true;
        })
        .map((item) => {
          const title = String(item.name ?? "");
          const desc = String(item.description ?? "");
          const tags = Array.isArray(item.keywords) ? item.keywords.join(" ") : "";
          const score = scoreSearchTerms(terms, {
            title,
            headingPath: "",
            tags,
            body: desc,
          });
          return {
            url: String(item.url ?? item["@id"] ?? ""),
            title,
            heading_path: "",
            doc_type: String(item["@type"] ?? ""),
            snippet: desc.slice(0, 220),
            score,
          };
        })
        .filter((h) => h.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      return rpcResult(req.id, {
        content: [{ type: "text", text: JSON.stringify({ source: "catalog", hits }, null, 2) }],
      });
    }

    return rpcError(req.id, -32602, `Unknown tool: ${name}`);
  }

  return rpcError(req.id, -32601, `Method not found: ${req.method}`);
}

/**
 * Process an incoming Cloudflare Pages Functions request with optional
 * Content Negotiation, Remote MCP (`/ _mcp`), and discovery `Link` headers.
 */
export async function handlePagesRequest(
  context: PagesAdapterContext,
  options: PagesAdapterOptions = {},
): Promise<Response> {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const mcpEnabled = options.mcp !== false;
  const mcpPath = normalizeMcpPath(options.mcpPath);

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
  }

  const response = await next();
  if (response.status !== 200) {
    return response;
  }

  const links: string[] = [];
  if (options.discoveryLinks !== false) {
    if (requestedPath.endsWith(".html") && mcpEnabled) {
      links.push(`<${url.origin}${mcpPath}>; rel="service-desc"; type="application/json"; title="MCP"`);
    }
    if (requestedPath === "feed.xml") {
      const hub = validHttpsHub(options.websubHub);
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
