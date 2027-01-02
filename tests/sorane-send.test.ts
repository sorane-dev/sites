import assert from "node:assert/strict";
import { generateKeyPairSync, sign as cryptoSign, type KeyObject } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runBuild } from "../packages/core/src/build/build.ts";
import { mergeConfig, type MergeConfigInput } from "../packages/core/src/config/config.ts";
import {
  CONTACT_SCRIPT_FILE,
  loadContactSendScript,
  resolveContact,
} from "../packages/core/src/web/contact.ts";
import { buildSecurityHeadersFile } from "../packages/core/src/security/security-headers.ts";
import {
  SORANE_SEND_WEBFINGER_REL,
  SORANE_SEND_WELL_KNOWN_PATH,
  SORANE_SEND_WELL_KNOWN_SCHEMA,
  WEBFINGER_WELL_KNOWN_PATH,
  buildSoraneSendWebFinger,
  computeDidJwkKeyHash,
  loadAndValidateSiteSend,
  resolveSiteSendConfig,
  validateSoraneSendDescriptor,
  type SoraneSendWellKnownDescriptor,
} from "../packages/core/src/web/sorane-send.ts";
import { validateSiteContent } from "../packages/core/src/validate/validate-site.ts";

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

function makeSignedMlDsa65CoseSign1(
  payloadObj: Record<string, unknown>,
  privateKey: KeyObject,
  tagged = true,
): string {
  const protectedBytes = new Uint8Array([0xa1, 0x01, 0x38, 0x30]); // {1: -49} (ML-DSA-65)
  const unprotected = new Uint8Array([0xa0]); // {}
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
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
  const sigBytes = new Uint8Array(cryptoSign(null, Buffer.from(sigStructure), privateKey));
  const body = concatBytes(
    new Uint8Array([0x84]),
    encodeCborUint(2, protectedBytes.length),
    protectedBytes,
    unprotected,
    encodeCborUint(2, payloadBytes.length),
    payloadBytes,
    encodeCborUint(2, sigBytes.length),
    sigBytes,
  );
  const full = tagged ? concatBytes(new Uint8Array([0xd2]), body) : body;
  return Buffer.from(full).toString("base64url");
}

function makeDidJwk(jwk: Record<string, string>): string {
  return `did:jwk:${Buffer.from(JSON.stringify(jwk), "utf8").toString("base64url")}`;
}

function makeSampleDescriptor(opts: { tagged?: boolean; includeDept?: boolean } = {}): {
  orgDid: string;
  orgKeyHash: string;
  orgPrivateKey: KeyObject;
  deptDid: string;
  deptKeyHash: string;
  descriptor: SoraneSendWellKnownDescriptor;
} {
  const orgPair = generateKeyPairSync("ml-dsa-65");
  const orgPubJwk = orgPair.publicKey.export({ format: "jwk" }) as {
    alg: string;
    kty: string;
    pub: string;
  };
  const orgDid = makeDidJwk({
    alg: orgPubJwk.alg,
    kty: orgPubJwk.kty,
    pub: orgPubJwk.pub,
  });
  const orgKeyHash = computeDidJwkKeyHash(orgDid);
  const deptPair = generateKeyPairSync("ml-dsa-65");
  const deptPubJwk = deptPair.publicKey.export({ format: "jwk" }) as {
    alg: string;
    kty: string;
    pub: string;
  };
  const deptDid = makeDidJwk({
    alg: deptPubJwk.alg,
    kty: deptPubJwk.kty,
    pub: deptPubJwk.pub,
  });
  const deptKeyHash = computeDidJwkKeyHash(deptDid);

  const unsigned = {
    schema: SORANE_SEND_WELL_KNOWN_SCHEMA as typeof SORANE_SEND_WELL_KNOWN_SCHEMA,
    did: orgDid,
    key_hash: orgKeyHash,
    relays: [
      {
        priority: 1,
        url: "https://relay.org-b.example.jp/api/delivery/v1",
        provider: "cloudflare",
      },
    ],
    ...(opts.includeDept
      ? {
          departments: [
            {
              department: "intake",
              display_name: "総務受付",
              key_hash: deptKeyHash,
              did: deptDid,
              relays: [
                {
                  priority: 1,
                  url: "https://intake.org-b.example.jp/api/delivery/v1",
                  provider: "custom",
                },
              ],
            },
          ],
        }
      : {}),
  };
  return {
    orgDid,
    orgKeyHash,
    orgPrivateKey: orgPair.privateKey,
    deptDid,
    deptKeyHash,
    descriptor: {
      ...unsigned,
      proof: makeSignedMlDsa65CoseSign1(unsigned, orgPair.privateKey, opts.tagged ?? true),
    },
  };
}

describe("soraneSend .well-known publication & validation", () => {
  test("computeDidJwkKeyHash supports ML-DSA-65 (AKP) and ES256 (EC P-256)", () => {
    const pqcDid = makeDidJwk({
      kty: "AKP",
      pub: Buffer.alloc(32, 0xaa).toString("base64url"),
      alg: "ML-DSA-65",
    });
    const esDid = makeDidJwk({
      y: Buffer.alloc(32, 0x02).toString("base64url"),
      x: Buffer.alloc(32, 0x01).toString("base64url"),
      kty: "EC",
      crv: "P-256",
    });
    assert.match(computeDidJwkKeyHash(pqcDid), /^[a-f0-9]{64}$/);
    assert.match(computeDidJwkKeyHash(esDid), /^[a-f0-9]{64}$/);
    assert.throws(() => computeDidJwkKeyHash("did:web:example.jp"), /unsupported DID method/);
    assert.throws(
      () => computeDidJwkKeyHash(makeDidJwk({ kty: "OKP", crv: "Ed25519", x: "abc" })),
      /unsupported signing JWK/,
    );
  });

  test("validateSoraneSendDescriptor accepts valid descriptors and rejects tampering or SSRF relays", () => {
    const { descriptor, orgPrivateKey } = makeSampleDescriptor({ tagged: true, includeDept: true });
    const ok = validateSoraneSendDescriptor(descriptor);
    assert.equal(ok.schema, SORANE_SEND_WELL_KNOWN_SCHEMA);
    assert.equal(ok.departments?.length, 1);

    // Forged ML-DSA-65 signature (bit-flipped COSE_Sign1 signature) must fail cryptographically
    const rawProof = Buffer.from(descriptor.proof, "base64url");
    const forgedProof = Buffer.from(rawProof);
    forgedProof[forgedProof.length - 1] ^= 0xff;
    assert.throws(
      () =>
        validateSoraneSendDescriptor({ ...descriptor, proof: forgedProof.toString("base64url") }),
      /ML-DSA-65 cryptographic signature verification failed/,
    );

    // Untagged COSE_Sign1 is also accepted
    const untagged = makeSampleDescriptor({ tagged: false, includeDept: false });
    assert.equal(validateSoraneSendDescriptor(untagged.descriptor).did, untagged.orgDid);

    // Tampered relay URL after signing fails proof payload check
    const tampered = {
      ...descriptor,
      relays: [
        { priority: 1, url: "https://evil.example.net/api/delivery/v1", provider: "cloudflare" },
      ],
    };
    assert.throws(() => validateSoraneSendDescriptor(tampered), /proof payload does not match/);

    // Unknown field rejected
    assert.throws(
      () => validateSoraneSendDescriptor({ ...descriptor, extra: true }),
      /unknown field/,
    );

    // Mismatched key_hash rejected
    assert.throws(
      () => validateSoraneSendDescriptor({ ...descriptor, key_hash: "0".repeat(64) }),
      /key_hash does not match/,
    );

    // Localhost / HTTP relay URL rejected by SSRF guard
    const badRelayUnsigned = {
      schema: SORANE_SEND_WELL_KNOWN_SCHEMA,
      did: descriptor.did,
      key_hash: descriptor.key_hash,
      relays: [{ priority: 1, url: "http://127.0.0.1:8781/api/delivery/v1", provider: "custom" }],
    };
    assert.throws(
      () =>
        validateSoraneSendDescriptor({
          ...badRelayUnsigned,
          proof: makeSignedMlDsa65CoseSign1(badRelayUnsigned, orgPrivateKey),
        }),
      /invalid relay entry/,
    );
  });

  test("buildSoraneSendWebFinger builds RFC 7033 JRD and rejects invalid base_url / acct", () => {
    const { orgDid } = makeSampleDescriptor();
    const defaultWf = buildSoraneSendWebFinger({
      baseUrl: "https://org-b.example.jp/portal/",
      did: orgDid,
    });
    assert.equal(defaultWf.subject, "acct:send@org-b.example.jp");
    assert.equal(defaultWf.links[0]?.rel, SORANE_SEND_WEBFINGER_REL);
    assert.equal(defaultWf.links[0]?.href, "https://org-b.example.jp/.well-known/sorane-send.json");

    const customWf = buildSoraneSendWebFinger({
      baseUrl: "https://org-b.example.jp",
      acct: "intake@org-b.example.jp",
      did: orgDid,
    });
    assert.equal(customWf.subject, "acct:intake@org-b.example.jp");

    assert.throws(
      () => buildSoraneSendWebFinger({ baseUrl: "http://org-b.example.jp", did: orgDid }),
      /https:\/\//,
    );
    assert.throws(
      () =>
        buildSoraneSendWebFinger({
          baseUrl: "https://org-b.example.jp",
          acct: "bad acct",
          did: orgDid,
        }),
      /invalid site\.send\.acct/,
    );
  });

  test("buildSecurityHeadersFile emits scoped CORS/CORP/Content-Type headers for soraneSend endpoints", () => {
    const headers = buildSecurityHeadersFile(
      { csp_profile: "strict", emit_security_headers: true },
      { sendWellKnown: { descriptor: true, webfinger: true } },
    );
    assert.match(headers, /Cross-Origin-Resource-Policy: same-origin/);
    assert.match(
      headers,
      /\/\.well-known\/sorane-send\.json\n  Content-Type: application\/json; charset=utf-8\n  Access-Control-Allow-Origin: \*\n  ! Cross-Origin-Resource-Policy\n  Cross-Origin-Resource-Policy: cross-origin/,
    );
    assert.match(
      headers,
      /\/\.well-known\/webfinger\n  Content-Type: application\/jrd\+json; charset=utf-8\n  Access-Control-Allow-Origin: \*\n  ! Cross-Origin-Resource-Policy\n  Cross-Origin-Resource-Policy: cross-origin/,
    );
  });

  test("validateSiteContent and buildSite emit .well-known/sorane-send.json, webfinger, and _headers", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-send-site-"));
    try {
      mkdirSync(join(root, "content"), { recursive: true });
      mkdirSync(join(root, "send"), { recursive: true });
      writeFileSync(
        join(root, "content", "index.md"),
        "---\ntype: index\ntitle: Org B Portal\ndescription: Official organization portal\n---\n\n## 概要\n\nOfficial portal.\n",
        "utf8",
      );
      const { descriptor, orgDid } = makeSampleDescriptor({ includeDept: true });
      writeFileSync(
        join(root, "send", "sorane-send.json"),
        JSON.stringify(descriptor, null, 2),
        "utf8",
      );

      const config = mergeConfig({
        preset: "gov",
        site: {
          title: "Org B Portal",
          description: "Official portal",
          base_url: "https://org-b.example.jp",
          lang: "ja",
          send: {
            descriptor: "send/sorane-send.json",
            acct: "intake@org-b.example.jp",
          },
        },
        build: {
          content_dir: "content",
          out_dir: "dist",
          permalink: "{{slug}}.html",
        },
      } as MergeConfigInput);

      const validation = validateSiteContent(root, config);
      assert.equal(validation.error_count, 0, JSON.stringify(validation.files));

      await runBuild({ cwd: root, config });

      const outDesc = JSON.parse(
        readFileSync(join(root, "dist", SORANE_SEND_WELL_KNOWN_PATH), "utf8"),
      );
      const outWf = JSON.parse(readFileSync(join(root, "dist", WEBFINGER_WELL_KNOWN_PATH), "utf8"));
      const outHeaders = readFileSync(join(root, "dist", "_headers"), "utf8");

      assert.equal(outDesc.did, orgDid);
      assert.equal(outDesc.departments[0].department, "intake");
      assert.equal(outWf.subject, "acct:intake@org-b.example.jp");
      assert.equal(outWf.links[0].href, "https://org-b.example.jp/.well-known/sorane-send.json");
      assert.match(outHeaders, /\/\.well-known\/sorane-send\.json/);
      assert.match(outHeaders, /\/\.well-known\/webfinger/);

      // Path traversal & symlink escape are rejected by loadAndValidateSiteSend
      const escapedCfg = mergeConfig({
        site: {
          title: "Org B",
          description: "Portal",
          base_url: "https://org-b.example.jp",
          lang: "ja",
          send: { descriptor: "../outside.json" },
        },
      } as MergeConfigInput);
      const escapedRes = loadAndValidateSiteSend(root, escapedCfg);
      assert.equal(
        escapedRes.findings.some((f) => f.severity === "error"),
        true,
      );

      const outsideFile = join(tmpdir(), `sorane-outside-${process.pid}.json`);
      writeFileSync(outsideFile, JSON.stringify(descriptor), "utf8");
      try {
        symlinkSync(outsideFile, join(root, "send", "link.json"));
        const symlinkCfg = mergeConfig({
          site: {
            title: "Org B",
            description: "Portal",
            base_url: "https://org-b.example.jp",
            lang: "ja",
            send: { descriptor: "send/link.json" },
          },
        } as MergeConfigInput);
        const symlinkRes = loadAndValidateSiteSend(root, symlinkCfg);
        assert.match(symlinkRes.findings[0]?.message ?? "", /symlink escapes/);
      } finally {
        rmSync(outsideFile, { force: true });
      }

      // Disabled config is a no-op
      assert.equal(resolveSiteSendConfig(undefined).enabled, false);
      assert.equal(
        resolveSiteSendConfig({ enabled: false, descriptor: "send/sorane-send.json" }).enabled,
        false,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("site.contact.form.transport='sorane-send' builds E2EE contact page, hashed bundle, and scoped relay CSP", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-send-contact-"));
    try {
      mkdirSync(join(root, "content"), { recursive: true });
      mkdirSync(join(root, "send"), { recursive: true });
      writeFileSync(
        join(root, "content", "index.md"),
        "---\ntype: index\ntitle: Org B Portal\ndescription: Official organization portal\n---\n\n## 概要\n\nOfficial portal.\n",
        "utf8",
      );
      writeFileSync(
        join(root, "content", "contact.md"),
        "---\ntype: article\ntitle: お問い合わせ\ndescription: 暗号化お問い合わせ窓口\ntimestamp: 2026-12-23T00:00:00Z\n---\n\n## お問い合わせ\n\n以下のフォームから暗号化して送信できます。\n",
        "utf8",
      );
      const { descriptor, orgDid, orgKeyHash, deptDid, deptKeyHash } = makeSampleDescriptor({
        includeDept: true,
      });
      writeFileSync(
        join(root, "send", "sorane-send.json"),
        JSON.stringify(descriptor, null, 2),
        "utf8",
      );

      const deptConfig = mergeConfig({
        preset: "gov",
        site: {
          title: "Org B Portal",
          description: "Official portal",
          base_url: "https://org-b.example.jp",
          lang: "ja",
          send: {
            descriptor: "send/sorane-send.json",
          },
          contact: {
            page: "contact.html",
            form: {
              enabled: true,
              transport: "sorane-send",
              department: "intake",
              allow_attachments: true,
            },
          },
        },
        build: {
          content_dir: "content",
          out_dir: "dist",
          permalink: "{{slug}}.html",
        },
      } as MergeConfigInput);

      const validation = validateSiteContent(root, deptConfig);
      assert.equal(validation.ok, true, JSON.stringify(validation.files));

      await runBuild({ cwd: root, config: deptConfig, clean: true });

      const contactHtml = readFileSync(join(root, "dist", "contact.html"), "utf8");
      const { fileName: expectedBundleFile } = loadContactSendScript();
      assert.match(contactHtml, /data-sorane-contact-transport="sorane-send"/);
      assert.match(contactHtml, /data-send-domain="org-b\.example\.jp"/);
      assert.ok(contactHtml.includes(`data-send-key-hash="${deptKeyHash}"`));
      assert.ok(contactHtml.includes(`data-send-did="${deptDid}"`));
      assert.ok(
        contactHtml.includes('data-send-relay="https://intake.org-b.example.jp/api/delivery/v1"'),
      );
      assert.match(contactHtml, /data-send-department="intake"/);
      assert.match(contactHtml, /総務受付/);
      assert.match(contactHtml, /<input name="attachment" type="file"/);
      assert.match(contactHtml, /data-sorane-contact-receipt/);
      assert.match(
        contactHtml,
        new RegExp(
          `<script type="module" src="\\.\\/assets\\/${expectedBundleFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" integrity="sha384-[A-Za-z0-9+/=]+" crossorigin="anonymous"><\\/script>`,
        ),
      );
      assert.equal(existsSync(join(root, "dist", "assets", expectedBundleFile)), true);
      assert.equal(existsSync(join(root, "dist", "assets", CONTACT_SCRIPT_FILE)), false);

      const bundleCode = readFileSync(join(root, "dist", "assets", expectedBundleFile), "utf8");
      assert.match(bundleCode, /attachSoraneSendContactForms/);

      const headers = readFileSync(join(root, "dist", "_headers"), "utf8");
      // Global CSP stays strict connect-src 'self'
      assert.match(headers, /\/\*\n[\s\S]*?Content-Security-Policy:[^\n]*connect-src 'self';/);
      // Scoped /contact.html and /contact CSP pin only the department relay origin, with zero unsafe-inline / unsafe-eval
      assert.match(
        headers,
        /\/contact\.html\n  ! Content-Security-Policy\n  Content-Security-Policy:[^\n]*script-src 'self';[^\n]*connect-src 'self' https:\/\/intake\.org-b\.example\.jp;/,
      );
      assert.match(
        headers,
        /\/contact\n  ! Content-Security-Policy\n  Content-Security-Policy:[^\n]*connect-src 'self' https:\/\/intake\.org-b\.example\.jp;/,
      );
      assert.doesNotMatch(headers, /unsafe-inline|unsafe-eval/);

      // Org-level target (without department or attachments)
      const orgConfig = mergeConfig({
        preset: "gov",
        site: {
          title: "Org B Portal",
          description: "Official portal",
          base_url: "https://org-b.example.jp",
          lang: "ja",
          send: { descriptor: "send/sorane-send.json" },
          contact: {
            page: "contact.html",
            form: {
              enabled: true,
              transport: "sorane-send",
            },
          },
        },
        build: { content_dir: "content", out_dir: "dist-org", permalink: "{{slug}}.html" },
      } as MergeConfigInput);
      await runBuild({ cwd: root, config: orgConfig, clean: true });
      const orgHtml = readFileSync(join(root, "dist-org", "contact.html"), "utf8");
      assert.ok(orgHtml.includes(`data-send-key-hash="${orgKeyHash}"`));
      assert.ok(orgHtml.includes(`data-send-did="${orgDid}"`));
      assert.ok(
        orgHtml.includes('data-send-relay="https://relay.org-b.example.jp/api/delivery/v1"'),
      );
      assert.doesNotMatch(orgHtml, /data-send-department=/);
      assert.doesNotMatch(orgHtml, /name="attachment"/);

      // Fail-closed validation: sorane-send without site.send
      const missingSendCfg = mergeConfig({
        site: {
          title: "Org B",
          description: "Portal",
          base_url: "https://org-b.example.jp",
          lang: "ja",
          contact: {
            page: "contact.html",
            form: { enabled: true, transport: "sorane-send" },
          },
        },
        build: { content_dir: "content", out_dir: "dist-err", permalink: "{{slug}}.html" },
      } as MergeConfigInput);
      const missingSendReport = validateSiteContent(root, missingSendCfg);
      assert.equal(missingSendReport.ok, false);
      assert.match(JSON.stringify(missingSendReport.files), /requires site\.send/);

      // Fail-closed validation: unknown department
      const badDeptCfg = mergeConfig({
        site: {
          title: "Org B",
          description: "Portal",
          base_url: "https://org-b.example.jp",
          lang: "ja",
          send: { descriptor: "send/sorane-send.json" },
          contact: {
            page: "contact.html",
            form: { enabled: true, transport: "sorane-send", department: "unknown-dept" },
          },
        },
        build: { content_dir: "content", out_dir: "dist-err", permalink: "{{slug}}.html" },
      } as MergeConfigInput);
      const badDeptReport = validateSiteContent(root, badDeptCfg);
      assert.equal(badDeptReport.ok, false);
      assert.match(JSON.stringify(badDeptReport.files), /contact_send_unknown_department/);

      // Native transport remains default and backwards-compatible
      const nativeContact = resolveContact({
        site: {
          title: "Org B",
          description: "Portal",
          base_url: "https://org-b.example.jp",
          lang: "ja",
          contact: { page: "contact.html", form: { enabled: true } },
        },
      });
      assert.equal(nativeContact?.transport, "native");
      assert.equal(nativeContact?.endpoint, "/_contact");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
