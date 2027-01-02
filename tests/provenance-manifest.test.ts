import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  PROVENANCE_MANIFEST_SCHEMA,
  PROVENANCE_VERIFY_REPORT_SCHEMA,
  buildC2paManifestConfig,
  buildSendReceiptVerifierHead,
  buildSendReceiptVerifierMount,
  buildSiteProvenanceManifest,
  computeSha256Hex,
  computeSha384Sri,
  emitSendReceiptVerifierAssets,
  generateViewerSigningKeyPair,
  getSendReceiptVerifierIntegrity,
  inspectC2paManifest,
  isC2paSupportedPath,
  loadAssetProvenance,
  processStaticAssets,
  signViewerManifest,
  supportsNativePqcAlgorithm,
  verifyProvenanceDeployment,
  verifyViewerDeployment,
} from "@sorane/core";
import { runVerifyProvenanceCmd } from "../packages/cli/src/verify-provenance-cmd.ts";
import { runVerifyViewerCmd } from "../packages/cli/src/verify-viewer-cmd.ts";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("isC2paSupportedPath supports WebP/AVIF/SVG/PDF in addition to JPEG/PNG and rejects unsafe extensions", () => {
  for (const ok of [
    "a.jpg",
    "a.JPEG",
    "b.png",
    "cover.webp",
    "hero.avif",
    "diagram.svg",
    "report.pdf",
  ]) {
    assert.equal(isC2paSupportedPath(ok), true, `expected ${ok} to be supported`);
  }
  assert.equal(isC2paSupportedPath("script.js"), false);
  assert.equal(isC2paSupportedPath("notes.txt"), false);
  assert.equal(isC2paSupportedPath("cover.webp", ["png"]), false);
  assert.equal(isC2paSupportedPath("clip.mp4", ["mp4"]), true);
});

test("asset-provenance.yaml extended fields feed rich C2PA 2.1 manifest assertions (actions, CreativeWork, org.sorane.provenance, ingredients)", () => {
  const work = mkdtempSync(join(tmpdir(), "sorane-c2pa-rich-"));
  try {
    mkdirSync(join(work, "content"), { recursive: true });
    writeFileSync(
      join(work, "content/asset-provenance.yaml"),
      [
        "assets:",
        "  static/network-fiber.webp:",
        "    title: Optical fiber cover illustration",
        "    author: Sorane Editorial Team",
        "    sourceUrl: https://pqc.sorane.dev/static/network-fiber.webp",
        "    sourceTitle: PQC Migration Notes",
        "    license: CC-BY-4.0",
        "    digitalSourceType: trainedAlgorithmicMedia",
        "    aiDisclosureNote: Generated with editorial review",
        "    aiSystems:",
        "      - name: ImageGen",
        "        version: '3.0'",
        "        provider: ExampleLab",
        "    ingredients:",
        "      - path: static/base.png",
        "        url: https://data.example.go.jp/dataset/1",
        "        title: Raw Open Data Table",
        "        relationship: parentOf",
      ].join("\n"),
      "utf8",
    );
    const map = loadAssetProvenance(join(work, "content"));
    const entry = map["static/network-fiber.webp"];
    assert.ok(entry);
    assert.equal(entry.title, "Optical fiber cover illustration");
    assert.equal(entry.author, "Sorane Editorial Team");
    assert.equal(entry.sourceUrl, "https://pqc.sorane.dev/static/network-fiber.webp");
    assert.equal(entry.license, "CC-BY-4.0");
    assert.equal(entry.ingredients?.length, 1);
    assert.equal(entry.ingredients?.[0]?.relationship, "parentOf");

    const sha384 = computeSha384Sri(TINY_PNG);
    const manifestJson = buildC2paManifestConfig(
      { ai_training: "deny", tdm: "allow", ai_input: "allow" },
      {
        entry,
        site: {
          title: "Sorane PQC",
          baseUrl: "https://pqc.sorane.dev",
          copyrightHolder: "sorane-dev",
          license: "MIT",
        },
        assetPath: "static/network-fiber.webp",
        assetSha384: sha384,
        createIntent: "trainedAlgorithmicMedia",
        resolvedIngredients: [
          { path: "/abs/base.png", title: "Raw Open Data Table", relationship: "parentOf" },
        ],
      },
    );
    const parsed = JSON.parse(manifestJson) as {
      title: string;
      claim_generator_info: Array<{ name: string }>;
      assertions: Array<{ label: string; data: Record<string, unknown> }>;
      ingredients: Array<{ file_path: string; relationship: string }>;
    };
    assert.equal(parsed.title, "Optical fiber cover illustration");
    assert.equal(parsed.claim_generator_info[0]?.name, "sorane-sites");
    assert.equal(parsed.ingredients[0]?.file_path, "/abs/base.png");
    assert.equal(parsed.ingredients[0]?.relationship, "parentOf");

    const byLabel = new Map(parsed.assertions.map((a) => [a.label, a.data]));
    assert.ok(byLabel.has("c2pa.training-mining"));
    assert.ok(byLabel.has("c2pa.actions"));
    assert.ok(byLabel.has("stds.schema-org.CreativeWork"));
    assert.ok(byLabel.has("org.sorane.provenance"));

    const actions = (byLabel.get("c2pa.actions") as { actions: Array<Record<string, unknown>> })
      .actions;
    assert.equal(
      actions[0]?.digitalSourceType,
      "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia",
    );
    assert.equal(actions[0]?.softwareAgent, "ExampleLab ImageGen 3.0");

    const prov = byLabel.get("org.sorane.provenance") as Record<string, unknown>;
    assert.equal(prov.schema, "sorane-c2pa-provenance/1");
    assert.equal(prov.sha384, sha384);
    assert.equal(prov.source_url, "https://pqc.sorane.dev/static/network-fiber.webp");

    // inspectC2paManifest on missing binary fails closed cleanly with sha384 populated
    const missingBinInspect = inspectC2paManifest(
      join(work, "content/asset-provenance.yaml"),
      "__no_such_c2patool__",
    );
    assert.equal(missingBinInspect.ok, false);
    assert.equal(missingBinInspect.cnsa20Compliant, false);
    assert.equal(missingBinInspect.pqcReady, false);
    assert.ok(missingBinInspect.sha384?.startsWith("sha384-"));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("processStaticAssets emits dual-layer provenance-manifest.json, enforces fail_on_error, and verifies with Hybrid Ed25519 + ML-DSA-87", async () => {
  const work = mkdtempSync(join(tmpdir(), "sorane-prov-manifest-"));
  try {
    const staticSrc = join(work, "static");
    const contentDir = join(work, "content");
    const outDir = join(work, "dist");
    mkdirSync(staticSrc, { recursive: true });
    mkdirSync(contentDir, { recursive: true });
    writeFileSync(join(staticSrc, "hero.png"), TINY_PNG);
    writeFileSync(
      join(staticSrc, "cover.webp"),
      Buffer.from("RIFF\x00\x00\x00\x00WEBPVP8 ", "ascii"),
    );
    writeFileSync(
      join(contentDir, "asset-provenance.yaml"),
      [
        "assets:",
        "  static/hero.png:",
        "    title: Hero Image",
        "    author: Sorane",
        "    sourceUrl: https://sorane.dev/static/hero.png",
        "    digitalSourceType: digitalCreation",
        "  static/cover.webp:",
        "    title: Cover WebP",
        "    sourceUrl: https://pqc.sorane.dev/static/cover.webp",
      ].join("\n"),
      "utf8",
    );

    // 1. fail_on_error rejects missing credentials fail-closed
    await assert.rejects(
      () =>
        processStaticAssets({
          cwd: work,
          staticSrc,
          outDir: join(work, "dist-fail"),
          staticDirName: "static",
          contentDir,
          c2pa: { enabled: true, fail_on_error: true },
        }),
      /signing credentials missing/,
    );

    // 2. emit_manifest writes dist/provenance-manifest.json with SHA-384 + source_url
    const res = await processStaticAssets({
      cwd: work,
      staticSrc,
      outDir,
      staticDirName: "static",
      contentDir,
      siteMetadata: {
        title: "Sorane Demo",
        baseUrl: "https://sorane.dev",
        copyrightHolder: "sorane-dev",
        license: "MIT",
      },
      c2pa: { enabled: false, emit_manifest: true },
    });
    assert.equal(res.provenanceManifestPath, "provenance-manifest.json");
    assert.ok(res.provenanceManifestSha384?.startsWith("sha384-"));
    const manifestPath = join(outDir, "provenance-manifest.json");
    assert.equal(existsSync(manifestPath), true);

    // 3. Co-sign provenance-manifest.json with Hybrid Ed25519 + ML-DSA-87
    const edPair = generateViewerSigningKeyPair("Ed25519");
    assert.equal(supportsNativePqcAlgorithm("Ed25519"), true);
    const fakeMldsaPub = Buffer.from("sorane-mldsa87-spki-demo").toString("base64");
    const mockMldsaSign = (payload: Uint8Array) =>
      new Uint8Array(createHash("sha384").update("mldsa87:").update(payload).digest());
    const mockMldsaVerify = (
      alg: string,
      payload: Uint8Array,
      sig: Uint8Array,
      pub: Uint8Array,
    ): boolean => {
      if (alg !== "ML-DSA-87" || Buffer.from(pub).toString("base64") !== fakeMldsaPub) return false;
      return Buffer.from(sig).equals(Buffer.from(mockMldsaSign(payload)));
    };

    const manifestBytes = new Uint8Array(readFileSync(manifestPath));
    const sigEnv = await signViewerManifest(
      manifestBytes,
      [
        { alg: "Ed25519", keyId: "ed-2026", privateKeyPem: edPair.privateKeyPem },
        { alg: "ML-DSA-87", keyId: "mldsa87-2026", publicKey: fakeMldsaPub, sign: mockMldsaSign },
      ],
      { manifestSchema: PROVENANCE_MANIFEST_SCHEMA },
    );
    assert.equal(sigEnv.manifest_schema, PROVENANCE_MANIFEST_SCHEMA);
    writeFileSync(`${manifestPath}.sig.json`, `${JSON.stringify(sigEnv, null, 2)}\n`, "utf8");

    // 4. Local verification passes with hybrid Ed25519 + ML-DSA-87 enforcement
    const localReport = await verifyProvenanceDeployment({
      target: outDir,
      expectedManifestSha384: res.provenanceManifestSha384,
      trustedKeys: [
        { alg: "Ed25519", publicKey: edPair.publicKeyPem },
        { alg: "ML-DSA-87", publicKey: fakeMldsaPub },
      ],
      requireAllAlgorithms: ["Ed25519", "ML-DSA-87"],
      customVerify: mockMldsaVerify,
    });
    assert.equal(localReport.schema, PROVENANCE_VERIFY_REPORT_SCHEMA);
    assert.equal(localReport.ok, true);
    assert.equal(localReport.signatureVerified, true);
    assert.equal(localReport.pqcCosigned, true);
    assert.equal(localReport.assetsChecked, 2);
    assert.equal(localReport.assetsFailed, 0);

    // 5. Live HTTP verification with mock fetch passes
    const filesMap = new Map<string, Uint8Array>([
      ["https://sorane.example/provenance-manifest.json", manifestBytes],
      [
        "https://sorane.example/provenance-manifest.json.sig.json",
        new Uint8Array(readFileSync(`${manifestPath}.sig.json`)),
      ],
      [
        "https://sorane.example/static/hero.png",
        new Uint8Array(readFileSync(join(outDir, "static/hero.png"))),
      ],
      [
        "https://sorane.example/static/cover.webp",
        new Uint8Array(readFileSync(join(outDir, "static/cover.webp"))),
      ],
    ]);
    const httpReport = await verifyProvenanceDeployment({
      target: "https://sorane.example",
      trustedKeys: [
        { alg: "Ed25519", publicKey: edPair.publicKeyPem },
        { alg: "ML-DSA-87", publicKey: fakeMldsaPub },
      ],
      requireAllAlgorithms: ["Ed25519", "ML-DSA-87"],
      customVerify: mockMldsaVerify,
      fetchImpl: (async (input: string | URL | Request) => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const body = filesMap.get(url);
        if (!body) return new Response("not found", { status: 404 });
        return new Response(Buffer.from(body), { status: 200 });
      }) as typeof fetch,
    });
    assert.equal(httpReport.ok, true);
    assert.equal(httpReport.pqcCosigned, true);

    // 6. CLI `verify-viewer --keygen` + `verify-viewer --sign` + `verify-provenance` end-to-end
    const keysDir = join(work, "keys");
    const origOut = process.stdout.write.bind(process.stdout);
    const origErr = process.stderr.write.bind(process.stderr);
    const origExitCode = process.exitCode;
    let outBuf = "";
    let errBuf = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      outBuf += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      return true;
    }) as typeof process.stdout.write;
    process.stderr.write = ((chunk: string | Uint8Array) => {
      errBuf += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      return true;
    }) as typeof process.stderr.write;
    try {
      await runVerifyViewerCmd([
        "--keygen",
        "Ed25519",
        "--out-dir",
        keysDir,
        "--key-id",
        "test-k1",
        "--json",
      ]);
      const keygenJson = JSON.parse(outBuf) as {
        ok: boolean;
        keys: Array<{ publicKeyPath: string; privateKeyPath: string }>;
      };
      assert.equal(keygenJson.ok, true);
      const { publicKeyPath, privateKeyPath } = keygenJson.keys[0]!;
      assert.equal(existsSync(publicKeyPath), true);
      assert.equal(existsSync(privateKeyPath), true);

      // Re-sign provenance-manifest.json via CLI (auto-detects sorane-provenance-manifest/1)
      outBuf = "";
      await runVerifyViewerCmd([
        "--sign",
        manifestPath,
        "--sign-key",
        privateKeyPath,
        "--key-id",
        "test-k1",
        "--out-sig",
        join(outDir, "cli.sig.json"),
      ]);
      assert.ok(outBuf.includes("Signed"));

      // Verify provenance via CLI human + JSON output
      outBuf = "";
      process.exitCode = undefined;
      await runVerifyProvenanceCmd([
        outDir,
        "--signature",
        join(outDir, "cli.sig.json"),
        "--public-key",
        publicKeyPath,
        "--require-alg",
        "Ed25519",
      ]);
      assert.notEqual(process.exitCode, 1);
      assert.ok(outBuf.includes("OK"));

      outBuf = "";
      await runVerifyProvenanceCmd(["--help"]);
      assert.ok(outBuf.includes("sorane verify-provenance"));

      errBuf = "";
      process.exitCode = undefined;
      await runVerifyProvenanceCmd([]);
      assert.equal(process.exitCode, 1);
      assert.ok(errBuf.includes("usage:"));

      // Tamper asset and confirm fail-closed
      writeFileSync(join(outDir, "static/hero.png"), Buffer.from("tampered"));
      outBuf = "";
      errBuf = "";
      process.exitCode = undefined;
      await runVerifyProvenanceCmd([
        outDir,
        "--signature",
        join(outDir, "cli.sig.json"),
        "--public-key",
        publicKeyPath,
      ]);
      assert.equal(process.exitCode, 1);
      assert.ok(outBuf.includes("FAILED"));
      assert.ok(errBuf.includes("ERROR:"));
    } finally {
      process.stdout.write = origOut;
      process.stderr.write = origErr;
      process.exitCode = origExitCode;
    }

    // 7. Fail-closed edge cases in verifyProvenanceDeployment
    const badPin = await verifyProvenanceDeployment({
      target: outDir,
      expectedManifestSha384: "invalid",
    });
    assert.equal(badPin.ok, false);
    const missingTarget = await verifyProvenanceDeployment({ target: join(work, "nope") });
    assert.equal(missingTarget.ok, false);
    const builtEmpty = buildSiteProvenanceManifest({ assets: {} });
    assert.equal(builtEmpty.manifest.schema, PROVENANCE_MANIFEST_SCHEMA);
    assert.equal(builtEmpty.sha256, computeSha256Hex(new TextEncoder().encode(builtEmpty.json)));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("send-receipt-verifier emits SHA-384 SRI head tags and viewer-manifest.json verifiable by verifyViewerDeployment", async () => {
  const work = mkdtempSync(join(tmpdir(), "sorane-srv-sri-"));
  try {
    const integrity = emitSendReceiptVerifierAssets(work);
    assert.equal(integrity.cssIntegrity, getSendReceiptVerifierIntegrity().cssIntegrity);
    assert.match(integrity.cssIntegrity, /^sha384-[A-Za-z0-9+/]{64}$/);
    assert.match(integrity.mjsIntegrity, /^sha384-[A-Za-z0-9+/]{64}$/);

    const head = buildSendReceiptVerifierHead("./");
    assert.ok(head[0]!.includes(`integrity="${integrity.cssIntegrity}" crossorigin="anonymous"`));
    assert.ok(head[1]!.includes(`integrity="${integrity.mjsIntegrity}" crossorigin="anonymous"`));

    const mount = buildSendReceiptVerifierMount("./", { lang: "ja" });
    assert.ok(mount.includes(`data-manifest-integrity="${integrity.manifestSha384}"`));

    const verifyReport = await verifyViewerDeployment({
      target: work,
      expectedManifestSha384: integrity.manifestSha384,
    });
    assert.equal(verifyReport.ok, true);
    assert.equal(verifyReport.viewerId, "@sorane/send-receipt-verifier");
    assert.equal(verifyReport.filesChecked, 2);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
