import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  PROVENANCE_MANIFEST_SCHEMA,
  VIEWER_MANIFEST_SCHEMA,
  generateViewerSigningKeyPair,
  signViewerManifest,
  verifyViewerDeployment,
  type SignViewerManifestEntryInput,
  type SignedManifestSchema,
  type TrustedViewerPublicKey,
  type ViewerSignatureAlgorithm,
} from "@sorane/core";

const USAGE =
  "usage:\n" +
  "  sorane verify-viewer <url-or-dir> [options]\n" +
  "    --manifest <path-or-url>             Explicit viewer-manifest.json / site-viewer-manifest.json\n" +
  "    --expected-manifest-sha384 <sri>     Pinned SHA-384 SRI of raw manifest bytes\n" +
  "    --expected-wasm-sha384 <sri>         Pinned SHA-384 SRI of viewer WASM binary\n" +
  "    --approved-sums-sha256 <hex>         Pinned 64-hex SHA-256 of SHA256SUMS.txt\n" +
  "    --signature <path-or-url>            Detached sorane-viewer-signature/1 JSON file or URL\n" +
  "    --public-key <pem-file>              Pinned Ed25519/ML-DSA public key PEM (repeatable)\n" +
  "    --key-alg <Ed25519|ML-DSA-65|ML-DSA-87> Algorithm for --public-key / --sign-key (default Ed25519)\n" +
  "    --pqc-public-key <pem-file>          Pinned PQC (ML-DSA-65/87) public key PEM for hybrid verify\n" +
  "    --pqc-alg <ML-DSA-65|ML-DSA-87>      Algorithm for --pqc-public-key / --pqc-sign-key (default ML-DSA-87)\n" +
  "    --require-alg <alg>                  Require algorithm to verify (repeatable, e.g. Ed25519 + ML-DSA-87)\n" +
  "    --no-csp-check                       Skip HTTP / _headers Strict-CSP audit\n" +
  "    --json                               Output machine-readable JSON report\n" +
  "\n" +
  "  sorane verify-viewer --sign <manifest-file> --sign-key <priv-pem> --key-id <id> [--pqc-sign-key <pqc-priv-pem> --pqc-key-id <pqc-id> --pqc-alg ML-DSA-87] [--out-sig <file>]\n" +
  "  sorane verify-viewer --keygen <Ed25519|ML-DSA-65|ML-DSA-87|hybrid> --out-dir <dir> [--key-id <prefix>] [--json]\n";

export function nextCliArg(args: readonly string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

export function parseSignatureAlg(raw: string): ViewerSignatureAlgorithm {
  if (raw === "Ed25519" || raw === "ML-DSA-65" || raw === "ML-DSA-87") return raw;
  throw new Error(
    `Unsupported signature algorithm: ${raw} (expected Ed25519, ML-DSA-65, or ML-DSA-87)`,
  );
}

function detectManifestSchema(manifestBytes: Uint8Array): SignedManifestSchema {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(manifestBytes)) as { schema?: unknown };
    if (parsed?.schema === PROVENANCE_MANIFEST_SCHEMA) return PROVENANCE_MANIFEST_SCHEMA;
  } catch {
    // Fall back to default viewer manifest schema.
  }
  return VIEWER_MANIFEST_SCHEMA;
}

export async function runVerifyViewerCmd(args: readonly string[]): Promise<void> {
  let target: string | undefined;
  let manifest: string | undefined;
  let expectedManifestSha384: string | undefined;
  let expectedWasmSha384: string | undefined;
  let approvedSumsSha256: string | undefined;
  let signature: string | undefined;
  let signTarget: string | undefined;
  let signKeyPath: string | undefined;
  let keyId: string | undefined;
  let pqcSignKeyPath: string | undefined;
  let pqcKeyId: string | undefined;
  let outSigPath: string | undefined;
  let keygenMode: string | undefined;
  let outDir: string | undefined;
  let keyAlg: ViewerSignatureAlgorithm = "Ed25519";
  let sawKeyAlg = false;
  let pqcAlg: ViewerSignatureAlgorithm = "ML-DSA-87";
  let sawPqcAlg = false;
  let checkCspHeaders = true;
  let jsonOutput = false;
  const publicKeySpecs: Array<{ path: string; alg?: ViewerSignatureAlgorithm }> = [];
  const pqcPublicKeySpecs: Array<{ path: string; alg?: ViewerSignatureAlgorithm }> = [];
  const requiredAlgorithms: ViewerSignatureAlgorithm[] = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (arg === "-h" || arg === "--help") {
      process.stdout.write(USAGE);
      return;
    } else if (arg === "--manifest") {
      manifest = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--expected-manifest-sha384") {
      expectedManifestSha384 = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--expected-wasm-sha384") {
      expectedWasmSha384 = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--approved-sums-sha256") {
      approvedSumsSha256 = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--signature") {
      signature = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--public-key") {
      publicKeySpecs.push({ path: nextCliArg(args, i, arg), alg: sawKeyAlg ? keyAlg : undefined });
      i += 1;
    } else if (arg === "--pqc-public-key") {
      pqcPublicKeySpecs.push({
        path: nextCliArg(args, i, arg),
        alg: sawPqcAlg ? pqcAlg : undefined,
      });
      i += 1;
    } else if (arg === "--key-alg") {
      keyAlg = parseSignatureAlg(nextCliArg(args, i, arg));
      sawKeyAlg = true;
      i += 1;
    } else if (arg === "--pqc-alg") {
      pqcAlg = parseSignatureAlg(nextCliArg(args, i, arg));
      sawPqcAlg = true;
      i += 1;
    } else if (arg === "--require-alg") {
      requiredAlgorithms.push(parseSignatureAlg(nextCliArg(args, i, arg)));
      i += 1;
    } else if (arg === "--sign") {
      signTarget = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--sign-key") {
      signKeyPath = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--key-id") {
      keyId = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--pqc-sign-key") {
      pqcSignKeyPath = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--pqc-key-id") {
      pqcKeyId = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--out-sig") {
      outSigPath = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--keygen") {
      keygenMode = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--out-dir") {
      outDir = nextCliArg(args, i, arg);
      i += 1;
    } else if (arg === "--no-csp-check") {
      checkCspHeaders = false;
    } else if (arg === "--json") {
      jsonOutput = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!target) {
      target = arg;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  if (keygenMode) {
    if (!outDir) {
      throw new Error("--keygen requires --out-dir <dir>");
    }
    const algs: ViewerSignatureAlgorithm[] =
      keygenMode.toLowerCase() === "hybrid"
        ? ["Ed25519", pqcAlg === "Ed25519" ? "ML-DSA-87" : pqcAlg]
        : [parseSignatureAlg(keygenMode)];
    const dir = resolve(outDir);
    mkdirSync(dir, { recursive: true });
    const prefix = keyId ?? "sorane-release";
    const created: Array<{
      alg: ViewerSignatureAlgorithm;
      publicKeyPath: string;
      privateKeyPath: string;
    }> = [];
    for (const alg of algs) {
      const pair = generateViewerSigningKeyPair(alg);
      const slug = alg.toLowerCase();
      const privPath = join(dir, `${prefix}-${slug}.priv.pem`);
      const pubPath = join(dir, `${prefix}-${slug}.pub.pem`);
      writeFileSync(privPath, pair.privateKeyPem, { encoding: "utf8", mode: 0o600 });
      chmodSync(privPath, 0o600);
      writeFileSync(pubPath, pair.publicKeyPem, "utf8");
      created.push({ alg, publicKeyPath: pubPath, privateKeyPath: privPath });
    }
    if (jsonOutput) {
      process.stdout.write(`${JSON.stringify({ ok: true, keys: created }, null, 2)}\n`);
    } else {
      for (const item of created) {
        process.stdout.write(
          `Generated ${item.alg} keypair: ${item.publicKeyPath} (private: ${item.privateKeyPath})\n`,
        );
      }
    }
    return;
  }

  if (signTarget) {
    if (!signKeyPath || !keyId) {
      throw new Error("--sign requires both --sign-key <pem> and --key-id <id>");
    }
    const manifestPath = resolve(signTarget);
    const manifestBytes = new Uint8Array(readFileSync(manifestPath));
    const signers: SignViewerManifestEntryInput[] = [
      { alg: keyAlg, keyId, privateKeyPem: readFileSync(resolve(signKeyPath), "utf8") },
    ];
    if (pqcSignKeyPath) {
      signers.push({
        alg: pqcAlg,
        keyId: pqcKeyId ?? `${keyId}-${pqcAlg.toLowerCase()}`,
        privateKeyPem: readFileSync(resolve(pqcSignKeyPath), "utf8"),
      });
    }
    const envelope = await signViewerManifest(manifestBytes, signers, {
      manifestSchema: detectManifestSchema(manifestBytes),
    });
    const dest = resolve(outSigPath ?? `${manifestPath}.sig.json`);
    writeFileSync(dest, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");
    if (jsonOutput) {
      process.stdout.write(
        `${JSON.stringify({ ok: true, signatureFile: dest, envelope }, null, 2)}\n`,
      );
    } else {
      const algList = envelope.signatures.map((s) => `${s.alg}:${s.key_id}`).join(", ");
      process.stdout.write(
        `Signed ${manifestPath} (${envelope.manifest_sha384}, ${algList}) → ${dest}\n`,
      );
    }
    return;
  }

  if (!target) {
    process.stderr.write(USAGE);
    process.exitCode = 1;
    return;
  }

  const trustedKeys: TrustedViewerPublicKey[] = [
    ...publicKeySpecs.map((spec) => ({
      alg: spec.alg ?? keyAlg,
      publicKey: readFileSync(resolve(spec.path), "utf8"),
    })),
    ...pqcPublicKeySpecs.map((spec) => ({
      alg: spec.alg ?? pqcAlg,
      publicKey: readFileSync(resolve(spec.path), "utf8"),
    })),
  ];

  const report = await verifyViewerDeployment({
    target,
    manifest,
    expectedManifestSha384,
    expectedWasmSha384,
    approvedSumsSha256,
    signature,
    trustedKeys: trustedKeys.length > 0 ? trustedKeys : undefined,
    requireAllAlgorithms: requiredAlgorithms.length > 0 ? requiredAlgorithms : undefined,
    checkCspHeaders,
  });

  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    const status = report.ok ? "OK" : "FAILED";
    process.stdout.write(
      `[sorane verify-viewer] ${status} (${report.targetKind}: ${report.manifestSource})\n` +
        `  viewer:    ${report.viewerId ?? "(unknown)"} (${report.mode ?? "unknown"})\n` +
        `  manifest:  ${report.manifestSha384 ?? "(none)"}\n` +
        `  wasm:      ${report.wasmFile ?? "(none)"} ${report.wasmSha384 ?? ""}\n` +
        `  files:     ${report.filesChecked - report.filesFailed}/${report.filesChecked} verified\n` +
        `  signature: ${report.signatureVerified ? `verified (${report.verifiedSigners.map((s) => `${s.alg}:${s.keyId}`).join(", ")})` : "not verified"}\n` +
        `  csp:       ${report.cspAudits.length} audited (${report.cspAudits.filter((c) => c.ok).length} ok)\n`,
    );
    for (const err of report.errors) {
      process.stderr.write(`  ERROR: ${err}\n`);
    }
  }

  if (!report.ok) {
    process.exitCode = 1;
  }
}
