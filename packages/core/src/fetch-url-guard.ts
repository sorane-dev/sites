import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import type { Agent } from "undici";

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 25 * 1024 * 1024;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.goog",
]);

function isPrivateIpv4Ints(a: number, b: number, c: number, d: number): boolean {
  void d;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function parseIpv4(addr: string): [number, number, number, number] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(addr);
  if (!m) return null;
  const parts = [m[1], m[2], m[3], m[4]].map((p) => Number.parseInt(p!, 10));
  if (parts.some((p) => !Number.isFinite(p) || p! < 0 || p! > 255)) return null;
  return [parts[0]!, parts[1]!, parts[2]!, parts[3]!];
}

function parseIpv6Groups(raw: string): number[] | null {
  const withoutZone = raw.split("%")[0] ?? "";
  let addr = withoutZone.toLowerCase();
  if (addr.startsWith("[") && addr.endsWith("]")) {
    addr = addr.slice(1, -1);
  }
  if (!addr.includes(":")) return null;

  // Handle embedded IPv4 in the trailing group (e.g. ::ffff:127.0.0.1)
  const lastColon = addr.lastIndexOf(":");
  const tail = addr.slice(lastColon + 1);
  let tailGroups: number[] | null = null;
  if (tail.includes(".")) {
    const v4 = parseIpv4(tail);
    if (!v4) return null;
    tailGroups = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
    addr = addr.slice(0, lastColon);
    if (addr.endsWith(":")) addr += ":";
  }

  const sides = addr.split("::");
  if (sides.length > 2) return null;
  const parseSide = (s: string): number[] | null => {
    if (s.length === 0) return [];
    const parts = s.split(":");
    const nums: number[] = [];
    for (const p of parts) {
      if (!/^[0-9a-f]{1,4}$/.test(p)) return null;
      nums.push(Number.parseInt(p, 16));
    }
    return nums;
  };

  const left = parseSide(sides[0]!);
  if (!left) return null;
  const right = sides.length === 2 ? parseSide(sides[1]!) : [];
  if (!right) return null;

  const extra = tailGroups ? tailGroups.length : 0;
  if (sides.length === 1) {
    if (left.length + extra !== 8) return null;
    return tailGroups ? [...left, ...tailGroups] : left;
  }
  const missing = 8 - (left.length + right.length + extra);
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right, ...(tailGroups ?? [])];
}

function isPrivateIpv6(addr: string): boolean {
  const g = parseIpv6Groups(addr);
  if (!g) return true; // Fail closed on unparseable IPv6 literal
  const allZeroExceptLast = g.slice(0, 7).every((x) => x === 0);
  if (allZeroExceptLast && (g[7] === 0 || g[7] === 1)) return true; // :: and ::1
  if ((g[0]! & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((g[0]! & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0]! & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // 2001:db8::/32 documentation
  // ::ffff:0:0/96 IPv4-mapped IPv6
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    const a = (g[6]! >> 8) & 0xff;
    const b = g[6]! & 0xff;
    const c = (g[7]! >> 8) & 0xff;
    const d = g[7]! & 0xff;
    return isPrivateIpv4Ints(a, b, c, d);
  }
  // 64:ff9b::/96 NAT64
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    const a = (g[6]! >> 8) & 0xff;
    const b = g[6]! & 0xff;
    const c = (g[7]! >> 8) & 0xff;
    const d = g[7]! & 0xff;
    return isPrivateIpv4Ints(a, b, c, d);
  }
  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (host.length === 0) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost")) return true;
  if (host.endsWith(".local")) return true;
  if (host.endsWith(".internal")) return true;
  return false;
}

export function isBlockedIpAddress(address: string): boolean {
  const stripped = address.startsWith("[") && address.endsWith("]") ? address.slice(1, -1) : address;
  if (stripped.includes(":")) return isPrivateIpv6(stripped);
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(stripped);
  if (!m) return false;
  const parts = [m[1], m[2], m[3], m[4]].map((p) => Number.parseInt(p!, 10));
  if (parts.some((p) => !Number.isFinite(p) || p! < 0 || p! > 255)) return true;
  return isPrivateIpv4Ints(parts[0]!, parts[1]!, parts[2]!, parts[3]!);
}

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
  if (parsed.username || parsed.password) throw new Error("credentials are not allowed in fetch URLs");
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

export async function assertFetchUrlAllowed(url: string, opts: AssertFetchUrlOptions = {}): Promise<void> {
  await publicAddresses(fetchHostname(url, opts));
}

const lookupConnection: LookupFunction = (hostname, options, callback) => {
  void publicAddresses(hostname).then((addresses) => {
    const candidates = options.family ? addresses.filter(record => record.family === options.family) : addresses;
    const first = candidates[0];
    if (!first) callback(new Error("No public address for requested address family"), []);
    else callback(null, options.all ? candidates : first.address, first.family);
  }, (error: NodeJS.ErrnoException) => callback(error, []));
};

let dispatcher: Promise<Agent> | undefined;

export interface GuardedFetchOptions {
  readonly fetchFn?: typeof fetch;
  readonly maxRedirects?: number;
  readonly maxBytes?: number;
  readonly allowInsecureHttp?: boolean;
}

export async function guardedFetch(
  url: string,
  init: RequestInit = {},
  opts: GuardedFetchOptions = {},
): Promise<Response> {
  const injected = opts.fetchFn && opts.fetchFn !== fetch ? opts.fetchFn : undefined;
  const timeout = AbortSignal.timeout(15_000);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const agent = injected ? undefined : await (dispatcher ??= import("undici").then(({ Agent }) =>
    new Agent({ connect: { lookup: lookupConnection } })));
  const maxRedirects = opts.maxRedirects ?? MAX_REDIRECTS;
  const maxBytes = opts.maxBytes ?? MAX_RESPONSE_BYTES;
  let current = url;
  let startedHttps = new URL(url).protocol === "https:";
  for (let hop = 0; hop <= maxRedirects; hop++) {
    signal.throwIfAborted();
    const hostname = fetchHostname(current, { allowInsecureHttp: opts.allowInsecureHttp && !startedHttps });
    if (injected) await publicAddresses(hostname);
    const request = { ...init, signal, redirect: "manual" as const, dispatcher: agent };
    const response = await (injected ?? fetch)(current, request);
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === maxRedirects) {
        throw new Error(`too many redirects fetching ${url}`);
      }
      const next = new URL(location, current);
      if (startedHttps && next.protocol !== "https:") {
        throw new Error(`forbid HTTPS-to-HTTP downgrade redirect to ${next.href}`);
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
  if (!reader) return Buffer.from(await response.arrayBuffer());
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