import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign as cryptoSign, type KeyObject } from "node:crypto";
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
import { createPagesMiddleware } from "../packages/core/src/pages-adapter.ts";
import {
  SORANE_PORTAL_POINTER_SCHEMA,
  SORANE_PORTAL_WELL_KNOWN_PATH,
  SORANE_SEND_WELL_KNOWN_SCHEMA,
  computeDidJwkKeyHash,
  loadAndValidateSiteSend,
  validateSoranePortalPointer,
  type SoranePortalPointerV1,
} from "../packages/core/src/web/sorane-send.ts";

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

function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonValue);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = sortJsonValue(v);
    }
    return out;
  }
  return value;
}

function makeEs256CoseSign1(
  payloadObj: Record<string, unknown>,
  privateKey: KeyObject,
  sortKeys = true,
): string {
  const protectedBytes = new Uint8Array([0xa1, 0x01, 0x26]); // {1: -7} (ES256)
  const unprotected = new Uint8Array([0xa0]); // {}
  const normalized = sortKeys ? sortJsonValue(payloadObj) : payloadObj;
  const payloadBytes = new TextEncoder().encode(JSON.stringify(normalized));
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
  const sigBytes = new Uint8Array(
    cryptoSign("sha256", Buffer.from(sigStructure), { key: privateKey, dsaEncoding: "ieee-p1363" }),
  );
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
  return Buffer.from(concatBytes(new Uint8Array([0xd2]), body)).toString("base64url");
}

function makeDidJwk(jwk: Record<string, string>): string {
  return `did:jwk:${Buffer.from(JSON.stringify(jwk), "utf8").toString("base64url")}`;
}

function makePortalId(ownerHex: string, seed = "portal-token-v1"): string {
  const ownerBytes = Buffer.from(ownerHex, "hex");
  const digest = createHash("sha256").update(seed, "utf8").digest();
  return Buffer.concat([ownerBytes, digest]).toString("base64url");
}

function makeEs256Identity() {
  const pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = pair.publicKey.export({ format: "jwk" }) as {
    crv: string;
    kty: string;
    x: string;
    y: string;
  };
  const did = makeDidJwk({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });
  const keyHash = computeDidJwkKeyHash(did);
  return { pair, did, keyHash };
}

function makeSamplePortalPointer(
  identity: ReturnType<typeof makeEs256Identity>,
  overrides: Partial<Omit<SoranePortalPointerV1, "proof">> = {},
): SoranePortalPointerV1 {
  const body: Omit<SoranePortalPointerV1, "proof"> = {
    schema: SORANE_PORTAL_POINTER_SCHEMA,
    organizer_did: identity.did,
    seq: 2,
    portal_id: makePortalId(identity.keyHash, `portal-seq-${overrides.seq ?? 2}`),
    okfc_url: "https://city.example.jp/okf/site.okfc",
    okfc_sha256: "a".repeat(64),
    updated_at: 1798600000,
    ...overrides,
  };
  const proof = makeEs256CoseSign1(body as Record<string, unknown>, identity.pair.privateKey);
  return { ...body, proof };
}

describe("sorane-portal pointer validation and site emission", () => {
  test("validates authentic ES256 COSE_Sign1 sorane.procedure.portal.pointer.v1", () => {
    const id = makeEs256Identity();
    const pointer = makeSamplePortalPointer(id);
    const verified = validateSoranePortalPointer(pointer, {
      minSeq: 2,
      expectedOrganizerDid: id.did,
    });
    assert.equal(verified.schema, SORANE_PORTAL_POINTER_SCHEMA);
    assert.equal(verified.seq, 2);
    assert.equal(verified.portal_id, pointer.portal_id);
    assert.equal(verified.okfc_sha256, "a".repeat(64));
  });

  test("rejects tampered signature, owner mismatch, rollback, unsafe okfc_url, missing okfc_sha256, unknown keys, and DID mismatch", () => {
    const id = makeEs256Identity();
    const other = makeEs256Identity();
    const pointer = makeSamplePortalPointer(id);

    // Tampered proof byte
    const tamperedProof = `${pointer.proof.slice(0, -2)}${pointer.proof.endsWith("AA") ? "BB" : "AA"}`;
    assert.throws(
      () => validateSoranePortalPointer({ ...pointer, proof: tamperedProof }),
      /signature|COSE_Sign1|payload/i,
    );

    // Mismatched portal_id owner hash
    const wrongPortalId = makePortalId(other.keyHash, "other-portal");
    const wrongOwnerBody = {
      schema: SORANE_PORTAL_POINTER_SCHEMA,
      organizer_did: id.did,
      seq: 1,
      portal_id: wrongPortalId,
      updated_at: 1798600000,
    };
    const wrongOwnerPointer = {
      ...wrongOwnerBody,
      proof: makeEs256CoseSign1(wrongOwnerBody, id.pair.privateKey),
    };
    assert.throws(() => validateSoranePortalPointer(wrongOwnerPointer), /owner hash/i);

    // Rollback (seq < minSeq)
    assert.throws(() => validateSoranePortalPointer(pointer, { minSeq: 3 }), /rollback/i);

    // Non-HTTPS okfc_url
    const httpBody = {
      schema: SORANE_PORTAL_POINTER_SCHEMA,
      organizer_did: id.did,
      seq: 1,
      portal_id: makePortalId(id.keyHash),
      okfc_url: "http://city.example.jp/okf/site.okfc",
      okfc_sha256: "b".repeat(64),
      updated_at: 1798600000,
    };
    assert.throws(
      () =>
        validateSoranePortalPointer({
          ...httpBody,
          proof: makeEs256CoseSign1(httpBody, id.pair.privateKey),
        }),
      /okfc_url/i,
    );

    // Missing okfc_sha256 when okfc_url is set
    const noShaBody = {
      schema: SORANE_PORTAL_POINTER_SCHEMA,
      organizer_did: id.did,
      seq: 1,
      portal_id: makePortalId(id.keyHash),
      okfc_url: "https://city.example.jp/okf/site.okfc",
      updated_at: 1798600000,
    };
    assert.throws(
      () =>
        validateSoranePortalPointer({
          ...noShaBody,
          proof: makeEs256CoseSign1(noShaBody, id.pair.privateKey),
        }),
      /okfc_sha256/i,
    );

    // Unknown field
    assert.throws(
      () => validateSoranePortalPointer({ ...pointer, extra_field: true }),
      /unknown field/i,
    );

    // Organizer DID mismatch vs site.send.descriptor
    assert.throws(
      () => validateSoranePortalPointer(pointer, { expectedOrganizerDid: other.did }),
      /does not match site\.send\.descriptor/i,
    );
  });

  test("loadAndValidateSiteSend enforces symlink escape protection and descriptor DID matching", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-portal-link-"));
    const outside = mkdtempSync(join(tmpdir(), "sorane-portal-out-"));
    t.after(() => {
      rmSync(dir, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    });

    const id = makeEs256Identity();
    const pointer = makeSamplePortalPointer(id, { seq: 1 });
    writeFileSync(join(outside, "sorane-portal.json"), JSON.stringify(pointer), "utf8");
    mkdirSync(join(dir, "static", ".well-known"), { recursive: true });
    symlinkSync(
      join(outside, "sorane-portal.json"),
      join(dir, "static", ".well-known", "sorane-portal.json"),
    );

    const config = mergeConfig({
      site: {
        title: "Model City",
        base_url: "https://city.example.jp",
        send: {
          portal_pointer: "static/.well-known/sorane-portal.json",
        },
      },
    } as MergeConfigInput);

    const escaped = loadAndValidateSiteSend(dir, config);
    assert.ok(escaped.findings.some((f) => /symlink escapes/i.test(f.message)));

    // Descriptor DID mismatch check using a different ES256 descriptor vs pointer
    const otherId = makeEs256Identity();
    const unsignedDesc = {
      schema: SORANE_SEND_WELL_KNOWN_SCHEMA,
      did: otherId.did,
      key_hash: otherId.keyHash,
    };
    const desc = {
      ...unsignedDesc,
      proof: makeEs256CoseSign1(unsignedDesc, otherId.pair.privateKey, false),
    };
    writeFileSync(
      join(dir, "static", ".well-known", "sorane-send.json"),
      JSON.stringify(desc),
      "utf8",
    );
    rmSync(join(dir, "static", ".well-known", "sorane-portal.json"));
    writeFileSync(
      join(dir, "static", ".well-known", "sorane-portal.json"),
      JSON.stringify(pointer),
      "utf8",
    );

    const mismatchConfig = mergeConfig({
      site: {
        title: "Model City",
        base_url: "https://city.example.jp",
        send: {
          descriptor: "static/.well-known/sorane-send.json",
          portal_pointer: "static/.well-known/sorane-portal.json",
        },
      },
    } as MergeConfigInput);
    const mismatched = loadAndValidateSiteSend(dir, mismatchConfig);
    assert.ok(
      mismatched.findings.some((f) => /does not match site\.send\.descriptor/i.test(f.message)),
    );
  });

  test("runBuild emits .well-known/sorane-portal.json, data/faq.json, and cross-origin CORS/CORP _headers", async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-portal-build-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    const id = makeEs256Identity();
    const pointer = makeSamplePortalPointer(id, { seq: 3 });

    mkdirSync(join(dir, "content", "faq"), { recursive: true });
    mkdirSync(join(dir, "static", ".well-known"), { recursive: true });
    writeFileSync(
      join(dir, "content", "index.md"),
      "---\ntype: index\ntitle: Model City\ndescription: Model City Portal\n---\n\n## 概要\n\nModel City portal.\n",
      "utf8",
    );
    writeFileSync(
      join(dir, "content", "faq", "child-allowance.md"),
      '---\ntype: faq\ntitle: 児童手当の添付書類について\nprofile: sorane-okf/0.3\nupdated: "2026-12-30"\n---\n\n## 別居監護申立書は XML で提出できますか？ {#xml}\n\nはい、無損失 XML として提出できます。\n',
      "utf8",
    );
    writeFileSync(
      join(dir, "static", ".well-known", "sorane-portal.json"),
      JSON.stringify(pointer, null, 2),
      "utf8",
    );

    await runBuild({
      cwd: dir,
      config: mergeConfig({
        preset: "gov",
        site: {
          title: "Model City",
          description: "Model City official portal",
          base_url: "https://city.example.jp",
          lang: "ja",
          send: {
            portal_pointer: "static/.well-known/sorane-portal.json",
            portal_min_seq: 3,
          },
        },
        build: {
          content_dir: "content",
          out_dir: "dist",
          permalink: "{{slug}}.html",
          outputs: {
            faq_data: true,
            okfc: true,
          },
        },
      } as MergeConfigInput),
    });

    const outPointerPath = join(dir, "dist", SORANE_PORTAL_WELL_KNOWN_PATH);
    assert.equal(existsSync(outPointerPath), true);
    const outPointer = JSON.parse(readFileSync(outPointerPath, "utf8"));
    assert.equal(outPointer.seq, 3);
    assert.equal(outPointer.portal_id, pointer.portal_id);
    assert.equal(existsSync(join(dir, "dist", "data", "faq.json")), true);

    const headers = readFileSync(join(dir, "dist", "_headers"), "utf8");
    assert.match(
      headers,
      /\/\.well-known\/sorane-portal\.json[\s\S]*Access-Control-Allow-Origin: \*/,
    );
    assert.match(
      headers,
      /\/\.well-known\/sorane-portal\.json[\s\S]*Cross-Origin-Resource-Policy: cross-origin/,
    );
    assert.match(headers, /\/data\/faq\.json[\s\S]*Access-Control-Allow-Origin: \*/);
    assert.match(headers, /\/data\/faq\.json[\s\S]*Cross-Origin-Resource-Policy: cross-origin/);
    if (existsSync(join(dir, "dist", "okf", "site.okfc"))) {
      assert.match(headers, /\/okf\/site\.okfc[\s\S]*Access-Control-Allow-Origin: \*/);
      assert.match(headers, /\/okf\/site\.okfc[\s\S]*Cross-Origin-Resource-Policy: cross-origin/);
    }
  });

  test("pages-adapter serves .well-known/sorane-portal.json as JSON and discovers it via MCP", async () => {
    const id = makeEs256Identity();
    const pointer = makeSamplePortalPointer(id, { seq: 1 });
    const adapter = createPagesMiddleware();
    const assetFetch = async (input: Request | string | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname === "/.well-known/sorane-portal.json") {
        return new Response(JSON.stringify(pointer), {
          status: 200,
          headers: { "content-type": "application/json; charset=utf-8" },
        });
      }
      return new Response("Not found", { status: 404 });
    };
    const res = await adapter({
      request: new Request("https://city.example.jp/.well-known/sorane-portal.json"),
      env: { ASSETS: { fetch: assetFetch } },
      next: () => assetFetch("https://city.example.jp/.well-known/sorane-portal.json"),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as SoranePortalPointerV1;
    assert.equal(body.portal_id, pointer.portal_id);

    const mcpRes = await adapter({
      request: new Request("https://city.example.jp/_mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "resources/list" }),
      }),
      env: { ASSETS: { fetch: assetFetch } },
      next: async () => new Response("Not found", { status: 404 }),
    });
    assert.equal(mcpRes.status, 200);
    const mcpJson = (await mcpRes.json()) as { result: { resources: Array<{ uri: string }> } };
    assert.ok(
      mcpJson.result.resources.some((r) => r.uri.endsWith("/.well-known/sorane-portal.json")),
    );
  });
});
