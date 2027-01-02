import assert from "node:assert/strict";
import { generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { deflateRawSync } from "node:zlib";

import { normalizeConcept, parseYaml, walkMarkdown } from "@sorane/okf";
import {
  buildSecurityHeadersFile,
  formatRedirectsFile,
  resolvePermalink,
  resolveSafeUnderDir,
  startPreviewServer,
} from "@sorane/core";
import { isBlockedHostname, isBlockedIpAddress } from "../packages/core/src/security/ip-guard.ts";
import { processStaticAssets } from "../packages/core/src/build/static-assets.ts";
import { pandocToHtml } from "../packages/core/src/ast/pandoc-to-html.ts";
import {
  SORANE_SEND_WELL_KNOWN_SCHEMA,
  computeDidJwkKeyHash,
  validateSoraneSendDescriptor,
} from "../packages/core/src/web/sorane-send.ts";
import { buildFtsQuery } from "../packages/search/src/search.ts";
import { validateWebhookEndpointUrl } from "../packages/admin-worker/src/publish-webhooks.ts";
import {
  createRevocationProxyHandler,
  createTsaProxyHandler,
  validateUpstreamUrl,
} from "../packages/public-worker/src/revocation-proxy.ts";
import { contentType } from "../packages/ssg-worker/src/content-type.ts";
import {
  assertSafeOfficeArchive,
  decodeOfficeBase64,
} from "../packages/ssg-worker/src/draft-input.ts";

function encodeCborUint(major: number, value: number): Uint8Array {
  const mt = major << 5;
  if (value < 24) return new Uint8Array([mt | value]);
  if (value <= 0xff) return new Uint8Array([mt | 24, value]);
  if (value <= 0xffff) return new Uint8Array([mt | 25, (value >> 8) & 0xff, value & 0xff]);
  return new Uint8Array([
    mt | 26,
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function buildZip(
  entries: ReadonlyArray<{
    readonly name: string;
    readonly data: Uint8Array;
    readonly method?: 0 | 8;
    readonly localNameOverride?: string;
    readonly cdUncompressedOverride?: number;
  }>,
): Uint8Array {
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const method = entry.method ?? 0;
    const rawName = Buffer.from(entry.name, "utf8");
    const localName = Buffer.from(entry.localNameOverride ?? entry.name, "utf8");
    const compressed = method === 8 ? new Uint8Array(deflateRawSync(entry.data)) : entry.data;
    const uncompressedSize = entry.data.byteLength;
    const cdUncompressed = entry.cdUncompressedOverride ?? uncompressedSize;

    const lfh = new Uint8Array(30 + localName.length);
    const lfhView = new DataView(lfh.buffer);
    lfhView.setUint32(0, 0x04034b50, true);
    lfhView.setUint16(4, 20, true);
    lfhView.setUint16(6, 0, true);
    lfhView.setUint16(8, method, true);
    lfhView.setUint32(18, compressed.byteLength, true);
    lfhView.setUint32(22, uncompressedSize, true);
    lfhView.setUint16(26, localName.length, true);
    lfhView.setUint16(28, 0, true);
    lfh.set(localName, 30);

    localParts.push(lfh, compressed);

    const cd = new Uint8Array(46 + rawName.length);
    const cdView = new DataView(cd.buffer);
    cdView.setUint32(0, 0x02014b50, true);
    cdView.setUint16(4, 20, true);
    cdView.setUint16(6, 20, true);
    cdView.setUint16(8, 0, true);
    cdView.setUint16(10, method, true);
    cdView.setUint32(20, compressed.byteLength, true);
    cdView.setUint32(24, cdUncompressed, true);
    cdView.setUint16(28, rawName.length, true);
    cdView.setUint16(30, 0, true);
    cdView.setUint16(32, 0, true);
    cdView.setUint32(42, offset, true);
    cd.set(rawName, 46);
    cdParts.push(cd);

    offset += lfh.byteLength + compressed.byteLength;
  }

  const cdOffset = offset;
  const cdAll = concatBytes(...cdParts);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, cdAll.byteLength, true);
  eocdView.setUint32(16, cdOffset, true);
  eocdView.setUint16(20, 0, true);

  return concatBytes(...localParts, cdAll, eocd);
}

describe("v1.0.0-rc.2 security hardening regressions", () => {
  test("parseYaml blocks non-ASCII alias floods, billion-laughs expansion, cycles, and prototype pollution keys", () => {
    const nonAsciiFlood = `a: &日本語 x\nb: [${Array.from({ length: 55 }, () => "*日本語").join(", ")}]\n`;
    assert.throws(() => parseYaml(nonAsciiFlood), /alias limit/i);

    const billionLaughs = [
      "a: &a [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]",
      "b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]",
      "c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]",
      "d: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]",
      "e: [*d, *d]",
    ].join("\n");
    assert.throws(() => parseYaml(billionLaughs), /node expansion limit/i);

    assert.throws(() => parseYaml("a: &loop\n  self: *loop\n"), /cyclic/i);

    const parsed = parseYaml(
      "__proto__:\n  polluted: true\nconstructor:\n  evil: 1\ntitle: Safe\n",
    ) as Record<string, unknown>;
    assert.equal(parsed.title, "Safe");
    assert.equal(Object.hasOwn(parsed, "__proto__"), false);
    assert.equal(Object.hasOwn(parsed, "constructor"), false);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);

    const normalized = normalizeConcept(
      {
        title: "Doc",
        __proto__: { polluted: true },
        constructor: { evil: true },
        prototype: { evil: true },
      },
      "body",
      "Doc",
    );
    assert.equal(Object.hasOwn(normalized.frontmatter, "__proto__"), false);
    assert.equal(Object.hasOwn(normalized.frontmatter, "constructor"), false);
    assert.equal(Object.hasOwn(normalized.frontmatter, "prototype"), false);
  });

  test("ip-guard blocks IPv6 transition ranges, trailing dots, and non-canonical IPv4 literals", () => {
    for (const host of [
      "localhost.",
      "sub.localhost.",
      "metadata.goog",
      "metadata.google.internal.",
      "service.internal.",
    ]) {
      assert.equal(isBlockedHostname(host), true, `expected blocked hostname: ${host}`);
    }
    for (const ip of [
      "::ffff:7f00:1",
      "::ffff:127.0.0.1",
      "::127.0.0.1",
      "64:ff9b::127.0.0.1",
      "64:ff9b:1::1",
      "2002:7f00:0001::1",
      "2001:db8::1",
      "100::1",
      "0x7f000001",
      "0177.0.0.1",
      "2130706433",
      "127.1",
    ]) {
      assert.equal(isBlockedIpAddress(ip), true, `expected blocked IP: ${ip}`);
    }
    assert.equal(isBlockedIpAddress("93.184.216.34"), false);
    assert.equal(isBlockedIpAddress("2606:2800:220:1:248:1893:25c8:1946"), false);
  });

  test("validateWebhookEndpointUrl & validateUpstreamUrl reject SSRF bypasses and non-443 webhook ports", () => {
    for (const bad of [
      "https://[::ffff:7f00:1]/hook",
      "https://localhost./hook",
      "https://metadata.goog/computeMetadata/v1/",
      "https://hooks.example.org:8443/hook",
      "https://0x7f000001/hook",
    ]) {
      assert.throws(() => validateWebhookEndpointUrl(bad), `expected webhook block for ${bad}`);
    }
    assert.equal(
      validateWebhookEndpointUrl("https://hooks.example.org:443/hook"),
      "https://hooks.example.org/hook",
    );

    for (const bad of [
      "https://127.0.0.1/a.crl",
      "https://[::ffff:169.254.169.254]/latest",
      "https://metadata.google.internal/a.crl",
      "https://ca.example.go.jp/a.crl\r\nX-Injected: 1",
    ]) {
      assert.throws(() => validateUpstreamUrl(bad), `expected upstream block for ${bad}`);
    }
  });

  test("static-assets and walkMarkdown reject symlinks escaping confined roots", async (t) => {
    const base = mkdtempSync(join(tmpdir(), "sorane-rc2-symlink-"));
    t.after(() => rmSync(base, { recursive: true, force: true }));

    const outsideDir = join(base, "outside");
    const siteDir = join(base, "site");
    const staticDir = join(siteDir, "static");
    const contentDir = join(siteDir, "content");
    const outDir = join(siteDir, "dist");
    mkdirSync(outsideDir, { recursive: true });
    mkdirSync(staticDir, { recursive: true });
    mkdirSync(contentDir, { recursive: true });
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outsideDir, "secret.txt"), "top-secret");
    writeFileSync(join(outsideDir, "leak.md"), "# Leak\n");

    symlinkSync(outsideDir, join(staticDir, "escaped-dir"));
    await assert.rejects(
      () =>
        processStaticAssets({
          cwd: siteDir,
          staticSrc: staticDir,
          outDir,
          staticDirName: "static",
          contentDir,
        }),
      /escapes/i,
    );

    symlinkSync(outsideDir, join(contentDir, "escaped-content"));
    assert.throws(() => walkMarkdown(contentDir), /escapes/i);
  });

  test("resolvePermalink and resolveSafeUnderDir block path traversal and control characters", (t) => {
    const root = mkdtempSync(join(tmpdir(), "sorane-rc2-path-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));

    assert.throws(() => resolveSafeUnderDir(root, "../escape.html"), /must stay within/i);
    assert.throws(() => resolveSafeUnderDir(root, "ok\x00.html"), /control characters/i);
    assert.throws(
      () => resolvePermalink("/:slug/", "../../etc/passwd"),
      /escapes|invalid|unsafe|traversal/i,
    );
  });

  test("sorane-send verifies real EC P-256 COSE_Sign1 signatures and rejects forged proofs", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const pubJwk = publicKey.export({ format: "jwk" }) as {
      kty: string;
      crv: string;
      x: string;
      y: string;
    };
    const did = `did:jwk:${Buffer.from(
      JSON.stringify({ crv: pubJwk.crv, kty: pubJwk.kty, x: pubJwk.x, y: pubJwk.y }),
      "utf8",
    ).toString("base64url")}`;
    const keyHash = computeDidJwkKeyHash(did);
    const unsigned = {
      schema: SORANE_SEND_WELL_KNOWN_SCHEMA,
      did,
      key_hash: keyHash,
      relays: [{ priority: 1, url: "https://relay.example.jp/v1", provider: "cloudflare" }],
    };

    const protectedBytes = new Uint8Array([0xa1, 0x01, 0x26]); // {1: -7} (ES256)
    const payloadBytes = new TextEncoder().encode(JSON.stringify(unsigned));
    const sigStructure = concatBytes(
      new Uint8Array([0x84]),
      encodeCborUint(3, 10),
      new TextEncoder().encode("Signature1"),
      encodeCborUint(2, protectedBytes.length),
      protectedBytes,
      encodeCborUint(2, 0),
      encodeCborUint(2, payloadBytes.length),
      payloadBytes,
    );
    const validSig = cryptoSign("sha256", Buffer.from(sigStructure), {
      key: privateKey,
      dsaEncoding: "ieee-p1363",
    });

    const buildProof = (sig: Uint8Array): string =>
      Buffer.from(
        concatBytes(
          new Uint8Array([0xd2, 0x84]),
          encodeCborUint(2, protectedBytes.length),
          protectedBytes,
          new Uint8Array([0xa0]),
          encodeCborUint(2, payloadBytes.length),
          payloadBytes,
          encodeCborUint(2, sig.length),
          sig,
        ),
      ).toString("base64url");

    const validDesc = validateSoraneSendDescriptor({
      ...unsigned,
      proof: buildProof(new Uint8Array(validSig)),
    });
    assert.equal(validDesc.did, did);

    const forgedSig = new Uint8Array(validSig);
    forgedSig[0] ^= 0xff;
    assert.throws(
      () =>
        validateSoraneSendDescriptor({
          ...unsigned,
          proof: buildProof(forgedSig),
        }),
      /signature verification failed/i,
    );
  });

  test("ssg-worker contentType resists prototype keys and extensionless filenames", () => {
    assert.equal(contentType("foo.__proto__"), "application/octet-stream");
    assert.equal(contentType("foo.constructor"), "application/octet-stream");
    assert.equal(contentType("html"), "application/octet-stream");
    assert.equal(contentType("dir/svg"), "application/octet-stream");
    assert.equal(contentType("index.html"), "text/html; charset=utf-8");
  });

  test("ssg-worker OOXML validation blocks XML entity TargetMode bypass, duplicate entries, and LFH/CD mismatch", async () => {
    const contentTypes = new TextEncoder().encode("<Types/>");

    // 1. Entity-encoded TargetMode="External" in deflated .rels
    const entityRels = new TextEncoder().encode(
      '<Relationships><Relationship Id="rId1" Target="https://evil.example/a" TargetMode="&#x45;xternal"/></Relationships>',
    );
    const zipEntity = buildZip([
      { name: "[Content_Types].xml", data: contentTypes, method: 8 },
      { name: "word/_rels/document.xml.rels", data: entityRels, method: 8 },
    ]);
    await assert.rejects(() => assertSafeOfficeArchive(zipEntity), /invalid_content_draft/);

    // 2. DOCTYPE in .rels
    const dtdRels = new TextEncoder().encode(
      '<!DOCTYPE foo [<!ENTITY x "External">]><Relationships><Relationship TargetMode="Internal"/></Relationships>',
    );
    const zipDtd = buildZip([
      { name: "[Content_Types].xml", data: contentTypes, method: 0 },
      { name: "_rels/.rels", data: dtdRels, method: 0 },
    ]);
    assert.throws(
      () => decodeOfficeBase64(Buffer.from(zipDtd).toString("base64")),
      /invalid_content_draft/,
    );

    // 3. Duplicate ZIP entry names (case-insensitive)
    const zipDup = buildZip([
      { name: "[Content_Types].xml", data: contentTypes, method: 0 },
      { name: "_rels/.rels", data: new TextEncoder().encode("<Relationships/>"), method: 0 },
      { name: "_RELS/.RELS", data: new TextEncoder().encode("<Relationships/>"), method: 0 },
    ]);
    assert.throws(
      () => decodeOfficeBase64(Buffer.from(zipDup).toString("base64")),
      /invalid_content_draft/,
    );

    // 4. LFH vs Central Directory filename mismatch
    const zipMismatch = buildZip([
      { name: "[Content_Types].xml", data: contentTypes, method: 0 },
      {
        name: "word/document.xml",
        localNameOverride: "word/evilname.xml",
        data: new TextEncoder().encode("<w:document/>"),
        method: 0,
      },
    ]);
    assert.throws(
      () => decodeOfficeBase64(Buffer.from(zipMismatch).toString("base64")),
      /invalid_content_draft/,
    );
  });

  test("revocation and TSA proxies enforce same-origin checks, Content-Type, and streaming body limits", async () => {
    const revHandler = createRevocationProxyHandler({
      crlUrls: ["https://ca.example.go.jp/a.crl"],
    });
    const tsaHandler = createTsaProxyHandler({
      tsaResponders: { tsa1: "https://tsa.example.go.jp/rfc3161" },
    });

    const crossSite = await revHandler(
      new Request("https://sorane.dev/api/revocation", {
        method: "POST",
        headers: { "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" },
        body: "{}",
      }),
    );
    assert.equal(crossSite.status, 403);

    const crossOrigin = await tsaHandler(
      new Request("https://sorane.dev/api/tsa", {
        method: "POST",
        headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
        body: "{}",
      }),
    );
    assert.equal(crossOrigin.status, 403);

    const wrongCt = await revHandler(
      new Request("https://sorane.dev/api/revocation", {
        method: "POST",
        headers: { Origin: "https://sorane.dev", "Content-Type": "text/plain" },
        body: "{}",
      }),
    );
    assert.equal(wrongCt.status, 415);

    const tooLarge = await revHandler(
      new Request("https://sorane.dev/api/revocation", {
        method: "POST",
        headers: { Origin: "https://sorane.dev", "Content-Type": "application/json" },
        body: "x".repeat(70 * 1024),
      }),
    );
    assert.equal(tooLarge.status, 413);
  });

  test("redirects, security-headers, pandoc raw HTML sanitizer, and FTS5 fallback query are hardened", () => {
    assert.throws(
      () => formatRedirectsFile([{ from: "/a", to: "/b", status: 200 as 301 }]),
      /Unsupported redirect status/i,
    );

    const emittedHeaders = buildSecurityHeadersFile(undefined, {
      odrlPolicyUrl: 'https://example.jp/policy.jsonld>; rel="alternate"; foo="bar',
    });
    assert.doesNotMatch(emittedHeaders, /foo="bar"/);
    assert.doesNotMatch(emittedHeaders, /rel="license"/);

    const sanitized = pandocToHtml(
      {
        "pandoc-api-version": [1, 23, 0, 1],
        meta: {},
        blocks: [
          {
            t: "RawBlock",
            c: [
              "html",
              '<a href="&#106;&#97;vascript:alert(1)">x</a><img src="data:image/svg+xml,<svg/>"><iframe srcdoc="<script>1</script>"></iframe>',
            ],
          },
        ],
      },
      { sanitize: "strict" },
    );
    assert.doesNotMatch(sanitized, /javascript:/i);
    assert.doesNotMatch(sanitized, /data:image\/svg/i);
    assert.doesNotMatch(sanitized, /<iframe/i);
    assert.doesNotMatch(sanitized, /srcdoc/i);

    // Single-character or punctuation-only fallback query is quoted so FTS5 operators cannot inject syntax
    assert.equal(buildFtsQuery("a"), '"a"');
    assert.equal(buildFtsQuery("*"), '"*"');
  });

  test("preview-server blocks DNS-rebinding Host headers and non-GET/HEAD methods", async (t) => {
    const root = mkdtempSync(join(tmpdir(), "sorane-rc2-preview-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    writeFileSync(join(root, "index.html"), "<h1>OK</h1>");

    const server = startPreviewServer(root, 0, undefined, "127.0.0.1");
    t.after(() => server.close());
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");

    const sendRaw = (
      method: string,
      hostHeader: string,
    ): Promise<{ status: number; body: string }> =>
      new Promise((resolve, reject) => {
        const req = httpRequest(
          {
            host: "127.0.0.1",
            port: addr.port,
            path: "/",
            method,
            headers: {
              Host: hostHeader,
              "X-Sorane-Preview-Token": server.previewToken,
            },
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (c: Buffer) => chunks.push(c));
            res.on("end", () =>
              resolve({
                status: res.statusCode ?? 0,
                body: Buffer.concat(chunks).toString("utf8"),
              }),
            );
          },
        );
        req.on("error", reject);
        req.end();
      });

    const okRes = await sendRaw("GET", `127.0.0.1:${addr.port}`);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body, "<h1>OK</h1>");

    const rebindRes = await sendRaw("GET", "evil.attacker.example:8080");
    assert.equal(rebindRes.status, 403);

    const postRes = await sendRaw("POST", `127.0.0.1:${addr.port}`);
    assert.equal(postRes.status, 405);
  });
});
