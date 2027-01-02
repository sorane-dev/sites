import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import type { Agent } from "undici";
import { isBlockedHostname, isBlockedIpAddress } from "./ip-guard.ts";

export { isBlockedHostname, isBlockedIpAddress } from "./ip-guard.ts";

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 25 * 1024 * 1024;
const SENSITIVE_REDIRECT_HEADERS = new Set(["authorization", "cookie", "proxy-authorization"]);

export interface AssertFetchUrlOptions {
  readonly allowInsecureHttp?: boolean;
}

function fetchHostname(url: string, opts: AssertFetchUrlOptions): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`invalid fetch URL: ${url}`);
  }
  if (parsed.username || parsed.password)
    throw new Error("credentials are not allowed in fetch URLs");
  const allowHttp = opts.allowInsecureHttp === true;
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    throw new Error(`unsupported fetch scheme: ${parsed.protocol}`);
  }
  const hostname =
    parsed.hostname.startsWith("[") && parsed.hostname.endsWith("]")
      ? parsed.hostname.slice(1, -1)
      : parsed.hostname;
  if (isBlockedHostname(hostname)) {
    throw new Error(`blocked fetch host: ${hostname}`);
  }
  if (isBlockedIpAddress(hostname)) {
    throw new Error(`blocked fetch address: ${hostname}`);
  }
  return hostname;
}

async function publicAddresses(hostname: string) {
  const records = await lookup(hostname, { all: true });
  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      throw new Error(`blocked fetch address for ${hostname}: ${rec.address}`);
    }
  }
  return records;
}

export async function assertFetchUrlAllowed(
  url: string,
  opts: AssertFetchUrlOptions = {},
): Promise<void> {
  await publicAddresses(fetchHostname(url, opts));
}

const lookupConnection: LookupFunction = (hostname, options, callback) => {
  void publicAddresses(hostname).then(
    (addresses) => {
      const candidates = options.family
        ? addresses.filter((record) => record.family === options.family)
        : addresses;
      const first = candidates[0];
      if (!first) callback(new Error("No public address for requested address family"), []);
      else callback(null, options.all ? candidates : first.address, first.family);
    },
    (error: NodeJS.ErrnoException) => callback(error, []),
  );
};

let dispatcher: Promise<Agent> | undefined;

export interface GuardedFetchOptions {
  readonly fetchFn?: typeof fetch;
  readonly maxRedirects?: number;
  readonly maxBytes?: number;
  readonly allowInsecureHttp?: boolean;
}

function stripSensitiveHeaders(headers: HeadersInit | undefined): Headers | undefined {
  if (!headers) return undefined;
  const clean = new Headers(headers);
  for (const name of SENSITIVE_REDIRECT_HEADERS) clean.delete(name);
  return clean;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function guardedFetch(
  url: string,
  init: RequestInit = {},
  opts: GuardedFetchOptions = {},
): Promise<Response> {
  const injected = opts.fetchFn && opts.fetchFn !== fetch ? opts.fetchFn : undefined;
  const timeout = AbortSignal.timeout(15_000);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const agent = injected
    ? undefined
    : await (dispatcher ??= import("undici")
        .then(({ Agent }) => new Agent({ connect: { lookup: lookupConnection } }))
        .catch((err) => {
          dispatcher = undefined;
          throw err;
        }));
  const maxRedirects = opts.maxRedirects ?? MAX_REDIRECTS;
  const maxBytes = opts.maxBytes ?? MAX_RESPONSE_BYTES;
  let current = url;
  const initialOrigin = new URL(url).origin;
  let startedHttps = new URL(url).protocol === "https:";
  let currentMethod = init.method;
  let currentBody = init.body;
  let currentHeaders: HeadersInit | undefined = init.headers;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    signal.throwIfAborted();
    const hostname = fetchHostname(current, {
      allowInsecureHttp: opts.allowInsecureHttp && !startedHttps,
    });
    if (injected) await publicAddresses(hostname);
    const request = {
      ...init,
      method: currentMethod,
      body: currentBody,
      headers: currentHeaders,
      signal,
      redirect: "manual" as const,
      dispatcher: agent,
    };
    const response = await (injected ?? fetch)(current, request);
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === maxRedirects) {
        throw new Error(`too many redirects fetching ${url}`);
      }
      const next = new URL(location, current);
      if (startedHttps && next.protocol !== "https:") {
        throw new Error(`forbid HTTPS-to-HTTP downgrade redirect to ${next.href}`);
      }
      if (next.origin !== initialOrigin) {
        currentHeaders = stripSensitiveHeaders(currentHeaders);
      }
      if (
        response.status === 303 ||
        ((response.status === 301 || response.status === 302) &&
          currentMethod &&
          currentMethod.toUpperCase() === "POST")
      ) {
        currentMethod = "GET";
        currentBody = undefined;
        if (currentHeaders) {
          const clean = new Headers(currentHeaders);
          clean.delete("content-type");
          clean.delete("content-length");
          currentHeaders = clean;
        }
      }
      if (next.protocol === "https:") startedHttps = true;
      current = next.href;
      continue;
    }
    const length = Number(response.headers.get("content-length") ?? "0");
    if (Number.isFinite(length) && length > maxBytes) {
      await response.body?.cancel();
      throw new Error(`response too large (${length} bytes) for ${current}`);
    }
    return response;
  }
  throw new Error(`redirect loop fetching ${url}`);
}

export async function readGuardedResponse(
  response: Response,
  maxBytes = MAX_RESPONSE_BYTES,
): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) {
    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error("response body exceeds size limit");
    }
    return buf;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("response body exceeds size limit");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}
