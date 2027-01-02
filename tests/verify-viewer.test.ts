import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  buildViewerIntegrityManifest,
  computeSha256Hex,
  computeSha384Sri,
  signViewerManifest,
  verifyViewerDeployment,
  verifyViewerManifestSignature,
  VIEWER_SIGNATURE_SCHEMA,
  VIEWER_VERIFY_REPORT_SCHEMA,
} from "../packages/core/src/index.ts";

function makeEd25519Pair() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }) as string,
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }) as string,
  };
}

test("signViewerManifest & verifyViewerManifestSignature: Ed25519 pass, fail-closed tamper, and hybrid Ed25519 + ML-DSA-87", async () => {
  const bytesA = new TextEncoder().encode("console.log('viewer');\n");
  const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
  const built = buildViewerIntegrityManifest({
    viewerId: "@sorane/xml-viewer",
    mode: "strict-csp",
    protocolVersion: 2,
    wasmFile: "sorane_xml_bg.wasm",
    files: {
      "viewer.mjs": bytesA,
      "sorane_xml_bg.wasm": wasmBytes,
    },
  });
  const manifestBytes = new TextEncoder().encode(built.json);
  const trusted = makeEd25519Pair();
  const attacker = makeEd25519Pair();

  // 1. Valid Ed25519 detached signature verifies against pinned public key
  const envelope = await signViewerManifest(manifestBytes, [
    { alg: "Ed25519", keyId: "sorane-release-2026", privateKeyPem: trusted.privateKeyPem },
  ]);
  assert.equal(envelope.schema, VIEWER_SIGNATURE_SCHEMA);
  const ok = await verifyViewerManifestSignature(manifestBytes, envelope, [
    { alg: "Ed25519", keyId: "sorane-release-2026", publicKey: trusted.publicKeyPem },
  ]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.verifiedSignatures, [{ alg: "Ed25519", keyId: "sorane-release-2026" }]);

  // 2. 1-byte manifest tamper fails closed
  const tamperedManifest = new Uint8Array(manifestBytes);
  tamperedManifest[tamperedManifest.length - 1] ^= 0x01;
  const tamperedRes = await verifyViewerManifestSignature(tamperedManifest, envelope, [
    { alg: "Ed25519", publicKey: trusted.publicKeyPem },
  ]);
  assert.equal(tamperedRes.ok, false);
  assert.ok(tamperedRes.errors.some((e) => /mismatch/.test(e)));

  // 3. Unpinned attacker key fails closed even with self-consistent signature
  const attackerEnv = await signViewerManifest(manifestBytes, [
    { alg: "Ed25519", keyId: "sorane-release-2026", privateKeyPem: attacker.privateKeyPem },
  ]);
  const unpinnedRes = await verifyViewerManifestSignature(manifestBytes, attackerEnv, [
    { alg: "Ed25519", publicKey: trusted.publicKeyPem },
  ]);
  assert.equal(unpinnedRes.ok, false);
  assert.ok(unpinnedRes.errors.some((e) => /matched any pinned trusted public key/.test(e)));

  // 4. Hybrid Ed25519 + ML-DSA-87 envelope with custom verifier and requireAllAlgorithms
  const syntheticPqcPub = Buffer.from("synthetic-mldsa87-spki-public-key-v1").toString("base64");
  const syntheticPqcSecret = "synthetic-mldsa87-test-secret";
  const hybridEnv = await signViewerManifest(manifestBytes, [
    { alg: "Ed25519", keyId: "release-ed25519", privateKeyPem: trusted.privateKeyPem },
    {
      alg: "ML-DSA-87",
      keyId: "release-mldsa87",
      publicKey: syntheticPqcPub,
      sign: (payload) =>
        new Uint8Array(createHmac("sha384", syntheticPqcSecret).update(payload).digest()),
    },
  ]);
  const customVerify = (alg: string, payload: Uint8Array, sig: Uint8Array) => {
    if (alg !== "ML-DSA-87") return false;
    const expected = new Uint8Array(
      createHmac("sha384", syntheticPqcSecret).update(payload).digest(),
    );
    return expected.length === sig.length && expected.every((b, idx) => b === sig[idx]);
  };
  const hybridOk = await verifyViewerManifestSignature(
    manifestBytes,
    hybridEnv,
    [
      { alg: "Ed25519", keyId: "release-ed25519", publicKey: trusted.publicKeyPem },
      { alg: "ML-DSA-87", keyId: "release-mldsa87", publicKey: syntheticPqcPub },
    ],
    { requireAllAlgorithms: ["Ed25519", "ML-DSA-87"], customVerify },
  );
  assert.equal(hybridOk.ok, true);
  assert.equal(hybridOk.verifiedSignatures.length, 2);

  // Requiring ML-DSA-87 against an Ed25519-only envelope fails closed
  const hybridMissing = await verifyViewerManifestSignature(
    manifestBytes,
    envelope,
    [{ alg: "Ed25519", publicKey: trusted.publicKeyPem }],
    { requireAllAlgorithms: ["Ed25519", "ML-DSA-87"], customVerify },
  );
  assert.equal(hybridMissing.ok, false);
  assert.ok(hybridMissing.errors.some((e) => /ML-DSA-87/.test(e)));
});

test("verifyViewerDeployment verifies live HTTP Strict-CSP viewer, signature, pins, and fails closed on CSP or asset tamper", async () => {
  const indexBytes = new TextEncoder().encode(
    '<!doctype html><html data-wasm-integrity="sha384-test"></html>\n',
  );
  const workerBytes = new TextEncoder().encode("// strict worker\n");
  const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x2a]);
  const sumsText = `${computeSha256Hex(wasmBytes)}  sorane_xml_bg.wasm\n`;
  const sumsBytes = new TextEncoder().encode(sumsText);

  const built = buildViewerIntegrityManifest({
    viewerId: "@sorane/xml-viewer-strict",
    mode: "strict-csp",
    protocolVersion: 2,
    wasmFile: "sorane_xml_bg.wasm",
    provenance: {
      repo: "sorane-dev/xml",
      approved_sums_sha256: computeSha256Hex(sumsBytes),
    },
    files: {
      "index.html": indexBytes,
      "worker.js": workerBytes,
      "sorane_xml_bg.wasm": wasmBytes,
      "SHA256SUMS.txt": sumsBytes,
    },
  });
  const manifestBytes = new TextEncoder().encode(built.json);
  const keys = makeEd25519Pair();
  const sigEnv = await signViewerManifest(manifestBytes, [
    { alg: "Ed25519", keyId: "release-key-1", privateKeyPem: keys.privateKeyPem },
  ]);
  const sigBytes = new TextEncoder().encode(JSON.stringify(sigEnv));

  const makeMockFetch = (overrides?: { htmlCsp?: string; tamperWasm?: boolean }): typeof fetch => {
    const base = "https://sorane.example/viewer-strict/";
    const files = new Map<string, { bytes: Uint8Array; csp?: string }>([
      [`${base}site-viewer-manifest.json`, { bytes: manifestBytes }],
      [`${base}site-viewer-manifest.json.sig.json`, { bytes: sigBytes }],
      [
        `${base}index.html`,
        {
          bytes: indexBytes,
          csp:
            overrides?.htmlCsp ??
            "default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'self'",
        },
      ],
      [
        `${base}worker.js`,
        {
          bytes: workerBytes,
          csp: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'",
        },
      ],
      [
        `${base}sorane_xml_bg.wasm`,
        {
          bytes: overrides?.tamperWasm
            ? new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0xff])
            : wasmBytes,
        },
      ],
      [`${base}SHA256SUMS.txt`, { bytes: sumsBytes }],
    ]);
    return (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const entry = files.get(url);
      if (!entry) return new Response("Not Found", { status: 404 });
      const headers = new Headers();
      if (entry.csp) headers.set("Content-Security-Policy", entry.csp);
      return new Response(Buffer.from(entry.bytes), { status: 200, headers });
    }) as typeof fetch;
  };

  // 1. Clean live deployment passes everything
  const okReport = await verifyViewerDeployment({
    target: "https://sorane.example",
    expectedManifestSha384: built.sha384,
    expectedWasmSha384: computeSha384Sri(wasmBytes),
    approvedSumsSha256: computeSha256Hex(sumsBytes),
    trustedKeys: [{ alg: "Ed25519", publicKey: keys.publicKeyPem }],
    fetchImpl: makeMockFetch(),
  });
  assert.equal(okReport.schema, VIEWER_VERIFY_REPORT_SCHEMA);
  assert.equal(okReport.ok, true);
  assert.equal(okReport.signatureVerified, true);
  assert.equal(okReport.filesChecked, 4);
  assert.equal(okReport.filesFailed, 0);
  assert.equal(okReport.cspAudits.length, 2);
  assert.equal(
    okReport.cspAudits.every((c) => c.ok),
    true,
  );

  // 2. Weakened HTML CSP ('unsafe-inline' or 'wasm-unsafe-eval' on HTML) fails closed
  const badCsp = await verifyViewerDeployment({
    target: "https://sorane.example",
    trustedKeys: [{ alg: "Ed25519", publicKey: keys.publicKeyPem }],
    fetchImpl: makeMockFetch({
      htmlCsp: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'",
    }),
  });
  assert.equal(badCsp.ok, false);
  assert.ok(badCsp.errors.some((e) => /wasm-unsafe-eval/.test(e)));

  // 3. Tampered WASM binary fails closed
  const badWasm = await verifyViewerDeployment({
    target: "https://sorane.example",
    trustedKeys: [{ alg: "Ed25519", publicKey: keys.publicKeyPem }],
    fetchImpl: makeMockFetch({ tamperWasm: true }),
  });
  assert.equal(badWasm.ok, false);
  assert.equal(badWasm.filesFailed, 1);
  assert.ok(badWasm.errors.some((e) => /sorane_xml_bg\.wasm/.test(e)));
});

test("CLI `sorane verify-viewer` signs and verifies a local dist bundle and exits non-zero on tamper", () => {
  const dir = mkdtempSync(join(tmpdir(), "sorane-verify-viewer-cli-"));
  try {
    const viewerDir = join(dir, "viewer-strict");
    mkdirSync(viewerDir, { recursive: true });
    const indexBytes = new TextEncoder().encode("<!doctype html><html></html>\n");
    const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    writeFileSync(join(viewerDir, "index.html"), indexBytes);
    writeFileSync(join(viewerDir, "sorane_xml_bg.wasm"), wasmBytes);
    const built = buildViewerIntegrityManifest({
      viewerId: "@sorane/xml-viewer-strict",
      mode: "strict-csp",
      protocolVersion: 2,
      wasmFile: "sorane_xml_bg.wasm",
      files: {
        "index.html": indexBytes,
        "sorane_xml_bg.wasm": wasmBytes,
      },
    });
    const manifestPath = join(viewerDir, "site-viewer-manifest.json");
    writeFileSync(manifestPath, built.json, "utf8");

    const keys = makeEd25519Pair();
    const privPath = join(dir, "release-ed25519.priv.pem");
    const pubPath = join(dir, "release-ed25519.pub.pem");
    writeFileSync(privPath, keys.privateKeyPem, "utf8");
    writeFileSync(pubPath, keys.publicKeyPem, "utf8");

    const cliBin = resolve(import.meta.dirname, "../packages/cli/dist/main.js");
    // Sign manifest via CLI
    execFileSync(
      process.execPath,
      [
        cliBin,
        "verify-viewer",
        "--sign",
        manifestPath,
        "--sign-key",
        privPath,
        "--key-id",
        "ci-key-1",
      ],
      { encoding: "utf8" },
    );

    // Verify local dist dir via CLI --json
    const stdout = execFileSync(
      process.execPath,
      [
        cliBin,
        "verify-viewer",
        dir,
        "--expected-manifest-sha384",
        built.sha384,
        "--public-key",
        pubPath,
        "--json",
      ],
      { encoding: "utf8" },
    );
    const report = JSON.parse(stdout) as {
      ok: boolean;
      signatureVerified: boolean;
      filesChecked: number;
    };
    assert.equal(report.ok, true);
    assert.equal(report.signatureVerified, true);
    assert.equal(report.filesChecked, 2);

    // Tamper WASM and confirm CLI exits non-zero
    writeFileSync(join(viewerDir, "sorane_xml_bg.wasm"), new Uint8Array([0xde, 0xad, 0xbe, 0xef]));
    assert.throws(() => {
      execFileSync(
        process.execPath,
        [cliBin, "verify-viewer", dir, "--public-key", pubPath, "--json"],
        { encoding: "utf8", stdio: "pipe" },
      );
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("verifyViewerDeployment audits local dist/_headers Strict-CSP split (HTML vs worker.js)", async () => {
  const { buildSecurityHeadersFile } = await import("@sorane/core");
  const dir = mkdtempSync(join(tmpdir(), "sorane-verify-headers-"));
  try {
    const viewerDir = join(dir, "viewer-strict");
    mkdirSync(viewerDir, { recursive: true });
    const indexBytes = new TextEncoder().encode("<!doctype html><html></html>\n");
    const workerBytes = new TextEncoder().encode("// worker\n");
    const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    writeFileSync(join(viewerDir, "index.html"), indexBytes);
    writeFileSync(join(viewerDir, "worker.js"), workerBytes);
    writeFileSync(join(viewerDir, "sorane_xml_bg.wasm"), wasmBytes);
    const built = buildViewerIntegrityManifest({
      viewerId: "@sorane/xml-strict-viewer",
      mode: "strict-csp",
      protocolVersion: 2,
      wasmFile: "sorane_xml_bg.wasm",
      files: {
        "index.html": indexBytes,
        "worker.js": workerBytes,
        "sorane_xml_bg.wasm": wasmBytes,
      },
    });
    writeFileSync(join(viewerDir, "site-viewer-manifest.json"), built.json, "utf8");

    // 1. Valid _headers generated by buildSecurityHeadersFile passes both index.html and worker.js audits
    const validHeaders = buildSecurityHeadersFile(
      { emit_security_headers: true, csp_profile: "strict" },
      { strictViewerPaths: [{ path: "/viewer-strict/index.html", embedParentOrigin: "'self'" }] },
    );
    writeFileSync(join(dir, "_headers"), validHeaders, "utf8");
    const okReport = await verifyViewerDeployment({ target: dir });
    assert.equal(okReport.ok, true);
    assert.equal(okReport.cspAudits.length, 2);
    assert.equal(
      okReport.cspAudits.every((c) => c.ok),
      true,
    );

    // 2. Weakened _headers granting 'wasm-unsafe-eval' on HTML fails closed
    writeFileSync(
      join(dir, "_headers"),
      validHeaders.replace(
        "script-src 'self'; worker-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'",
      ),
      "utf8",
    );
    const badHtmlReport = await verifyViewerDeployment({ target: dir });
    assert.equal(badHtmlReport.ok, false);
    assert.ok(badHtmlReport.errors.some((e) => /wasm-unsafe-eval/.test(e)));

    // 3. Missing worker.js CSP rule (inheriting global /* without 'wasm-unsafe-eval') fails closed
    writeFileSync(
      join(dir, "_headers"),
      validHeaders.replace(/\/viewer-strict\/worker\.js[\s\S]*$/, ""),
      "utf8",
    );
    const badWorkerReport = await verifyViewerDeployment({ target: dir });
    assert.equal(badWorkerReport.ok, false);
    assert.ok(badWorkerReport.errors.some((e) => /Worker missing 'wasm-unsafe-eval'/.test(e)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("viewer-signature and verify-viewer fail closed on malformed envelopes, pins, paths, and CLI errors", async () => {
  const { verifyViewerManifestSignatureSync } = await import("@sorane/core");
  const { runVerifyViewerCmd } = await import("../packages/cli/src/verify-viewer-cmd.ts");
  const keys = makeEd25519Pair();
  const payloadBytes = new TextEncoder().encode(
    '{"schema":"sorane-viewer-manifest/1","files":{}}\n',
  );

  // 1. Envelope & sync verifier edge cases
  const noKeys = verifyViewerManifestSignatureSync(payloadBytes, {}, []);
  assert.equal(noKeys.ok, false);
  const nonObj = verifyViewerManifestSignatureSync(payloadBytes, null, [
    { alg: "Ed25519", publicKey: keys.publicKeyPem },
  ]);
  assert.equal(nonObj.ok, false);
  const badSchema = verifyViewerManifestSignatureSync(
    payloadBytes,
    { schema: "wrong/1", manifest_schema: "wrong/1", manifest_sha384: "bad", signatures: [] },
    [{ alg: "Ed25519", publicKey: keys.publicKeyPem }],
  );
  assert.equal(badSchema.ok, false);
  assert.ok(badSchema.errors.length >= 4);

  const signed = await signViewerManifest(payloadBytes, [
    { alg: "Ed25519", keyId: "k1", privateKeyPem: keys.privateKeyPem },
  ]);
  const badSigBytes = {
    ...signed,
    signatures: [
      { ...signed.signatures[0]!, signature_b64: Buffer.alloc(64, 0).toString("base64") },
    ],
  };
  const syncBadSig = verifyViewerManifestSignatureSync(payloadBytes, badSigBytes, [
    { alg: "Ed25519", publicKey: keys.publicKeyPem },
  ]);
  assert.equal(syncBadSig.ok, false);
  assert.ok(syncBadSig.errors.some((e) => /Invalid cryptographic signature/.test(e)));

  const missingHybrid = verifyViewerManifestSignatureSync(
    payloadBytes,
    signed,
    [{ alg: "Ed25519", publicKey: keys.publicKeyPem }],
    { requireAllAlgorithms: ["Ed25519", "ML-DSA-87"] },
  );
  assert.equal(missingHybrid.ok, false);
  assert.ok(
    missingHybrid.errors.some((e) =>
      /Required signature algorithm not satisfied: ML-DSA-87/.test(e),
    ),
  );

  // 2. verifyViewerDeployment input pin format & malformed manifest fail-closed paths
  const badPins = await verifyViewerDeployment({
    target: "/nonexistent-dir",
    expectedManifestSha384: "not-sha384",
    expectedWasmSha384: "not-sha384",
    approvedSumsSha256: "not-sha256",
  });
  assert.equal(badPins.ok, false);
  assert.equal(badPins.errors.length, 3);

  const missingDir = await verifyViewerDeployment({
    target: join(tmpdir(), "sorane-does-not-exist-xyz"),
  });
  assert.equal(missingDir.ok, false);

  const dir = mkdtempSync(join(tmpdir(), "sorane-verify-edge-"));
  try {
    // Malformed JSON manifest
    const badJsonPath = join(dir, "bad.json");
    writeFileSync(badJsonPath, "{not-json", "utf8");
    const badJsonReport = await verifyViewerDeployment({ target: badJsonPath });
    assert.equal(badJsonReport.ok, false);

    // Unsafe path + wrong schema + signature without trustedKeys
    const unsafeManifestPath = join(dir, "viewer-manifest.json");
    writeFileSync(
      unsafeManifestPath,
      JSON.stringify({
        schema: "wrong-schema/1",
        viewer_id: "test",
        mode: "embedded",
        protocol_version: 1,
        wasm_file: "a.wasm",
        wasm_sha384: `sha384-${"A".repeat(64)}`,
        provenance: { approved_sums_sha256: "b".repeat(64) },
        files: {
          "../escape.txt": { bytes: 1, sha384: `sha384-${"A".repeat(64)}`, sha256: "a".repeat(64) },
        },
      }),
      "utf8",
    );
    const unsafeReport = await verifyViewerDeployment({
      target: dir,
      expectedManifestSha384: `sha384-${"C".repeat(64)}`,
      expectedWasmSha384: `sha384-${"D".repeat(64)}`,
      approvedSumsSha256: "e".repeat(64),
      signature: "fake.sig.json",
    });
    assert.equal(unsafeReport.ok, false);
    assert.ok(unsafeReport.errors.some((e) => /Unsafe relative file path/.test(e)));
    assert.ok(unsafeReport.errors.some((e) => /without any trusted public key/.test(e)));

    // 3. CLI human-readable output & help/error paths directly in-process
    const origOut = process.stdout.write.bind(process.stdout);
    const origErr = process.stderr.write.bind(process.stderr);
    const origExitCode = process.exitCode;
    let capturedOut = "";
    let capturedErr = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      capturedOut += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      return true;
    }) as typeof process.stdout.write;
    process.stderr.write = ((chunk: string | Uint8Array) => {
      capturedErr += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      return true;
    }) as typeof process.stderr.write;
    try {
      await runVerifyViewerCmd(["--help"]);
      assert.ok(capturedOut.includes("sorane verify-viewer"));

      capturedErr = "";
      process.exitCode = undefined;
      await runVerifyViewerCmd([]);
      assert.equal(process.exitCode, 1);
      assert.ok(capturedErr.includes("usage:"));

      await assert.rejects(() => runVerifyViewerCmd(["--unknown-flag"]), /Unknown option/);
      await assert.rejects(
        () => runVerifyViewerCmd(["--key-alg", "RSA"]),
        /Unsupported signature algorithm/,
      );

      capturedOut = "";
      capturedErr = "";
      process.exitCode = undefined;
      await runVerifyViewerCmd([dir]);
      assert.equal(process.exitCode, 1);
      assert.ok(capturedOut.includes("FAILED"));
      assert.ok(capturedErr.includes("ERROR:"));

      // Valid bundle human-readable CLI output
      const okDir = join(dir, "ok-site");
      mkdirSync(join(okDir, "viewer-strict"), { recursive: true });
      const indexBytes = new TextEncoder().encode("<!doctype html><html></html>\n");
      writeFileSync(join(okDir, "viewer-strict/index.html"), indexBytes);
      const built = buildViewerIntegrityManifest({
        viewerId: "@sorane/xml-strict-viewer",
        mode: "strict-csp",
        protocolVersion: 2,
        files: { "index.html": indexBytes },
      });
      writeFileSync(join(okDir, "viewer-strict/site-viewer-manifest.json"), built.json, "utf8");
      capturedOut = "";
      process.exitCode = undefined;
      await runVerifyViewerCmd([okDir, "--no-csp-check"]);
      assert.notEqual(process.exitCode, 1);
      assert.ok(capturedOut.includes("OK"));
    } finally {
      process.stdout.write = origOut;
      process.stderr.write = origErr;
      process.exitCode = origExitCode;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
