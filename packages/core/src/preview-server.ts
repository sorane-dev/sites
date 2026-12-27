import { createServer, type Server } from "node:http";
import { readFileSync, realpathSync, statSync, existsSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { contentTypeForPath } from "./mime-types.ts";
import { isPathInside } from "./safe-path.ts";

const LOCAL_HOST_RE = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

function isAllowedPreviewHost(hostHeader: string | undefined, bindHost: string): boolean {
  if (!hostHeader) return true;
  if (LOCAL_HOST_RE.test(hostHeader)) return true;
  const normalizedBind = bindHost.includes(":") ? `[${bindHost}]` : bindHost;
  const stripped = hostHeader.replace(/:\d{1,5}$/, "").toLowerCase();
  return stripped === normalizedBind.toLowerCase();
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
): Server {
  const root = resolve(rootDir);
  const rootReal = existsSync(root) ? realpathSync(root) : root;
  const securityHeaders = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  };
  const server = createServer((req, res) => {
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD", ...securityHeaders });
      res.end("Method Not Allowed");
      return;
    }
    if (!isAllowedPreviewHost(req.headers.host, host)) {
      res.writeHead(403, securityHeaders);
      res.end("Forbidden");
      return;
    }
    const filePath = resolvePreviewFilePath(root, req.url ?? "/");
    if (!filePath) {
      res.writeHead(403, securityHeaders);
      res.end("Forbidden");
      return;
    }
    let target = filePath;
    try {
      if (!isPathInside(rootReal, target, { realpath: true })) {
        res.writeHead(403, securityHeaders);
        res.end("Forbidden");
        return;
      }
      if (!existsSync(target) || statSync(target).isDirectory()) {
        const index = join(target, "index.html");
        if (!isPathInside(rootReal, index, { realpath: true })) {
          res.writeHead(403, securityHeaders);
          res.end("Forbidden");
          return;
        }
        if (existsSync(index)) target = index;
        else {
          res.writeHead(404, securityHeaders);
          res.end("Not Found");
          return;
        }
      }
      if (!isPathInside(rootReal, target, { realpath: true }) || !statSync(target).isFile()) {
        res.writeHead(403, securityHeaders);
        res.end("Forbidden");
        return;
      }
      const type = contentTypeForPath(target);
      res.writeHead(200, { "Content-Type": type, ...securityHeaders });
      res.end(method === "HEAD" ? undefined : readFileSync(target));
    } catch {
      res.writeHead(404, securityHeaders);
      res.end("Not Found");
    }
  });
  server.listen(port, host, () => {
    onListen?.(`http://${host}:${port}/`);
  });
  return server;
}