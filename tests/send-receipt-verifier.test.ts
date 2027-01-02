import assert from "node:assert/strict";
import { generateKeyPairSync, sign as cryptoSign, type KeyObject } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runBuild } from "../packages/core/src/build/build.ts";
import { mergeConfig, type MergeConfigInput } from "../packages/core/src/config/config.ts";
import {
  SORANE_SEND_WELL_KNOWN_SCHEMA,
  computeDidJwkKeyHash,
} from "../packages/core/src/web/sorane-send.ts";
import { validateSiteContent } from "../packages/core/src/validate/validate-site.ts";
import {
  SEND_RECEIPT_VERIFIER_ASSETS_SUBDIR,
  buildSendReceiptVerifierHead,
  buildSendReceiptVerifierMount,
  isSendReceiptVerifierView,
} from "../packages/core/src/viewer/send-receipt-verifier.ts";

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
): string {
  const protectedBytes = new Uint8Array([0xa1, 0x01, 0x38, 0x30]);
  const unprotected = new Uint8Array([0xa0]);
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
  const full = concatBytes(
    new Uint8Array([0xd2, 0x84]),
    encodeCborUint(2, protectedBytes.length),
    protectedBytes,
    unprotected,
    encodeCborUint(2, payloadBytes.length),
    payloadBytes,
    encodeCborUint(2, sigBytes.length),
    sigBytes,
  );
  return Buffer.from(full).toString("base64url");
}

function makeSampleDescriptor() {
  const { publicKey, privateKey } = generateKeyPairSync("ml-dsa-65");
  const pubJwk = publicKey.export({ format: "jwk" }) as { alg: string; kty: string; pub: string };
  const orgDid = `did:jwk:${Buffer.from(
    JSON.stringify({ alg: pubJwk.alg, kty: pubJwk.kty, pub: pubJwk.pub }),
    "utf8",
  ).toString("base64url")}`;
  const orgKeyHash = computeDidJwkKeyHash(orgDid);
  const unsigned = {
    schema: SORANE_SEND_WELL_KNOWN_SCHEMA as typeof SORANE_SEND_WELL_KNOWN_SCHEMA,
    did: orgDid,
    key_hash: orgKeyHash,
    relays: [
      {
        priority: 1,
        url: "https://relay.org-c.example.jp/api/delivery/v1",
        provider: "cloudflare",
      },
    ],
  };
  return {
    orgDid,
    orgKeyHash,
    descriptor: { ...unsigned, proof: makeSignedMlDsa65CoseSign1(unsigned, privateKey) },
  };
}

describe("view: send-receipt-verifier", () => {
  test("helper functions detect view, emit accessible mount HTML, and strict-CSP head tags", () => {
    assert.equal(isSendReceiptVerifierView({ view: "send-receipt-verifier" }), true);
    assert.equal(isSendReceiptVerifierView({ view: "gov-xml-viewer" }), false);

    const mountJa = buildSendReceiptVerifierMount("./", {
      lang: "ja",
      siteTitle: "Org C Portal",
      sendDid: "did:jwk:sample",
      sendKeyHash: "a".repeat(64),
    });
    assert.match(mountJa, /data-sorane-send-receipt-verifier="true"/);
    assert.match(mountJa, /data-lang="ja"/);
    assert.match(mountJa, /data-send-did="did:jwk:sample"/);
    assert.match(mountJa, /data-send-key-hash="a{64}"/);
    assert.match(mountJa, /data-srv-receipt-input/);
    assert.match(mountJa, /data-srv-doc-input/);
    assert.match(mountJa, /gov-pqc-2027/);

    const mountEn = buildSendReceiptVerifierMount("../", { lang: "en" });
    assert.match(mountEn, /data-lang="en"/);
    assert.match(mountEn, /100% offline in-browser verification/);
    assert.doesNotMatch(mountEn, /data-send-did=/);

    const head = buildSendReceiptVerifierHead("./");
    assert.equal(head.length, 2);
    assert.match(head[0]!, /send-receipt-verifier\.css/);
    assert.match(head[1]!, /type="module".*send-receipt-verifier\.mjs/);
  });

  test("runBuild emits send-receipt-verifier page, pins site.send DID, keeps strict CSP, and cross-links contact page", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-send-verifier-"));
    try {
      mkdirSync(join(root, "content"), { recursive: true });
      mkdirSync(join(root, "send"), { recursive: true });
      writeFileSync(
        join(root, "content", "index.md"),
        "---\ntype: index\ntitle: Org C Portal\ndescription: Official organization portal\n---\n\n## 概要\n\nPortal.\n",
        "utf8",
      );
      writeFileSync(
        join(root, "content", "contact.md"),
        "---\ntype: article\ntitle: お問い合わせ\ndescription: 暗号化お問い合わせ窓口\ntimestamp: 2026-12-23T00:00:00Z\n---\n\n## お問い合わせ\n\n耐量子暗号で送信します。\n",
        "utf8",
      );
      writeFileSync(
        join(root, "content", "verify.md"),
        "---\ntype: article\nview: send-receipt-verifier\ntitle: 受領証オフライン検証\ndescription: 3層 PQC 受領証と L1 受付証明をブラウザ内で検証\ntimestamp: 2026-12-23T00:00:00Z\n---\n\n## 使い方\n\n受領証 JSON をドロップしてください。\n",
        "utf8",
      );

      const { descriptor, orgDid, orgKeyHash } = makeSampleDescriptor();
      writeFileSync(
        join(root, "send", "sorane-send.json"),
        JSON.stringify(descriptor, null, 2),
        "utf8",
      );

      const config = mergeConfig({
        preset: "gov",
        site: {
          title: "Org C Portal",
          description: "Official portal",
          base_url: "https://org-c.example.jp",
          lang: "ja",
          send: { descriptor: "send/sorane-send.json" },
          contact: {
            page: "contact.html",
            form: { enabled: true, transport: "sorane-send" },
          },
        },
        build: { content_dir: "content", out_dir: "dist", permalink: "{{slug}}.html" },
      } as MergeConfigInput);

      const validation = validateSiteContent(root, config);
      assert.equal(validation.ok, true, JSON.stringify(validation.files));

      await runBuild({ cwd: root, config, clean: true });

      const verifyHtml = readFileSync(join(root, "dist", "verify.html"), "utf8");
      assert.match(verifyHtml, /data-sorane-send-receipt-verifier="true"/);
      assert.ok(verifyHtml.includes(`data-send-did="${orgDid}"`));
      assert.ok(verifyHtml.includes(`data-send-key-hash="${orgKeyHash}"`));
      assert.match(
        verifyHtml,
        /assets\/send-receipt-verifier\/send-receipt-verifier\.css" integrity="sha384-[A-Za-z0-9+/]{64}" crossorigin="anonymous"/,
      );
      assert.match(
        verifyHtml,
        /<script type="module" src="\.\/assets\/send-receipt-verifier\/send-receipt-verifier\.mjs" integrity="sha384-[A-Za-z0-9+/]{64}" crossorigin="anonymous"><\/script>/,
      );
      assert.match(verifyHtml, /受領証 JSON をドロップしてください/);

      // Assets emitted with viewer-manifest.json and contain attachSendReceiptVerifiers
      const assetDir = join(root, "dist", SEND_RECEIPT_VERIFIER_ASSETS_SUBDIR);
      assert.equal(existsSync(join(assetDir, "send-receipt-verifier.mjs")), true);
      assert.equal(existsSync(join(assetDir, "send-receipt-verifier.css")), true);
      assert.equal(existsSync(join(assetDir, "viewer-manifest.json")), true);
      assert.match(
        readFileSync(join(assetDir, "send-receipt-verifier.mjs"), "utf8"),
        /attachSendReceiptVerifiers/,
      );

      // Contact page automatically cross-links to verify.html
      const contactHtml = readFileSync(join(root, "dist", "contact.html"), "utf8");
      assert.ok(contactHtml.includes('href="./verify.html"'));

      // Verifier page requires NO CSP relaxation (remains under strict global connect-src 'self', zero unsafe-inline/eval)
      const headers = readFileSync(join(root, "dist", "_headers"), "utf8");
      assert.doesNotMatch(headers, /\/verify\.html/);
      assert.doesNotMatch(headers, /unsafe-inline|unsafe-eval|wasm-unsafe-eval/);

      // Standalone verifier without site.send also works cleanly
      const standaloneCfg = mergeConfig({
        preset: "gov",
        site: {
          title: "Generic Verifier",
          description: "Offline verifier",
          base_url: "https://verify.example.jp",
          lang: "ja",
        },
        build: { content_dir: "content", out_dir: "dist-standalone", permalink: "{{slug}}.html" },
      } as MergeConfigInput);
      await runBuild({ cwd: root, config: standaloneCfg, clean: true });
      const standaloneHtml = readFileSync(join(root, "dist-standalone", "verify.html"), "utf8");
      assert.match(standaloneHtml, /data-sorane-send-receipt-verifier="true"/);
      assert.doesNotMatch(standaloneHtml, /data-send-did=/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
