import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  verifyProvenanceDeployment,
  type TrustedViewerPublicKey,
  type ViewerSignatureAlgorithm,
} from "@sorane/core";
import { nextCliArg, parseSignatureAlg } from "./verify-viewer-cmd.ts";

const USAGE =
  "usage:\n" +
  "  sorane verify-provenance <url-or-dir> [options]\n" +
  "    --manifest <path-or-url>             Explicit provenance-manifest.json path or URL\n" +
  "    --expected-manifest-sha384 <sri>     Pinned SHA-384 SRI of raw provenance-manifest.json bytes\n" +
  "    --signature <path-or-url>            Detached sorane-viewer-signature/1 JSON file or URL\n" +
  "    --public-key <pem-file>              Pinned Ed25519/ML-DSA public key PEM (repeatable)\n" +
  "    --key-alg <Ed25519|ML-DSA-65|ML-DSA-87> Algorithm for --public-key (default Ed25519)\n" +
  "    --pqc-public-key <pem-file>          Pinned PQC (ML-DSA-65/87) public key PEM for hybrid verify\n" +
  "    --pqc-alg <ML-DSA-65|ML-DSA-87>      Algorithm for --pqc-public-key (default ML-DSA-87)\n" +
  "    --require-alg <alg>                  Require algorithm to verify (repeatable, e.g. Ed25519 + ML-DSA-87)\n" +
  "    --verify-c2pa                        Also verify embedded C2PA manifests via c2patool (local targets)\n" +
  "    --c2pa-binary <path>                 Path to c2patool binary (default c2patool)\n" +
  "    --json                               Output machine-readable JSON report\n";

export async function runVerifyProvenanceCmd(args: readonly string[]): Promise<void> {
  let target: string | undefined;
  let manifest: string | undefined;
  let expectedManifestSha384: string | undefined;
  let signature: string | undefined;
  let keyAlg: ViewerSignatureAlgorithm = "Ed25519";
  let sawKeyAlg = false;
  let pqcAlg: ViewerSignatureAlgorithm = "ML-DSA-87";
  let sawPqcAlg = false;
  let verifyC2pa = false;
  let c2paBinary: string | undefined;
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
    } else if (arg === "--verify-c2pa") {
      verifyC2pa = true;
    } else if (arg === "--c2pa-binary") {
      c2paBinary = nextCliArg(args, i, arg);
      i += 1;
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

  const report = await verifyProvenanceDeployment({
    target,
    manifest,
    expectedManifestSha384,
    signature,
    trustedKeys: trustedKeys.length > 0 ? trustedKeys : undefined,
    requireAllAlgorithms: requiredAlgorithms.length > 0 ? requiredAlgorithms : undefined,
    verifyC2pa,
    c2paBinary,
  });

  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    const status = report.ok ? "OK" : "FAILED";
    process.stdout.write(
      `[sorane verify-provenance] ${status} (${report.targetKind}: ${report.manifestSource})\n` +
        `  manifest:  ${report.manifestSha384 ?? "(none)"}\n` +
        `  assets:    ${report.assetsChecked - report.assetsFailed}/${report.assetsChecked} verified\n` +
        `  signature: ${report.signatureVerified ? `verified (${report.verifiedSigners.map((s) => `${s.alg}:${s.keyId}`).join(", ")})` : "not verified"}\n` +
        `  pqc:       ${report.pqcCosigned ? "co-signed (FIPS 204 ML-DSA)" : "not PQC co-signed"}\n`,
    );
    for (const err of report.errors) {
      process.stderr.write(`  ERROR: ${err}\n`);
    }
  }

  if (!report.ok) {
    process.exitCode = 1;
  }
}
