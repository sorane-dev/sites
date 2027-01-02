import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { readFileSync, realpathSync, statSync, existsSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { contentTypeForPath } from "./mime-types.ts";
import { isPathInside } from "../security/safe-path.ts";

const LOCAL_HOST_RE = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const PREVIEW_COOKIE_NAME = "__sorane_preview";

export type PreviewServer = Server & { readonly previewToken: string };

export interface PreviewServerOptions {
  readonly token?: string;
  readonly requireToken?: boolean;
}

function constantTimeTokenMatch(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

function readCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return trimmed.slice(name.length + 1);
    }
  }
  return undefined;
}

function extractRequestTokens(req: IncomingMessage): {
  queryToken?: string;
  headerToken?: string;
  cookieToken?: string;
} {
  let queryToken: string | undefined;
  try {
    const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
    queryToken = parsed.searchParams.get("token") ?? undefined;
  } catch {
    queryToken = undefined;
  }
  const rawHeader = req.headers["x-sorane-preview-token"];
  const headerToken = typeof rawHeader === "string" ? rawHeader : undefined;
  const cookieToken = readCookieValue(req.headers.cookie, PREVIEW_COOKIE_NAME);
  return { queryToken, headerToken, cookieToken };
}

function isAllowedPreviewHost(hostHeader: string | undefined, bindHost: string): boolean {
  if (!hostHeader) return false;
  if (LOCAL_HOST_RE.test(hostHeader)) return true;
  const normalizedBind = bindHost.includes(":") ? `[${bindHost}]` : bindHost;
  const stripped = hostHeader.replace(/:\d{1,5}$/, "").toLowerCase();
  return stripped === normalizedBind.toLowerCase();
}

const PREVIEW_BLOCKED_FILES = new Set(["_headers", "_redirects", "_routes.json", "_worker.js"]);

function isBlockedPreviewPath(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return false;
  const firstLower = segments[0]!.toLowerCase();
  if (PREVIEW_BLOCKED_FILES.has(firstLower) || firstLower === "functions") return true;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    if (seg.startsWith(".") && !(i === 0 && seg === ".well-known")) return true;
  }
  return false;
}

export function resolvePreviewFilePath(rootDir: string, urlPath: string): string | null {
  const root = resolve(rootDir);
  let pathname: string;
  try {
    pathname = decodeURIComponent(urlPath.split("?")[0] ?? "/");
  } catch {
    return null;
  }
  if (pathname.includes("\0") || pathname.includes("\\")) return null;
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  if (isBlockedPreviewPath(pathname)) return null;
  if (pathname.endsWith("/")) pathname += "index.html";
  const candidate = resolve(root, `.${pathname}`);
  if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) return null;
  return candidate;
}

export function startPreviewServer(
  rootDir: string,
  port: number,
  onListen?: (url: string) => void,
  host = "127.0.0.1",
  options: PreviewServerOptions = {},
): PreviewServer {
  const root = resolve(rootDir);
  const rootReal = existsSync(root) ? realpathSync(root) : root;
  const previewToken = options.token ?? randomBytes(32).toString("hex");
  const requireToken = options.requireToken ?? true;
  const securityHeaders = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  };
  const plainErrorHeaders = { "Content-Type": "text/plain; charset=utf-8", ...securityHeaders };
  const server = createServer((req, res) => {
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD", ...plainErrorHeaders });
      res.end("Method Not Allowed");
      return;
    }
    if (!isAllowedPreviewHost(req.headers.host, host)) {
      res.writeHead(403, plainErrorHeaders);
      res.end("Forbidden");
      return;
    }
    const originHeader = req.headers.origin;
    if (typeof originHeader === "string" && originHeader !== `http://${req.headers.host}`) {
      res.writeHead(403, plainErrorHeaders);
      res.end("Forbidden");
      return;
    }

    const { queryToken, headerToken, cookieToken } = extractRequestTokens(req);
    const hasValidQueryToken = constantTimeTokenMatch(queryToken, previewToken);
    const hasValidHeaderToken = constantTimeTokenMatch(headerToken, previewToken);
    const hasValidCookieToken = constantTimeTokenMatch(cookieToken, previewToken);

    const secFetchSite = req.headers["sec-fetch-site"];
    const secFetchMode = req.headers["sec-fetch-mode"];
    if (secFetchSite === "cross-site" && !(secFetchMode === "navigate" && hasValidQueryToken)) {
      res.writeHead(403, plainErrorHeaders);
      res.end("Forbidden");
      return;
    }

    if (requireToken && !hasValidQueryToken && !hasValidHeaderToken && !hasValidCookieToken) {
      res.writeHead(403, plainErrorHeaders);
      res.end("Forbidden");
      return;
    }

    const filePath = resolvePreviewFilePath(rootReal, req.url ?? "/");
    if (!filePath) {
      res.writeHead(403, plainErrorHeaders);
      res.end("Forbidden");
      return;
    }
    let target = filePath;
    try {
      if (!isPathInside(rootReal, target, { realpath: true })) {
        res.writeHead(403, plainErrorHeaders);
        res.end("Forbidden");
        return;
      }
      if (!existsSync(target) || statSync(target).isDirectory()) {
        const index = join(target, "index.html");
        if (!isPathInside(rootReal, index, { realpath: true })) {
          res.writeHead(403, plainErrorHeaders);
          res.end("Forbidden");
          return;
        }
        if (existsSync(index)) target = index;
        else {
          res.writeHead(404, plainErrorHeaders);
          res.end("Not Found");
          return;
        }
      }
      if (!isPathInside(rootReal, target, { realpath: true }) || !statSync(target).isFile()) {
        res.writeHead(403, plainErrorHeaders);
        res.end("Forbidden");
        return;
      }
      const type = contentTypeForPath(target);
      const responseHeaders: Record<string, string> = {
        "Content-Type": type,
        ...securityHeaders,
      };
      if (hasValidQueryToken) {
        responseHeaders["Set-Cookie"] =
          `${PREVIEW_COOKIE_NAME}=${previewToken}; HttpOnly; SameSite=Strict; Path=/`;
      }
      res.writeHead(200, responseHeaders);
      res.end(method === "HEAD" ? undefined : readFileSync(target));
    } catch {
      res.writeHead(404, plainErrorHeaders);
      res.end("Not Found");
    }
  }) as PreviewServer;
  Object.defineProperty(server, "previewToken", {
    value: previewToken,
    enumerable: true,
    writable: false,
  });
  server.listen(port, host, () => {
    const addr = server.address();
    const actualPort = typeof addr === "object" && addr ? addr.port : port;
    onListen?.(`http://${host}:${actualPort}/?token=${previewToken}`);
  });
  return server;
}
