import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createRevocationProxyHandler,
  createTsaProxyHandler,
  handleZeroTrustProxyRequest,
  hasRevocationProxyConfig,
  hasTsaProxyConfig,
  validateUpstreamUrl,
} from "../packages/public-worker/src/revocation-proxy.ts";

const CERT_HASH_A = "a".repeat(64);
const CERT_HASH_B = "b".repeat(64);

test("zero-trust proxy stays disabled (returns null) when allowlists are unconfigured", async () => {
  assert.equal(hasRevocationProxyConfig({}), false);
  assert.equal(hasTsaProxyConfig({}), false);
  const res1 = await handleZeroTrustProxyRequest(
    new Request("https://sorane.dev/api/revocation", { method: "POST", body: "{}" }),
    {},
  );
  const res2 = await handleZeroTrustProxyRequest(
    new Request("https://sorane.dev/api/tsa", { method: "POST", body: "{}" }),
    {},
  );
  assert.equal(res1, null);
  assert.equal(res2, null);
});

test("revocation proxy routes pinned CRLs, allowlisted OCSP/AIA, and blocks unallowlisted IDs", async () => {
  const seenUrls: string[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    seenUrls.push(url);
    assert.equal(init?.redirect, "error");
    if (url === "https://ca.example.go.jp/a.crl") {
      return new Response(new Uint8Array([0x30, 0x03, 0x01, 0x01, 0x01]), { status: 200 });
    }
    if (url === "https://ocsp.example.go.jp/responder") {
      assert.equal(init?.method, "POST");
      return new Response(new Uint8Array([0x30, 0x02, 0x0a, 0x00]), { status: 200 });
    }
    if (url === "https://ca.example.go.jp/subca.cer") {
      return new Response(new Uint8Array([0x30, 0x01, 0x00]), { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  };

  const handler = createRevocationProxyHandler({
    crlUrls: ["https://ca.example.go.jp/default.crl"],
    crlUrlsByCertHash: { [CERT_HASH_A]: "https://ca.example.go.jp/a.crl" },
    ocspResponders: { "gpki-ocsp": "https://ocsp.example.go.jp/responder" },
    aiaIssuers: { "gpki-subca": "https://ca.example.go.jp/subca.cer" },
    fetcher: fakeFetch,
    now: () => new Date("2026-12-27T00:00:00.000Z"),
  });

  const res = await handler(
    new Request("https://sorane.dev/api/revocation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        certificates_sha256: [CERT_HASH_A, "not-a-hash"],
        ocsp_requests: [
          {
            responder_id: "gpki-ocsp",
            request_der_base64: Buffer.from([1, 2, 3]).toString("base64"),
          },
          {
            responder_id: "https://evil.example/ssrf",
            request_der_base64: Buffer.from([1, 2, 3]).toString("base64"),
          },
        ],
        aia_issuers: ["gpki-subca", "../escape"],
      }),
    }),
  );

  assert.equal(res.status, 200);
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("Referrer-Policy"), "no-referrer");
  const body = (await res.json()) as {
    crls: string[];
    ocsp_responses: string[];
    intermediates: string[];
    server_time: { unix_seconds: number; iso8601: string };
  };
  assert.equal(body.crls.length, 1);
  assert.equal(body.ocsp_responses.length, 1);
  assert.equal(body.intermediates.length, 1);
  assert.equal(body.server_time.iso8601, "2026-12-27T00:00:00.000Z");
  assert.deepEqual(seenUrls, [
    "https://ca.example.go.jp/a.crl",
    "https://ocsp.example.go.jp/responder",
    "https://ca.example.go.jp/subca.cer",
  ]);

  // Fallback to default CRL list when cert hash has no pinned entry
  seenUrls.length = 0;
  const fallbackRes = await handler(
    new Request("https://sorane.dev/api/revocation", {
      method: "POST",
      body: JSON.stringify({ certificates_sha256: [CERT_HASH_B] }),
    }),
  );
  assert.equal(fallbackRes.status, 200);
  assert.deepEqual(seenUrls, ["https://ca.example.go.jp/default.crl"]);

  // Method not allowed & invalid JSON
  const getRes = await handler(new Request("https://sorane.dev/api/revocation", { method: "GET" }));
  assert.equal(getRes.status, 405);
  const badJson = await handler(
    new Request("https://sorane.dev/api/revocation", { method: "POST", body: "{" }),
  );
  assert.equal(badJson.status, 400);
});

test("TSA proxy proxies hash-only TSQ for allowlisted responders and rejects unknown IDs", async () => {
  const fakeFetch: typeof fetch = async (input, init) => {
    assert.equal(String(input), "https://tsa.example.go.jp/rfc3161");
    assert.equal(init?.redirect, "error");
    assert.equal(
      (init?.headers as Record<string, string> | undefined)?.["Content-Type"],
      "application/timestamp-query",
    );
    return new Response(new Uint8Array([0x30, 0x04, 0x02, 0x02, 0x00, 0x00]), { status: 200 });
  };

  const handler = createTsaProxyHandler({
    tsaResponders: { "jp-tsa-1": "https://tsa.example.go.jp/rfc3161" },
    fetcher: fakeFetch,
  });

  const okRes = await handler(
    new Request("https://sorane.dev/api/tsa", {
      method: "POST",
      body: JSON.stringify({
        tsa_id: "jp-tsa-1",
        tsq_der_base64: Buffer.from([0x30, 0x00]).toString("base64"),
      }),
    }),
  );
  assert.equal(okRes.status, 200);
  const okBody = (await okRes.json()) as { tsa_id: string; tsr_der_base64: string };
  assert.equal(okBody.tsa_id, "jp-tsa-1");
  assert.equal(
    okBody.tsr_der_base64,
    Buffer.from([0x30, 0x04, 0x02, 0x02, 0x00, 0x00]).toString("base64"),
  );

  const unknownRes = await handler(
    new Request("https://sorane.dev/api/tsa", {
      method: "POST",
      body: JSON.stringify({
        tsa_id: "unlisted",
        tsq_der_base64: Buffer.from([0x30, 0x00]).toString("base64"),
      }),
    }),
  );
  assert.equal(unknownRes.status, 400);

  // Env dispatch works end-to-end
  const envRes = await handleZeroTrustProxyRequest(
    new Request("https://sorane.dev/api/tsa", {
      method: "POST",
      body: JSON.stringify({
        tsa_id: "jp-tsa-1",
        tsq_der_base64: Buffer.from([0x30, 0x00]).toString("base64"),
      }),
    }),
    { TSA_RESPONDERS_JSON: JSON.stringify({ "jp-tsa-1": "https://tsa.example.go.jp/rfc3161" }) },
    { fetcher: fakeFetch },
  );
  assert.ok(envRes);
  assert.equal(envRes.status, 200);
});

test("validateUpstreamUrl rejects non-HTTP(S) schemes and embedded credentials", () => {
  assert.equal(
    validateUpstreamUrl("https://www.gpki.go.jp/jgca/jgrootca.crl"),
    "https://www.gpki.go.jp/jgca/jgrootca.crl",
  );
  assert.throws(() => validateUpstreamUrl("file:///etc/passwd"), /Disallowed upstream scheme/);
  assert.throws(() => validateUpstreamUrl("https://user:pass@example.com/a.crl"), /credentials/);
});
