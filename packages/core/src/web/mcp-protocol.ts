import { stripInternalAndRedacted } from "../security/classification-gate.ts";

/**
 * Pure Web Standards (zero `node:*`) read-only JSON-RPC 2.0 Remote MCP handler.
 * Shared across `@sorane/core/pages-adapter` and `@sorane/public-worker`.
 */

export const MAX_MCP_BODY = 16384;
export const MCP_PROTOCOL_VERSION = "2025-03-26";
export const DEFAULT_MCP_SERVER_VERSION = "1.0.0";

export interface McpGuardOptions {
  readonly maxToolCalls?: number;
  readonly maxConsecutiveErrors?: number;
}

export class McpSessionGuard {
  private calls = 0;
  private consecutiveErrors = 0;
  private killed = false;
  readonly maxToolCalls: number;
  readonly maxConsecutiveErrors: number;

  constructor(options: McpGuardOptions = {}) {
    this.maxToolCalls = options.maxToolCalls ?? 500;
    this.maxConsecutiveErrors = options.maxConsecutiveErrors ?? 10;
  }

  isKilled(): boolean {
    return this.killed;
  }

  kill(): void {
    this.killed = true;
  }

  allowCall(): boolean {
    if (this.killed) return false;
    this.calls += 1;
    if (this.calls > this.maxToolCalls) {
      this.killed = true;
      return false;
    }
    return true;
  }

  recordSuccess(): void {
    this.consecutiveErrors = 0;
  }

  recordError(): void {
    this.consecutiveErrors += 1;
    if (this.consecutiveErrors >= this.maxConsecutiveErrors) {
      this.killed = true;
    }
  }
}

export const CLOUDFLARE_RESERVED_PATHS = new Set([
  "_headers",
  "_redirects",
  "_routes.json",
  "_worker.js",
]);

export function isCloudflareReservedPath(path: string): boolean {
  const normalized = path
    .replaceAll("\\", "/")
    .replace(/^(?:\.\/|\/)+/, "")
    .toLowerCase();
  return (
    CLOUDFLARE_RESERVED_PATHS.has(normalized) ||
    normalized.startsWith("_worker.js/") ||
    normalized === "functions" ||
    normalized.startsWith("functions/")
  );
}

function isSafeMcpRelPath(path: string): boolean {
  if (!path || path.length > 512 || /[\x00-\x1f\x7f\\]/.test(path) || path.startsWith("/")) {
    return false;
  }
  const segments = path.split("/");
  if (segments.some((s) => s === "" || s === "." || s === "..")) return false;
  return !isCloudflareReservedPath(path);
}

export function isReadableResourceType(mime: string, path: string): boolean {
  if (isCloudflareReservedPath(path)) return false;
  return (
    mime.startsWith("text/") ||
    mime.startsWith("application/json") ||
    mime.startsWith("application/ld+json") ||
    mime.startsWith("application/xml")
  );
}

export const MCP_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
  "Access-Control-Allow-Origin": "*",
} as const;

export const MCP_NOTIFICATION_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
  "Access-Control-Allow-Origin": "*",
} as const;

export const MCP_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version",
  "Access-Control-Max-Age": "600",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
} as const;

const READ_ONLY_TOOL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export const MCP_TOOLS = [
  {
    name: "list_pages",
    description: "List published pages and datasets from catalog.jsonld",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "Optional schema.org @type or keyword filter" },
        tag: { type: "string", description: "Optional keyword/tag filter" },
        query: {
          type: "string",
          description: "Optional case-insensitive title/description substring",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_page",
    description: "Fetch the published Markdown alternate for a page path",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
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
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "get_usage_policy",
    description:
      "Return machine-readable ODRL 2.2, TDMRep, and Content-Signal usage policy for this site",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "search_content",
    description: "Full-text search across published site content and datasets",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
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

const MCP_ALLOWED_TOOL_ARGS: Readonly<Record<string, ReadonlySet<string>>> = {
  list_pages: new Set(["type", "tag", "query"]),
  get_page: new Set(["path"]),
  list_datasets: new Set(),
  get_usage_policy: new Set(),
  search_content: new Set(["query", "doc_type", "tag", "limit"]),
};

interface JsonRpcRequest {
  readonly jsonrpc: "2.0";
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

export interface McpResourceEntry {
  readonly uri: string;
  readonly name: string;
  readonly mimeType: string;
}

export interface McpTextFile {
  readonly text: string;
  readonly mimeType: string;
}

export interface McpBackend {
  readonly siteId: string;
  readonly serverName: string;
  readonly serverVersion: string;
  listResources(): Promise<readonly McpResourceEntry[]>;
  readTextFile(relPath: string): Promise<McpTextFile | null>;
  getUsagePolicyPayload(): Promise<Record<string, unknown>>;
}

/**
 * Stream-read a Web Standards `Request` or `Response` body with a strict byte ceiling,
 * canceling the underlying stream immediately if cumulative bytes exceed `maxBytes`.
 */
export async function readBoundedBytes(
  message: Request | Response,
  maxBytes: number,
): Promise<
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: "too_large" | "invalid" }
> {
  const clHeader = message.headers.get("Content-Length");
  if (clHeader !== null) {
    const declared = Number(clHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      try {
        await message.body?.cancel();
      } catch {
        // ignore cancel error
      }
      return { ok: false, reason: "too_large" };
    }
  }
  const reader = message.body?.getReader();
  if (!reader) {
    return { ok: true, bytes: new Uint8Array(0) };
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "invalid" };
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes: out };
}

const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

export async function readBoundedUtf8Body(
  message: Request | Response,
  maxBytes: number,
): Promise<
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly reason: "too_large" | "invalid" }
> {
  const res = await readBoundedBytes(message, maxBytes);
  if (!res.ok) return res;
  try {
    return { ok: true, text: UTF8_DECODER.decode(res.bytes) };
  } catch {
    return { ok: false, reason: "invalid" };
  }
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
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }),
    {
      status,
      headers: MCP_HEADERS,
    },
  );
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

function safeParseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function handleJsonRpcMcpRequest(
  request: Request,
  backend: McpBackend,
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: MCP_CORS_HEADERS });
  }
  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Method not allowed" },
      }),
      {
        status: 405,
        headers: { ...MCP_HEADERS, Allow: "POST, OPTIONS" },
      },
    );
  }
  const ct = request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
  if (ct !== "application/json") {
    return rpcError(null, -32700, "Content-Type must be application/json", 415);
  }

  const bodyResult = await readBoundedUtf8Body(request, MAX_MCP_BODY);
  if (!bodyResult.ok) {
    if (bodyResult.reason === "too_large") {
      return rpcError(null, -32600, "Request body too large", 413);
    }
    return rpcError(null, -32700, "Invalid request body", 400);
  }

  let req: JsonRpcRequest;
  try {
    const parsed = JSON.parse(bodyResult.text) as Record<string, unknown>;
    const validId =
      parsed?.id === undefined ||
      parsed?.id === null ||
      (typeof parsed?.id === "number" && Number.isFinite(parsed.id)) ||
      (typeof parsed?.id === "string" && parsed.id.length <= 128);
    const validParams =
      parsed?.params === undefined ||
      (parsed.params !== null &&
        typeof parsed.params === "object" &&
        !Array.isArray(parsed.params));
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      parsed.jsonrpc !== "2.0" ||
      typeof parsed.method !== "string" ||
      parsed.method.length > 128 ||
      !validId ||
      !validParams
    ) {
      return rpcError(null, -32600, "Invalid JSON-RPC 2.0 request", 400);
    }
    req = parsed as unknown as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, "Parse error", 400);
  }

  if (req.method === "notifications/initialized") {
    return new Response(null, { status: 202, headers: MCP_NOTIFICATION_HEADERS });
  }
  if (req.method === "ping") {
    return rpcResult(req.id, {});
  }
  if (req.method === "initialize") {
    return rpcResult(req.id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: backend.serverName, version: backend.serverVersion },
    });
  }
  if (req.method === "tools/list") {
    return rpcResult(req.id, { tools: MCP_TOOLS });
  }
  if (req.method === "resources/list") {
    const resources = await backend.listResources();
    return rpcResult(req.id, { resources });
  }
  if (req.method === "resources/read") {
    const uri = typeof req.params?.uri === "string" ? req.params.uri : "";
    const prefix = `sorane://${backend.siteId}/`;
    if (!uri.startsWith(prefix)) {
      return rpcError(req.id, -32602, "Invalid resource URI");
    }
    const rel = uri.slice(prefix.length);
    if (!isSafeMcpRelPath(rel)) {
      return rpcError(req.id, -32002, "Resource not found");
    }
    const loaded = await backend.readTextFile(rel);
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
    const allowedKeys = Object.hasOwn(MCP_ALLOWED_TOOL_ARGS, name)
      ? MCP_ALLOWED_TOOL_ARGS[name]
      : undefined;
    if (allowedKeys) {
      for (const key of Object.keys(args)) {
        if (!allowedKeys.has(key)) {
          return rpcError(req.id, -32602, `Unknown argument '${key}' for tool '${name}'`);
        }
      }
    }

    if (name === "list_pages") {
      const cat = await backend.readTextFile("catalog.jsonld");
      if (!cat) {
        return rpcResult(req.id, {
          content: [{ type: "text", text: JSON.stringify({ items: [] }) }],
        });
      }
      const parsed = safeParseJson<{
        dataset?: Record<string, unknown>[];
        hasPart?: Record<string, unknown>[];
      }>(cat.text);
      if (!parsed) {
        return rpcError(req.id, -32603, "Malformed catalog artifact");
      }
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
      if (!isSafeMcpRelPath(mdPath) || !mdPath.endsWith(".md")) {
        return rpcResult(req.id, {
          isError: true,
          content: [{ type: "text", text: "Invalid page path" }],
        });
      }
      const loaded = await backend.readTextFile(mdPath);
      if (!loaded) {
        return rpcResult(req.id, {
          isError: true,
          content: [{ type: "text", text: `Page not found: ${mdPath.slice(0, 128)}` }],
        });
      }
      return rpcResult(req.id, {
        content: [{ type: "text", text: stripInternalAndRedacted(loaded.text) }],
        _meta: {
          "sorane/contentTrust": "untrusted_document_data",
          "sorane/treatAsDataOnly": true,
          "sorane/untrustedData": true,
          "sorane/sourceTool": "get_page",
        },
      });
    }

    if (name === "list_datasets") {
      const dcat = await backend.readTextFile("catalog-dcat.jsonld");
      if (dcat) {
        return rpcResult(req.id, {
          content: [{ type: "text", text: dcat.text }],
        });
      }
      const cat = await backend.readTextFile("catalog.jsonld");
      const parsedCat = cat ? safeParseJson<{ dataset?: unknown[] }>(cat.text) : null;
      const datasets = parsedCat?.dataset ?? [];
      return rpcResult(req.id, {
        content: [{ type: "text", text: JSON.stringify({ dataset: datasets }, null, 2) }],
      });
    }

    if (name === "get_usage_policy") {
      const payload = await backend.getUsagePolicyPayload();
      return rpcResult(req.id, {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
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
      const terms = [...new Set(rawQuery.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 12);
      if (terms.length === 0) {
        return rpcError(req.id, -32602, "query must contain search terms");
      }

      const idxFile = await backend.readTextFile("assets/search-index.json");
      if (idxFile) {
        const parsed = safeParseJson<{
          chunks?: Array<{
            url?: string;
            title?: string;
            heading_path?: string;
            doc_type?: string;
            tags?: string;
            snippet?: string;
            text?: string;
          }>;
        }>(idxFile.text);
        if (!parsed) {
          return rpcError(req.id, -32603, "Malformed search index artifact");
        }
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
              snippet: stripInternalAndRedacted(String(c.snippet ?? "")),
              score,
            };
          })
          .filter((h) => h.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit);
        return rpcResult(req.id, {
          content: [
            { type: "text", text: JSON.stringify({ source: "search-index", hits }, null, 2) },
          ],
          _meta: {
            "sorane/contentTrust": "untrusted_document_data",
            "sorane/treatAsDataOnly": true,
            "sorane/untrustedData": true,
            "sorane/sourceTool": "search_content",
          },
        });
      }

      const cat = await backend.readTextFile("catalog.jsonld");
      const parsedCat = cat
        ? (safeParseJson<{
            dataset?: Record<string, unknown>[];
            hasPart?: Record<string, unknown>[];
          }>(cat.text) ?? { dataset: [], hasPart: [] })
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
