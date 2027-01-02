// SPDX-License-Identifier: MIT OR Apache-2.0
// Same-origin CRL/OCSP/AIA revocation and hash-only RFC 3161 TSA proxy for
// `@sorane/xml` Strict-CSP public document viewer (`--revocation-proxy /api/revocation`,
// `--tsa-proxy /api/tsa`).
//
// Security invariants:
// - Zero SSRF: clients NEVER supply upstream URLs. Every upstream endpoint is resolved
//   strictly from operator-pinned allowlists with `redirect: "error"`, strict byte caps,
//   and explicit request timeouts.
// - Zero document upload: only certificate SHA-256 hashes, OCSP/TSA DER queries, and
//   allowlisted responder IDs are accepted.
// - Zero trust in proxy: all returned DER blobs are cryptographically verified inside
//   the browser's Rust/Wasm engine against pinned trust anchors.

import { isBlockedHostname, isBlockedIpAddress } from "@sorane/core/workers";
import { readBoundedBytes, readBoundedUtf8Body } from "@sorane/core/workers";

const MAX_JSON_BODY_BYTES = 64 * 1024;
const MAX_CERT_HASHES = 32;
const MAX_OCSP_REQUESTS = 16;
const MAX_AIA_ISSUERS = 16;
const MAX_CRL_URLS = 16;
const MAX_TOTAL_UPSTREAM_FETCHES = 16;
const MAX_CRL_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_OCSP_REQ_BYTES = 8 * 1024;
const MAX_OCSP_RESP_BYTES = 64 * 1024;
const MAX_AIA_CERT_BYTES = 64 * 1024;
const MAX_TSA_REQ_BYTES = 8 * 1024;
const MAX_TSA_RESP_BYTES = 256 * 1024;
const UPSTREAM_TIMEOUT_MS = 10_000;
const AGGREGATE_TIMEOUT_MS = 20_000;
const CACHE_TTL_SECONDS = 300;
const HEX_64_RE = /^[0-9a-f]{64}$/;
const ALLOWLIST_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export interface RevocationProxyEnv {
  readonly REVOCATION_CRL_URLS?: string;
  readonly REVOCATION_CRL_MAP_JSON?: string;
  readonly OCSP_RESPONDERS_JSON?: string;
  readonly AIA_ISSUERS_JSON?: string;
  readonly TSA_RESPONDERS_JSON?: string;
}

export type AllowlistMap<T = string> = Readonly<Record<string, T>> | ReadonlyMap<string, T>;

export interface RevocationProxyOptions {
  readonly crlUrls?: readonly string[];
  readonly crlUrlsByCertHash?: AllowlistMap<string | readonly string[]>;
  readonly ocspResponders?: AllowlistMap<string>;
  readonly aiaIssuers?: AllowlistMap<string>;
  readonly fetcher?: typeof fetch;
  readonly now?: () => Date;
}

export interface TsaProxyOptions {
  readonly tsaResponders?: AllowlistMap<string>;
  readonly fetcher?: typeof fetch;
}

const BASE_SECURITY_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "X-Robots-Tag": "noindex, nofollow",
};

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: unknown, maxBytes: number): Uint8Array {
  if (typeof b64 !== "string" || !b64.length || b64.length > Math.ceil((maxBytes * 4) / 3) + 8) {
    throw new Error("Base64 payload missing or exceeds limit");
  }
  const binary = atob(b64);
  if (!binary.length || binary.length > maxBytes) {
    throw new Error("Decoded payload size out of bounds");
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function validateUpstreamUrl(url: string): string {
  if (/[\r\n\x00-\x1f\x7f]/.test(url)) {
    throw new Error("Upstream URL contains control characters");
  }
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Disallowed upstream scheme: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error("Upstream URL must not embed credentials");
  }
  if (parsed.port !== "" && parsed.port !== "80" && parsed.port !== "443") {
    throw new Error(`Disallowed upstream port: ${parsed.port}`);
  }
  if (
    !parsed.hostname ||
    isBlockedHostname(parsed.hostname) ||
    isBlockedIpAddress(parsed.hostname)
  ) {
    throw new Error(`Blocked upstream host: ${parsed.hostname}`);
  }
  return parsed.href;
}

function checkSameOriginRequest(request: Request): Response | null {
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") {
    return jsonResponse({ error: "Cross-site requests are not allowed" }, 403, {
      "Cache-Control": "no-store",
    });
  }
  const origin = request.headers.get("Origin");
  if (origin !== null) {
    let expectedOrigin: string;
    try {
      expectedOrigin = new URL(request.url).origin;
    } catch {
      return jsonResponse({ error: "Invalid request URL" }, 400, { "Cache-Control": "no-store" });
    }
    if (origin !== expectedOrigin) {
      return jsonResponse({ error: "Cross-origin requests are not allowed" }, 403, {
        "Cache-Control": "no-store",
      });
    }
    const contentType = request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== "application/json") {
      return jsonResponse({ error: "Content-Type must be application/json" }, 415, {
        "Cache-Control": "no-store",
      });
    }
  }
  return null;
}

type BoundedJsonResult =
  | { readonly ok: true; readonly payload: Record<string, unknown> }
  | { readonly ok: false; readonly status: 400 | 413; readonly error: string };

async function readBoundedJson(request: Request): Promise<BoundedJsonResult> {
  const bodyRes = await readBoundedUtf8Body(request, MAX_JSON_BODY_BYTES);
  if (!bodyRes.ok) {
    return bodyRes.reason === "too_large"
      ? { ok: false, status: 413, error: "Request body exceeds size limit" }
      : { ok: false, status: 400, error: "Invalid JSON body" };
  }
  try {
    const parsed: unknown = JSON.parse(bodyRes.text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: "Invalid JSON body" };
    }
    return { ok: true, payload: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON body" };
  }
}

async function fetchAllowlistedBinary(
  url: string,
  maxBytes: number,
  fetcher: typeof fetch,
  deadlineMs?: number,
): Promise<{ readonly base64: string; readonly byteLength: number }> {
  const href = validateUpstreamUrl(url);
  const timeoutMs =
    deadlineMs !== undefined
      ? Math.min(UPSTREAM_TIMEOUT_MS, Math.max(1, deadlineMs - Date.now()))
      : UPSTREAM_TIMEOUT_MS;
  const init: RequestInit & { cf?: { cacheTtl: number; cacheEverything: boolean } } = {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
    cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
  };
  const response = await fetcher(href, init);
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Upstream GET failed (${response.status})`);
  }
  const bounded = await readBoundedBytes(response, maxBytes);
  if (!bounded.ok || !bounded.bytes.length) {
    throw new Error("Upstream binary size out of bounds");
  }
  return { base64: bytesToBase64(bounded.bytes), byteLength: bounded.bytes.byteLength };
}

async function postAllowlistedDer(
  url: string,
  bodyBytes: Uint8Array,
  contentType: string,
  acceptType: string,
  maxRespBytes: number,
  fetcher: typeof fetch,
  deadlineMs?: number,
): Promise<{ readonly base64: string; readonly byteLength: number }> {
  const href = validateUpstreamUrl(url);
  const timeoutMs =
    deadlineMs !== undefined
      ? Math.min(UPSTREAM_TIMEOUT_MS, Math.max(1, deadlineMs - Date.now()))
      : UPSTREAM_TIMEOUT_MS;
  const response = await fetcher(href, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "Content-Type": contentType,
      Accept: acceptType,
    },
    body: bodyBytes.buffer.slice(
      bodyBytes.byteOffset,
      bodyBytes.byteOffset + bodyBytes.byteLength,
    ) as ArrayBuffer,
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Upstream POST failed (${response.status})`);
  }
  const bounded = await readBoundedBytes(response, maxRespBytes);
  if (!bounded.ok || !bounded.bytes.length) {
    throw new Error("Upstream DER response size out of bounds");
  }
  return { base64: bytesToBase64(bounded.bytes), byteLength: bounded.bytes.byteLength };
}

function lookupAllowlistId(
  mapOrObj: AllowlistMap<string> | undefined,
  key: unknown,
): string | undefined {
  if (!mapOrObj || typeof key !== "string" || !ALLOWLIST_ID_RE.test(key)) return undefined;
  const val =
    mapOrObj instanceof Map
      ? mapOrObj.get(key)
      : Object.prototype.hasOwnProperty.call(mapOrObj, key)
        ? (mapOrObj as Record<string, string>)[key]
        : undefined;
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function lookupCertHashCrl(
  mapOrObj: AllowlistMap<string | readonly string[]> | undefined,
  hash: string,
): string | readonly string[] | undefined {
  if (!mapOrObj) return undefined;
  if (mapOrObj instanceof Map) return mapOrObj.get(hash);
  return Object.prototype.hasOwnProperty.call(mapOrObj, hash)
    ? (mapOrObj as Record<string, string | readonly string[]>)[hash]
    : undefined;
}

function parseJsonRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseStringMap(raw: unknown): Record<string, string> {
  const rec = parseJsonRecord(raw);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (ALLOWLIST_ID_RE.test(k) && typeof v === "string" && v.trim()) {
      out[k] = v.trim();
    }
  }
  return out;
}

function parseCrlHashMap(raw: unknown): Record<string, string | string[]> {
  const rec = parseJsonRecord(raw);
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (!HEX_64_RE.test(k)) continue;
    if (typeof v === "string" && v.trim()) {
      out[k] = v.trim();
    } else if (Array.isArray(v)) {
      const urls = v
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((s) => s.trim());
      if (urls.length > 0) out[k] = urls;
    }
  }
  return out;
}

function parseCrlUrls(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_CRL_URLS);
}

export function hasRevocationProxyConfig(env: RevocationProxyEnv | undefined): boolean {
  if (!env) return false;
  return (
    parseCrlUrls(env.REVOCATION_CRL_URLS).length > 0 ||
    Object.keys(parseCrlHashMap(env.REVOCATION_CRL_MAP_JSON)).length > 0 ||
    Object.keys(parseStringMap(env.OCSP_RESPONDERS_JSON)).length > 0 ||
    Object.keys(parseStringMap(env.AIA_ISSUERS_JSON)).length > 0
  );
}

export function hasTsaProxyConfig(env: RevocationProxyEnv | undefined): boolean {
  if (!env) return false;
  return Object.keys(parseStringMap(env.TSA_RESPONDERS_JSON)).length > 0;
}

/**
 * Create a Fetch API handler for `/api/revocation` (CRL + OCSP + AIA + server time).
 */
export function createRevocationProxyHandler({
  crlUrls = [],
  crlUrlsByCertHash = {},
  ocspResponders = {},
  aiaIssuers = {},
  fetcher = fetch,
  now = () => new Date(),
}: RevocationProxyOptions = {}): (request: Request) => Promise<Response> {
  return async function handleRevocationRequest(request: Request): Promise<Response> {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method Not Allowed" }, 405, {
        Allow: "POST",
        "Cache-Control": "no-store",
      });
    }
    const originErr = checkSameOriginRequest(request);
    if (originErr) return originErr;

    const bodyResult = await readBoundedJson(request);
    if (!bodyResult.ok) {
      return jsonResponse({ error: bodyResult.error }, bodyResult.status, {
        "Cache-Control": "no-store",
      });
    }
    const payload = bodyResult.payload;

    const hashes = Array.isArray(payload.certificates_sha256)
      ? payload.certificates_sha256
          .slice(0, MAX_CERT_HASHES)
          .filter((h): h is string => typeof h === "string" && HEX_64_RE.test(h))
      : [];
    const ocspReqs = Array.isArray(payload.ocsp_requests)
      ? payload.ocsp_requests.slice(0, MAX_OCSP_REQUESTS)
      : [];
    const aiaIds = Array.isArray(payload.aia_issuers)
      ? payload.aia_issuers
          .slice(0, MAX_AIA_ISSUERS)
          .filter((id): id is string => typeof id === "string" && ALLOWLIST_ID_RE.test(id))
      : [];

    const currentDate = now();
    const serverTime = {
      unix_seconds: Math.floor(currentDate.getTime() / 1000),
      iso8601: currentDate.toISOString(),
    };

    if (!hashes.length && !ocspReqs.length && !aiaIds.length) {
      return jsonResponse(
        { crls: [], ocsp_responses: [], intermediates: [], server_time: serverTime },
        200,
        { "Cache-Control": "no-store" },
      );
    }

    const resolvedCrlUrls = new Set<string>();
    for (const hash of hashes) {
      const mapped = lookupCertHashCrl(crlUrlsByCertHash, hash);
      if (Array.isArray(mapped)) {
        for (const u of mapped) resolvedCrlUrls.add(u);
      } else if (typeof mapped === "string") {
        resolvedCrlUrls.add(mapped);
      }
    }
    if (resolvedCrlUrls.size === 0 && hashes.length > 0) {
      for (const u of crlUrls.slice(0, MAX_CRL_URLS)) resolvedCrlUrls.add(u);
    }

    let remainingBytes = MAX_TOTAL_RESPONSE_BYTES;
    let remainingFetches = MAX_TOTAL_UPSTREAM_FETCHES;
    const deadlineMs = Date.now() + AGGREGATE_TIMEOUT_MS;
    const crls: string[] = [];
    for (const url of Array.from(resolvedCrlUrls).slice(0, MAX_CRL_URLS)) {
      if (remainingBytes <= 0 || remainingFetches <= 0 || Date.now() >= deadlineMs) break;
      remainingFetches -= 1;
      try {
        const fetched = await fetchAllowlistedBinary(
          url,
          Math.min(MAX_CRL_BYTES, remainingBytes),
          fetcher,
          deadlineMs,
        );
        crls.push(fetched.base64);
        remainingBytes -= fetched.byteLength;
      } catch {
        // Individual upstream failure should not hide other valid revocation sources.
      }
    }

    const ocspResponses: string[] = [];
    const seenOcsp = new Set<string>();
    for (const rawItem of ocspReqs) {
      if (remainingBytes <= 0 || remainingFetches <= 0 || Date.now() >= deadlineMs) break;
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const responderUrl = lookupAllowlistId(ocspResponders, item.responder_id);
      if (
        !responderUrl ||
        typeof item.responder_id !== "string" ||
        typeof item.request_der_base64 !== "string"
      )
        continue;
      try {
        const reqDer = base64ToBytes(item.request_der_base64, MAX_OCSP_REQ_BYTES);
        const digestBuf = await crypto.subtle.digest(
          "SHA-256",
          reqDer.buffer.slice(
            reqDer.byteOffset,
            reqDer.byteOffset + reqDer.byteLength,
          ) as ArrayBuffer,
        );
        const reqHash = Array.from(new Uint8Array(digestBuf), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        const dedupeKey = `${item.responder_id}:${reqHash}`;
        if (seenOcsp.has(dedupeKey)) continue;
        seenOcsp.add(dedupeKey);
        remainingFetches -= 1;
        const fetched = await postAllowlistedDer(
          responderUrl,
          reqDer,
          "application/ocsp-request",
          "application/ocsp-response",
          Math.min(MAX_OCSP_RESP_BYTES, remainingBytes),
          fetcher,
          deadlineMs,
        );
        ocspResponses.push(fetched.base64);
        remainingBytes -= fetched.byteLength;
      } catch {
        // Client verifier explicitly marks missing OCSP as unknown/indeterminate.
      }
    }

    const intermediates: string[] = [];
    for (const issuerId of new Set(aiaIds)) {
      if (remainingBytes <= 0 || remainingFetches <= 0 || Date.now() >= deadlineMs) break;
      const issuerUrl = lookupAllowlistId(aiaIssuers, issuerId);
      if (!issuerUrl) continue;
      remainingFetches -= 1;
      try {
        const fetched = await fetchAllowlistedBinary(
          issuerUrl,
          Math.min(MAX_AIA_CERT_BYTES, remainingBytes),
          fetcher,
          deadlineMs,
        );
        intermediates.push(fetched.base64);
        remainingBytes -= fetched.byteLength;
      } catch {
        // Ignore individual issuer fetch failures.
      }
    }

    return jsonResponse(
      {
        crls,
        ocsp_responses: ocspResponses,
        intermediates,
        server_time: serverTime,
      },
      200,
      { "Cache-Control": `private, max-age=${CACHE_TTL_SECONDS}` },
    );
  };
}

/**
 * Create a Fetch API handler for `/api/tsa` (hash-only RFC 3161 TimeStampReq proxy).
 */
export function createTsaProxyHandler({
  tsaResponders = {},
  fetcher = fetch,
}: TsaProxyOptions = {}): (request: Request) => Promise<Response> {
  return async function handleTsaRequest(request: Request): Promise<Response> {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method Not Allowed" }, 405, {
        Allow: "POST",
        "Cache-Control": "no-store",
      });
    }
    const originErr = checkSameOriginRequest(request);
    if (originErr) return originErr;

    const bodyResult = await readBoundedJson(request);
    if (!bodyResult.ok) {
      return jsonResponse({ error: bodyResult.error }, bodyResult.status, {
        "Cache-Control": "no-store",
      });
    }
    const payload = bodyResult.payload;
    const tsaId = payload.tsa_id;
    const tsaUrl = lookupAllowlistId(tsaResponders, tsaId);
    if (!tsaUrl || typeof tsaId !== "string") {
      return jsonResponse({ error: "Unknown or unallowlisted TSA responder ID" }, 400, {
        "Cache-Control": "no-store",
      });
    }
    let reqDer: Uint8Array;
    try {
      reqDer = base64ToBytes(payload.tsq_der_base64, MAX_TSA_REQ_BYTES);
    } catch (error) {
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Invalid TSQ payload" },
        400,
        {
          "Cache-Control": "no-store",
        },
      );
    }
    try {
      const fetched = await postAllowlistedDer(
        tsaUrl,
        reqDer,
        "application/timestamp-query",
        "application/timestamp-reply",
        MAX_TSA_RESP_BYTES,
        fetcher,
      );
      return jsonResponse({ tsa_id: tsaId, tsr_der_base64: fetched.base64 }, 200, {
        "Cache-Control": "no-store",
      });
    } catch {
      return jsonResponse({ error: "Upstream TSA request failed" }, 502, {
        "Cache-Control": "no-store",
      });
    }
  };
}

/**
 * Dispatch `/api/revocation` or `/api/tsa` when explicitly configured via env allowlists.
 * Returns `null` when the pathname does not match or the corresponding proxy is disabled.
 */
export async function handleZeroTrustProxyRequest(
  request: Request,
  env: RevocationProxyEnv | undefined,
  opts: { readonly fetcher?: typeof fetch; readonly now?: () => Date } = {},
): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.search) return null;
  if (url.pathname === "/api/revocation") {
    if (!hasRevocationProxyConfig(env)) return null;
    return createRevocationProxyHandler({
      crlUrls: parseCrlUrls(env?.REVOCATION_CRL_URLS),
      crlUrlsByCertHash: parseCrlHashMap(env?.REVOCATION_CRL_MAP_JSON),
      ocspResponders: parseStringMap(env?.OCSP_RESPONDERS_JSON),
      aiaIssuers: parseStringMap(env?.AIA_ISSUERS_JSON),
      fetcher: opts.fetcher,
      now: opts.now,
    })(request);
  }
  if (url.pathname === "/api/tsa") {
    if (!hasTsaProxyConfig(env)) return null;
    return createTsaProxyHandler({
      tsaResponders: parseStringMap(env?.TSA_RESPONDERS_JSON),
      fetcher: opts.fetcher,
    })(request);
  }
  return null;
}
