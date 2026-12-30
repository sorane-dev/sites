/**
 * Pure Web Standards (zero `node:*`) IP address and hostname SSRF classifier.
 * Shared across Node.js (`fetch-url-guard.ts`) and Cloudflare Workers (`admin-worker`).
 */

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.goog",
]);

function isPrivateIpv4Ints(a: number, b: number, c: number, d: number): boolean {
  void d;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function parseCanonicalIpv4(addr: string): [number, number, number, number] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(addr);
  if (!m) return null;
  const rawParts = [m[1]!, m[2]!, m[3]!, m[4]!];
  if (rawParts.some((p) => p.length > 1 && p.startsWith("0"))) return null;
  const parts = rawParts.map((p) => Number.parseInt(p, 10));
  if (parts.some((p) => !Number.isFinite(p) || p < 0 || p > 255)) return null;
  return [parts[0]!, parts[1]!, parts[2]!, parts[3]!];
}

function parseIpv6Groups(raw: string): number[] | null {
  let addr = raw.trim().toLowerCase();
  if (addr.startsWith("[") && addr.endsWith("]")) {
    addr = addr.slice(1, -1);
  }
  addr = addr.split("%")[0] ?? "";
  if (!addr.includes(":")) return null;

  // Handle embedded IPv4 in the trailing group (e.g. ::ffff:127.0.0.1)
  const lastColon = addr.lastIndexOf(":");
  const tail = addr.slice(lastColon + 1);
  let tailGroups: number[] | null = null;
  if (tail.includes(".")) {
    const v4 = parseCanonicalIpv4(tail);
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

function isEmbeddedIpv4Private(hi: number, lo: number): boolean {
  return isPrivateIpv4Ints((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
}

function isPrivateIpv6(addr: string): boolean {
  const g = parseIpv6Groups(addr);
  if (!g) return true; // Fail closed on unparseable IPv6 literal

  // ::/96 (includes :: unspecified, ::1 loopback, and deprecated IPv4-compatible IPv6 ::a.b.c.d)
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    return true;
  }
  // ::ffff:0:0/96 IPv4-mapped IPv6
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    return isEmbeddedIpv4Private(g[6]!, g[7]!);
  }
  // ::ffff:0:0:0/96 IPv4-translated IPv6 (RFC 2765)
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0xffff && g[5] === 0) {
    return isEmbeddedIpv4Private(g[6]!, g[7]!);
  }
  // 64:ff9b::/96 NAT64 well-known prefix (RFC 6052)
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    return isEmbeddedIpv4Private(g[6]!, g[7]!);
  }
  // 64:ff9b:1::/48 NAT64 local-use prefix (RFC 8215)
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0x0001) return true;
  // 100::/64 Discard-Only (RFC 6666)
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true;
  // 2001::/32 Teredo (RFC 4380)
  if (g[0] === 0x2001 && g[1] === 0x0000) return true;
  // 2001:2::/48 Benchmarking (RFC 5180)
  if (g[0] === 0x2001 && g[1] === 0x0002 && g[2] === 0x0000) return true;
  // 2001:db8::/32 Documentation (RFC 3849)
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;
  // 2002::/16 6to4 (RFC 3056 — embeds IPv4 in groups 1 and 2)
  if (g[0] === 0x2002) return isEmbeddedIpv4Private(g[1]!, g[2]!);
  // fc00::/7 Unique Local Addresses (ULA)
  if ((g[0]! & 0xfe00) === 0xfc00) return true;
  // fe80::/10 Link-Local
  if ((g[0]! & 0xffc0) === 0xfe80) return true;
  // fec0::/10 Deprecated Site-Local
  if ((g[0]! & 0xffc0) === 0xfec0) return true;
  // ff00::/8 Multicast
  if ((g[0]! & 0xff00) === 0xff00) return true;

  return false;
}

const NUMERIC_IPV4_LITERAL_RE = /^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+)){0,3}$/i;

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.+$/, "");
  if (host.length === 0) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost")) return true;
  if (host.endsWith(".local")) return true;
  if (host.endsWith(".internal")) return true;
  return false;
}

export function isBlockedIpAddress(address: string): boolean {
  const trimmed = address.trim();
  const stripped =
    trimmed.startsWith("[") && trimmed.endsWith("]") ? trimmed.slice(1, -1) : trimmed;
  if (stripped.includes(":")) return isPrivateIpv6(stripped);
  const withoutTrailingDot = stripped.replace(/\.+$/, "");
  if (!NUMERIC_IPV4_LITERAL_RE.test(withoutTrailingDot)) return false;
  // Fail closed on non-canonical numeric IPv4 literals (hex, octal leading zero, integer, short-form)
  const parsed = parseCanonicalIpv4(withoutTrailingDot);
  if (!parsed) return true;
  return isPrivateIpv4Ints(parsed[0], parsed[1], parsed[2], parsed[3]);
}
