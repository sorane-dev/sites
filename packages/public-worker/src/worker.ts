import { createHash } from "node:crypto";
import { POLICY, type Manifest, type ManifestUsagePolicy } from "@sorane/ssg-worker/manifest";
import { safePath, sha256 } from "@sorane/ssg-worker/artifacts";
import { receiveContact } from "./contact.ts";
import { handleMcpRequest } from "./mcp.ts";
import { buildDiscoveryLinks, negotiateFilePath } from "./negotiate.ts";
import { handleZeroTrustProxyRequest, type RevocationProxyEnv } from "./revocation-proxy.ts";
import { validHttpsLinkUrl } from "@sorane/core/workers";
import { isCloudflareReservedPath } from "@sorane/core/workers";

const SHA256 = /^[0-9a-f]{64}$/,
  SITE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const UNSAFE_HDR = /[\r\n\x00-\x1f\x7f]/;
function isBoundedHeaderValue(v: unknown): v is string {
  return typeof v === "string" && v.length > 0 && v.length <= 512 && !UNSAFE_HDR.test(v);
}
function validUsagePolicy(p: ManifestUsagePolicy | undefined): boolean {
  if (p === undefined) return true;
  if (typeof p !== "object" || p === null || Array.isArray(p) || p.schema !== 1) return false;
  if (p.tdmReservation !== undefined && p.tdmReservation !== 0 && p.tdmReservation !== 1)
    return false;
  if (p.tdmPolicy !== undefined && !isBoundedHeaderValue(p.tdmPolicy)) return false;
  if (p.contentSignal !== undefined && !isBoundedHeaderValue(p.contentSignal)) return false;
  if (
    p.odrlPath !== undefined &&
    (!isBoundedHeaderValue(p.odrlPath) || !safePath(p.odrlPath) || /[\s<>";,]/.test(p.odrlPath))
  )
    return false;
  if (p.pathPolicies !== undefined) {
    if (!Array.isArray(p.pathPolicies) || p.pathPolicies.length > 64) return false;
    for (const rule of p.pathPolicies) {
      if (typeof rule !== "object" || rule === null || Array.isArray(rule)) return false;
      if (
        !isBoundedHeaderValue(rule.location) ||
        rule.location.length > 256 ||
        !rule.location.startsWith("/") ||
        rule.location.includes("..")
      )
        return false;
      if (
        rule.tdmReservation !== undefined &&
        rule.tdmReservation !== 0 &&
        rule.tdmReservation !== 1
      )
        return false;
      if (rule.tdmPolicy !== undefined && !isBoundedHeaderValue(rule.tdmPolicy)) return false;
      if (rule.contentSignal !== undefined && !isBoundedHeaderValue(rule.contentSignal))
        return false;
    }
  }
  return true;
}
function matchPolicyLocation(pattern: string, normPath: string): boolean {
  if (pattern === "/*") return true;
  if (pattern.endsWith("*")) return normPath.startsWith(pattern.slice(0, -1));
  return normPath === pattern;
}
function resolveManifestPolicyForPath(up: ManifestUsagePolicy, requestedPath: string) {
  const normPath = `/${requestedPath.replace(/^\/+/, "")}`;
  const matched = up.pathPolicies?.find((rule) => matchPolicyLocation(rule.location, normPath));
  if (!matched) {
    return {
      tdmReservation: up.tdmReservation,
      tdmPolicy: up.tdmPolicy,
      contentSignal: up.contentSignal,
    };
  }
  const tdmReservation = matched.tdmReservation ?? up.tdmReservation;
  const tdmPolicy = tdmReservation === 0 ? undefined : (matched.tdmPolicy ?? up.tdmPolicy);
  const contentSignal = matched.contentSignal ?? up.contentSignal;
  return { tdmReservation, tdmPolicy, contentSignal };
}
function validMcpConfig(m: Manifest["mcp"]): boolean {
  if (m === undefined) return true;
  return (
    typeof m === "object" && m !== null && !Array.isArray(m) && m.schema === 1 && m.enabled === true
  );
}
function validWebsubHub(hub: string | undefined): boolean {
  if (hub === undefined) return true;
  return isBoundedHeaderValue(hub) && validHttpsLinkUrl(hub) !== undefined;
}
function notModified(value: string | null, digest: string): boolean {
  let rest = value?.trim() ?? "",
    matched = false;
  if (rest === "*") return true;
  // RFC 9110 §13.1.2 uses weak comparison for GET/HEAD. Cloudflare can
  // weaken the strong ETag when compressing the response on the wire.
  while (rest) {
    const tag = /^(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"/.exec(rest)?.[0];
    if (!tag) return false;
    matched ||= tag.replace(/^W\//, "") === `"${digest}"`;
    rest = rest.slice(tag.length).trimStart();
    if (!rest) return matched;
    if (!rest.startsWith(",")) return false;
    rest = rest.slice(1).trimStart();
  }
  return false;
}
function headers(preview = false, contact = false): Headers {
  const scriptSrc = preview ? "'none'" : "'self'";
  const imgSrc = preview ? "'self' data:" : "'self' data: https:";
  return new Headers({
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "Cache-Control": preview ? "no-store" : "public, max-age=0, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": preview ? "no-referrer" : "same-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": `default-src 'self'; script-src ${scriptSrc}; style-src 'self'; img-src ${imgSrc}; font-src 'self'; connect-src ${preview ? "'none'" : "'self'"}; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action ${!preview && contact ? "'self'" : "'none'"}`,
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    ...(preview ? { "X-Robots-Tag": "noindex, nofollow" } : {}),
  });
}
function error(status: number): Response {
  return new Response(
    status === 404 ? "Not found" : status === 400 ? "Bad request" : "Service unavailable",
    { status, headers: headers(true) },
  );
}
function methodNotAllowed(allow: string): Response {
  const h = headers(true);
  h.set("Allow", allow);
  return new Response("Method not allowed", { status: 405, headers: h });
}
export default {
  async fetch(request, env): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (url.origin !== env.PUBLIC_ORIGIN) return error(400);
      const proxyResponse = await handleZeroTrustProxyRequest(
        request,
        env as SoranePublicEnv & RevocationProxyEnv,
      );
      if (proxyResponse) return proxyResponse;
      const parts = url.pathname.slice(1).split("/");
      const preview = parts[0] === "preview";
      const contactRequest = !preview && parts.length === 2 && parts[1] === "_contact";
      const mcpRequest = !preview && parts.length === 2 && parts[1] === "_mcp";
      const allowedMethod =
        ["GET", "HEAD"].includes(request.method) ||
        (contactRequest && request.method === "POST") ||
        (mcpRequest && (request.method === "POST" || request.method === "OPTIONS"));
      if (!allowedMethod) {
        return methodNotAllowed(
          mcpRequest ? "POST, OPTIONS" : contactRequest ? "POST" : "GET, HEAD",
        );
      }
      let digest: string | null, siteId: string, path: string;
      if (preview) {
        const [, proposal, token, ...rest] = parts;
        if (!UUID.test(proposal ?? "") || !/^[0-9a-f-]{72}$/.test(token ?? "")) return error(404);
        const timestamp = Math.floor(Date.now() / 1000);
        const ticket = await env.DB.withSession("first-primary")
          .prepare(`SELECT t.candidate_digest,p.site_id FROM preview_ticket t
          JOIN proposal p ON p.id=t.proposal_id JOIN site_member m ON m.site_id=p.site_id AND m.sub=t.actor_sub
          JOIN rp_session rs ON rs.token_hash=t.session_hash AND rs.sub=t.actor_sub
          WHERE t.token_hash=? AND t.proposal_id=? AND t.expires_at>? AND rs.lease_until>? AND rs.idle_expires_at>? AND rs.parent_expires_at>?`)
          .bind(
            createHash("sha256").update(token).digest("base64url"),
            proposal,
            timestamp,
            timestamp,
            timestamp,
            timestamp,
          )
          .first<{ candidate_digest: string; site_id: string }>();
        if (!ticket) return error(404);
        digest = ticket.candidate_digest;
        siteId = ticket.site_id;
        path = rest.join("/");
      } else {
        siteId = parts.shift() ?? "";
        path = parts.join("/");
        if (!SITE.test(siteId)) return error(404);
        digest = await env.DB.withSession("first-primary")
          .prepare("SELECT candidate_digest FROM site_publication WHERE site_id=?")
          .bind(siteId)
          .first<string>("candidate_digest");
      }
      if (!digest || !SHA256.test(digest)) return error(404);
      try {
        path = decodeURIComponent(path);
      } catch {
        return error(400);
      }
      if (!path || path.endsWith("/")) path += "index.html";
      if (!safePath(path) || isCloudflareReservedPath(path)) return error(404);
      const object = await env.BUILDS.get(`manifests/${digest}`);
      if (!object || object.size > 262144) return error(503);
      const text = await object.text();
      if (sha256(text) !== digest) return error(503);
      const manifest = JSON.parse(text) as Manifest;
      if (
        manifest.schema !== 1 ||
        manifest.policy !== POLICY ||
        !SHA256.test(manifest.engine) ||
        (manifest.draft !== undefined &&
          (manifest.draft?.schema !== 1 || !SHA256.test(manifest.draft.digest))) ||
        !validUsagePolicy(manifest.usagePolicy) ||
        !validMcpConfig(manifest.mcp) ||
        !validWebsubHub(manifest.websubHub) ||
        manifest.baseUrl !== `${env.PUBLIC_ORIGIN}/${siteId}/` ||
        !Array.isArray(manifest.files) ||
        manifest.files.length > 256
      )
        return error(503);
      const filesByPath = new Map(manifest.files.map((f) => [f.path, f]));
      const contactEnabled =
        manifest.contact?.schema === 1 &&
        typeof manifest.contact.page === "string" &&
        safePath(manifest.contact.page) &&
        filesByPath.get(manifest.contact.page)?.type === "text/html; charset=utf-8";
      if (contactRequest) {
        if (request.method !== "POST") return methodNotAllowed("POST");
        if (!contactEnabled) return error(404);
        return await receiveContact(request, env, siteId, digest);
      }
      if (mcpRequest) {
        if (request.method !== "POST" && request.method !== "OPTIONS")
          return methodNotAllowed("POST, OPTIONS");
        if (manifest.mcp?.enabled !== true) return error(404);
        return await handleMcpRequest(request, env, siteId, manifest);
      }
      const negotiated = !preview
        ? negotiateFilePath(request.headers.get("Accept"), path, filesByPath)
        : { path, varyAccept: false };
      const file = filesByPath.get(negotiated.path);
      if (!file) return error(404);
      if (
        !SHA256.test(file.digest) ||
        !Number.isSafeInteger(file.bytes) ||
        file.bytes < 0 ||
        file.bytes > 1048576 ||
        typeof file.type !== "string" ||
        UNSAFE_HDR.test(file.type)
      )
        return error(503);
      const blob = await env.BUILDS.get(`blobs/${file.digest}`);
      if (!blob || blob.size !== file.bytes) return error(503);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (sha256(bytes) !== file.digest) return error(503);
      const responseHeaders = headers(preview, contactEnabled);
      responseHeaders.set("Content-Type", file.type);
      responseHeaders.set("ETag", `"${file.digest}"`);
      responseHeaders.set("X-Sorane-Candidate", digest);
      if (negotiated.varyAccept) responseHeaders.set("Vary", "Accept");
      if (!preview) {
        if (manifest.usagePolicy) {
          const effectivePolicy = resolveManifestPolicyForPath(
            manifest.usagePolicy,
            negotiated.path,
          );
          if (effectivePolicy.tdmReservation === 0 || effectivePolicy.tdmReservation === 1) {
            responseHeaders.set("TDM-Reservation", String(effectivePolicy.tdmReservation));
          }
          if (effectivePolicy.tdmPolicy)
            responseHeaders.set("TDM-Policy", effectivePolicy.tdmPolicy);
          if (effectivePolicy.contentSignal)
            responseHeaders.set("Content-Signal", effectivePolicy.contentSignal);
        }
        applyPortalCrossOriginHeaders(responseHeaders, negotiated.path, filesByPath);
        const discoveryLinks = buildDiscoveryLinks(path, manifest, filesByPath);
        if (discoveryLinks.length > 0) {
          responseHeaders.set("Link", discoveryLinks.join(", "));
        }
      }
      if (responseHeaders.get("Content-Type") === "application/octet-stream")
        responseHeaders.set("Content-Disposition", "attachment");
      if (notModified(request.headers.get("If-None-Match"), file.digest))
        return new Response(null, { status: 304, headers: responseHeaders });
      return new Response(request.method === "HEAD" ? null : bytes, { headers: responseHeaders });
    } catch {
      return error(503);
    }
  },
} satisfies ExportedHandler<SoranePublicEnv>;

const PORTAL_POINTER_PATH = ".well-known/sorane-portal.json";
const FAQ_DATA_PATH = "data/faq.json";
const OKFC_PATH = "okf/site.okfc";

function applyPortalCrossOriginHeaders(
  responseHeaders: Headers,
  filePath: string,
  filesByPath: ReadonlyMap<string, Manifest["files"][number]>,
): void {
  if (!filesByPath.has(PORTAL_POINTER_PATH)) return;
  if (filePath === PORTAL_POINTER_PATH || filePath === FAQ_DATA_PATH) {
    responseHeaders.set("Content-Type", "application/json; charset=utf-8");
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
    responseHeaders.set("Cache-Control", "public, max-age=300");
  } else if (filePath === OKFC_PATH) {
    responseHeaders.set("Content-Type", "application/vnd.sqlite3");
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
    responseHeaders.set("Cache-Control", "public, max-age=300");
  }
}
