import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  signViewerManifest,
  verifyViewerDeployment,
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
  "    --no-csp-check                       Skip HTTP Strict-CSP header audit\n" +
  "    --json                               Output machine-readable JSON report\n" +
  "\n" +
  "  sorane verify-viewer --sign <manifest-file> --sign-key <priv-pem> --key-id <id> [--out-sig <file>] [--key-alg Ed25519]\n";

function nextArg(args: readonly string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function parseAlg(raw: string): ViewerSignatureAlgorithm {
  if (raw === "Ed25519" || raw === "ML-DSA-65" || raw === "ML-DSA-87") return raw;
  throw new Error(`Unsupported signature algorithm: ${raw} (expected Ed25519, ML-DSA-65, or ML-DSA-87)`);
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
  let outSigPath: string | undefined;
  let keyAlg: ViewerSignatureAlgorithm = "Ed25519";
  let checkCspHeaders = true;
  let jsonOutput = false;
  const publicKeyPaths: string[] = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (arg === "-h" || arg === "--help") {
      process.stdout.write(USAGE);
      return;
    } else if (arg === "--manifest") {
      manifest = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--expected-manifest-sha384") {
      expectedManifestSha384 = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--expected-wasm-sha384") {
      expectedWasmSha384 = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--approved-sums-sha256") {
      approvedSumsSha256 = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--signature") {
      signature = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--public-key") {
      publicKeyPaths.push(nextArg(args, i, arg));
      i += 1;
    } else if (arg === "--key-alg") {
      keyAlg = parseAlg(nextArg(args, i, arg));
      i += 1;
    } else if (arg === "--sign") {
      signTarget = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--sign-key") {
      signKeyPath = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--key-id") {
      keyId = nextArg(args, i, arg);
      i += 1;
    } else if (arg === "--out-sig") {
      outSigPath = nextArg(args, i, arg);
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

  if (signTarget) {
    if (!signKeyPath || !keyId) {
      throw new Error("--sign requires both --sign-key <pem> and --key-id <id>");
    }
    const manifestPath = resolve(signTarget);
    const manifestBytes = new Uint8Array(readFileSync(manifestPath));
    const privateKeyPem = readFileSync(resolve(signKeyPath), "utf8");
    const envelope = await signViewerManifest(manifestBytes, [{ alg: keyAlg, keyId, privateKeyPem }]);
    const dest = resolve(outSigPath ?? `${manifestPath}.sig.json`);
    writeFileSync(dest, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");
    if (jsonOutput) {
      process.stdout.write(`${JSON.stringify({ ok: true, signatureFile: dest, envelope }, null, 2)}\n`);
    } else {
      process.stdout.write(`Signed ${manifestPath} (${envelope.manifest_sha384}) → ${dest}\n`);
    }
    return;
  }

  if (!target) {
    process.stderr.write(USAGE);
    process.exitCode = 1;
    return;
  }

  const trustedKeys: TrustedViewerPublicKey[] = publicKeyPaths.map((p) => ({
    alg: keyAlg,
    publicKey: readFileSync(resolve(p), "utf8"),
  }));

  const report = await verifyViewerDeployment({
    target,
    manifest,
    expectedManifestSha384,
    expectedWasmSha384,
    approvedSumsSha256,
    signature,
    trustedKeys: trustedKeys.length > 0 ? trustedKeys : undefined,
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
