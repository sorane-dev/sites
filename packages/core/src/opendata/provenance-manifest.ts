import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import type { AssetAiSystemEntry, AssetIngredientEntry } from "./asset-provenance.ts";
import {
  inspectC2paManifest,
  type C2paInspectionReport,
  type C2paSiteMetadata,
} from "./c2pa-pass.ts";
import { assertFetchUrlAllowed } from "../security/fetch-url-guard.ts";
import { readBoundedBytes } from "../web/mcp-protocol.ts";
import { assertFileConfined } from "../security/safe-path.ts";
import type { UsagePolicyDirectives } from "./usage-policy.ts";
import {
  computeSha256Hex,
  computeSha384Sri,
  isValidSha384Sri,
} from "../viewer/viewer-integrity.ts";
import {
  PROVENANCE_MANIFEST_SCHEMA,
  verifyViewerManifestSignature,
  type TrustedViewerPublicKey,
  type ViewerSignatureAlgorithm,
} from "../viewer/viewer-signature.ts";

export { PROVENANCE_MANIFEST_SCHEMA };
export const PROVENANCE_VERIFY_REPORT_SCHEMA = "sorane-provenance-verify-report/1" as const;

export interface ProvenanceC2paRecord {
  readonly signed: boolean;
  readonly embedded: boolean;
  readonly algorithm?: string;
  readonly create_intent?: string;
  readonly active_manifest?: string;
  readonly cnsa20_compliant?: boolean;
  readonly pqc_ready?: boolean;
}

export interface ProvenanceAssetRecord {
  readonly bytes: number;
  readonly sha384: string;
  readonly sha256: string;
  readonly title?: string;
  readonly author?: string;
  readonly source_url?: string;
  readonly source_title?: string;
  readonly license?: string;
  readonly digital_source_type?: string;
  readonly ai_disclosure_note?: string;
  readonly ai_systems?: readonly AssetAiSystemEntry[];
  readonly ingredients?: readonly AssetIngredientEntry[];
  readonly usage_policy?: UsagePolicyDirectives;
  readonly c2pa?: ProvenanceC2paRecord;
}

export interface SiteProvenanceManifest {
  readonly schema: typeof PROVENANCE_MANIFEST_SCHEMA;
  readonly generator: string;
  readonly site?: {
    readonly title?: string;
    readonly base_url?: string;
    readonly copyright_holder?: string;
    readonly license?: string;
  };
  readonly pqc_cosign_ready: true;
  readonly assets: Readonly<Record<string, ProvenanceAssetRecord>>;
}

export interface BuiltSiteProvenanceManifest {
  readonly manifest: SiteProvenanceManifest;
  readonly json: string;
  readonly sha384: string;
  readonly sha256: string;
}

export interface VerifyProvenanceDeploymentOptions {
  /** Site root URL (`https://...`), direct manifest URL, or local directory / manifest file path. */
  readonly target: string;
  /** Optional explicit relative path or full URL to `provenance-manifest.json`. */
  readonly manifest?: string;
  /** Optional pinned SHA-384 SRI of raw `provenance-manifest.json` bytes. */
  readonly expectedManifestSha384?: string;
  /** Optional detached signature file path or URL (`sorane-viewer-signature/1`). */
  readonly signature?: string;
  /** Pinned trusted public keys for verifying detached Ed25519 / ML-DSA-65 / ML-DSA-87 signature. */
  readonly trustedKeys?: readonly TrustedViewerPublicKey[];
  /** Optional hybrid requirement (e.g., `["Ed25519", "ML-DSA-87"]`). */
  readonly requireAllAlgorithms?: readonly ViewerSignatureAlgorithm[];
  /** Optional custom verifier callback for non-native PQC algorithms. */
  readonly customVerify?: (
    alg: ViewerSignatureAlgorithm,
    payload: Uint8Array,
    signature: Uint8Array,
    publicKeySpkiDer: Uint8Array,
  ) => boolean | Promise<boolean>;
  /** When true on local targets, also verify embedded C2PA manifests via `c2patool` on C2PA-signed assets. */
  readonly verifyC2pa?: boolean;
  /** Optional path to `c2patool` binary when `verifyC2pa` is true. */
  readonly c2paBinary?: string;
  /** Injectable fetch implementation for testing or custom transports. */
  readonly fetchImpl?: typeof fetch;
}

export interface VerifiedProvenanceAssetReport {
  readonly asset: string;
  readonly bytes: number;
  readonly sha384: string;
  readonly sha256: string;
  readonly ok: boolean;
  readonly c2pa?: C2paInspectionReport;
  readonly error?: string;
}

export interface VerifyProvenanceDeploymentReport {
  readonly schema: typeof PROVENANCE_VERIFY_REPORT_SCHEMA;
  readonly ok: boolean;
  readonly target: string;
  readonly targetKind: "http" | "local";
  readonly manifestSource: string;
  readonly manifestSha384?: string;
  readonly manifestSha256?: string;
  readonly signatureVerified: boolean;
  readonly verifiedSigners: ReadonlyArray<{
    readonly alg: ViewerSignatureAlgorithm;
    readonly keyId: string;
  }>;
  readonly pqcCosigned: boolean;
  readonly assetsChecked: number;
  readonly assetsFailed: number;
  readonly assets: readonly VerifiedProvenanceAssetReport[];
  readonly errors: readonly string[];
}

function isHttpTarget(target: string): boolean {
  return /^https?:\/\//i.test(target.trim());
}

const MAX_PROVENANCE_FETCH_BYTES = 50 * 1024 * 1024;
const PROVENANCE_FETCH_TIMEOUT_MS = 30_000;
const SAFE_REL_ASSET_PATH_RE = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;

function isSafeRelativeAssetPath(rel: string): boolean {
  if (!rel || !SAFE_REL_ASSET_PATH_RE.test(rel)) return false;
  return rel.split("/").every((seg) => seg.length > 0 && seg !== "." && seg !== "..");
}

/** Build a deterministic, canonical `sorane-provenance-manifest/1` JSON document with SHA-384/SHA-256 digests. */
export function buildSiteProvenanceManifest(opts: {
  readonly assets: Readonly<Record<string, ProvenanceAssetRecord>>;
  readonly site?: C2paSiteMetadata;
  readonly generator?: string;
}): BuiltSiteProvenanceManifest {
  const sortedAssets: Record<string, ProvenanceAssetRecord> = {};
  for (const key of Object.keys(opts.assets).sort()) {
    sortedAssets[key] = opts.assets[key]!;
  }
  const hasSite = Boolean(
    opts.site?.title || opts.site?.baseUrl || opts.site?.copyrightHolder || opts.site?.license,
  );
  const manifest: SiteProvenanceManifest = {
    schema: PROVENANCE_MANIFEST_SCHEMA,
    generator: opts.generator ?? "sorane-sites",
    ...(hasSite
      ? {
          site: {
            ...(opts.site?.title ? { title: opts.site.title } : {}),
            ...(opts.site?.baseUrl ? { base_url: opts.site.baseUrl } : {}),
            ...(opts.site?.copyrightHolder ? { copyright_holder: opts.site.copyrightHolder } : {}),
            ...(opts.site?.license ? { license: opts.site.license } : {}),
          },
        }
      : {}),
    pqc_cosign_ready: true,
    assets: sortedAssets,
  };
  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  const bytes = new TextEncoder().encode(json);
  return {
    manifest,
    json,
    sha384: computeSha384Sri(bytes),
    sha256: computeSha256Hex(bytes),
  };
}

async function fetchBytesStrict(
  fetchImpl: typeof fetch,
  url: string,
  enforceNetworkGuard: boolean,
): Promise<Uint8Array> {
  if (enforceNetworkGuard) {
    await assertFetchUrlAllowed(url, { allowInsecureHttp: true });
  }
  const res = await fetchImpl(url, {
    redirect: "error",
    signal: AbortSignal.timeout(PROVENANCE_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const bounded = await readBoundedBytes(res, MAX_PROVENANCE_FETCH_BYTES);
  if (!bounded.ok) {
    throw new Error(
      bounded.reason === "too_large"
        ? `Response exceeds maximum provenance asset size (${MAX_PROVENANCE_FETCH_BYTES} bytes) fetching ${url}`
        : `Failed to read response body fetching ${url}`,
    );
  }
  return bounded.bytes;
}

/**
 * Independently verify a live deployed URL or local `dist/` directory against its
 * `provenance-manifest.json` (`sorane-provenance-manifest/1`), optional detached hybrid
 * Ed25519 + ML-DSA-65/87 signature, every listed asset byte-for-byte, and optional C2PA inspection.
 */
export async function verifyProvenanceDeployment(
  opts: VerifyProvenanceDeploymentOptions,
): Promise<VerifyProvenanceDeploymentReport> {
  const targetKind: "http" | "local" = isHttpTarget(opts.target) ? "http" : "local";
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const enforceNetworkGuard = opts.fetchImpl === undefined;
  const errors: string[] = [];
  const assetsReport: VerifiedProvenanceAssetReport[] = [];

  if (opts.expectedManifestSha384 && !isValidSha384Sri(opts.expectedManifestSha384.trim())) {
    return {
      schema: PROVENANCE_VERIFY_REPORT_SCHEMA,
      ok: false,
      target: opts.target,
      targetKind,
      manifestSource: opts.manifest ?? opts.target,
      signatureVerified: false,
      verifiedSigners: [],
      pqcCosigned: false,
      assetsChecked: 0,
      assetsFailed: 0,
      assets: [],
      errors: [`Invalid expectedManifestSha384 format: ${opts.expectedManifestSha384}`],
    };
  }

  let manifestSource = "";
  let manifestBytes: Uint8Array;
  let httpBaseDirUrl: URL | null = null;
  let localBaseDir: string | null = null;

  try {
    if (targetKind === "http") {
      const base = new URL(opts.target);
      const manifestUrl = opts.manifest
        ? isHttpTarget(opts.manifest)
          ? opts.manifest
          : new URL(
              opts.manifest.replace(/^\/+/, ""),
              base.pathname.endsWith("/") ? base : new URL(`${base.href}/`),
            ).href
        : base.pathname.endsWith(".json")
          ? base.href
          : new URL(
              "provenance-manifest.json",
              base.pathname.endsWith("/") ? base : new URL(`${base.href}/`),
            ).href;
      manifestSource = manifestUrl;
      manifestBytes = await fetchBytesStrict(fetchImpl, manifestUrl, enforceNetworkGuard);
      httpBaseDirUrl = new URL("./", manifestUrl);
    } else {
      const resolvedTarget = resolve(opts.target);
      const manifestPath = opts.manifest
        ? resolve(resolvedTarget, opts.manifest)
        : existsSync(resolvedTarget) && statSync(resolvedTarget).isFile()
          ? resolvedTarget
          : resolve(resolvedTarget, "provenance-manifest.json");
      if (opts.manifest) assertFileConfined(resolvedTarget, manifestPath);
      if (!existsSync(manifestPath) || !statSync(manifestPath).isFile()) {
        throw new Error(`Provenance manifest not found: ${manifestPath}`);
      }
      manifestSource = manifestPath;
      manifestBytes = new Uint8Array(readFileSync(manifestPath));
      localBaseDir = resolve(manifestPath, "..");
    }
  } catch (err) {
    return {
      schema: PROVENANCE_VERIFY_REPORT_SCHEMA,
      ok: false,
      target: opts.target,
      targetKind,
      manifestSource: opts.manifest ?? opts.target,
      signatureVerified: false,
      verifiedSigners: [],
      pqcCosigned: false,
      assetsChecked: 0,
      assetsFailed: 0,
      assets: [],
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }

  const manifestSha384 = computeSha384Sri(manifestBytes);
  const manifestSha256 = computeSha256Hex(manifestBytes);
  if (opts.expectedManifestSha384 && manifestSha384 !== opts.expectedManifestSha384.trim()) {
    errors.push(
      `Provenance manifest SHA-384 pin mismatch: expected ${opts.expectedManifestSha384.trim()}, actual ${manifestSha384}`,
    );
  }

  let signatureVerified = false;
  let verifiedSigners: ReadonlyArray<{
    readonly alg: ViewerSignatureAlgorithm;
    readonly keyId: string;
  }> = [];
  if (opts.signature || (opts.trustedKeys && opts.trustedKeys.length > 0)) {
    if (!opts.trustedKeys || opts.trustedKeys.length === 0) {
      errors.push("Detached signature provided without any trusted public key");
    } else {
      try {
        let sigBytes: Uint8Array;
        if (opts.signature && isHttpTarget(opts.signature)) {
          sigBytes = await fetchBytesStrict(fetchImpl, opts.signature, enforceNetworkGuard);
        } else if (opts.signature && targetKind === "http" && !existsSync(opts.signature)) {
          const resolvedSig = new URL(opts.signature, httpBaseDirUrl!);
          if (resolvedSig.origin !== httpBaseDirUrl!.origin) {
            throw new Error(
              `Detached signature URL resolved outside manifest origin: ${opts.signature}`,
            );
          }
          sigBytes = await fetchBytesStrict(fetchImpl, resolvedSig.href, enforceNetworkGuard);
        } else if (opts.signature) {
          sigBytes = new Uint8Array(readFileSync(resolve(opts.signature)));
        } else if (targetKind === "http") {
          sigBytes = await fetchBytesStrict(
            fetchImpl,
            `${manifestSource}.sig.json`,
            enforceNetworkGuard,
          );
        } else {
          sigBytes = new Uint8Array(readFileSync(`${manifestSource}.sig.json`));
        }
        const sigDoc = JSON.parse(new TextDecoder().decode(sigBytes)) as unknown;
        const sigResult = await verifyViewerManifestSignature(
          manifestBytes,
          sigDoc,
          opts.trustedKeys,
          {
            expectedManifestSchema: PROVENANCE_MANIFEST_SCHEMA,
            requireAllAlgorithms: opts.requireAllAlgorithms,
            customVerify: opts.customVerify,
          },
        );
        signatureVerified = sigResult.ok;
        verifiedSigners = sigResult.verifiedSignatures;
        if (!sigResult.ok) errors.push(...sigResult.errors);
      } catch (err) {
        errors.push(
          `Detached provenance signature verification failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  const pqcCosigned = verifiedSigners.some((s) => s.alg === "ML-DSA-65" || s.alg === "ML-DSA-87");

  let parsed: SiteProvenanceManifest;
  try {
    parsed = JSON.parse(new TextDecoder().decode(manifestBytes)) as SiteProvenanceManifest;
  } catch (err) {
    errors.push(
      `Provenance manifest JSON parse error: ${err instanceof Error ? err.message : String(err)}`,
    );
    return {
      schema: PROVENANCE_VERIFY_REPORT_SCHEMA,
      ok: false,
      target: opts.target,
      targetKind,
      manifestSource,
      manifestSha384,
      manifestSha256,
      signatureVerified,
      verifiedSigners,
      pqcCosigned,
      assetsChecked: 0,
      assetsFailed: 0,
      assets: [],
      errors,
    };
  }

  if (parsed.schema !== PROVENANCE_MANIFEST_SCHEMA) {
    errors.push(
      `Unexpected provenance manifest schema: ${String(parsed.schema)} (expected ${PROVENANCE_MANIFEST_SCHEMA})`,
    );
  }
  const entries =
    parsed.assets && typeof parsed.assets === "object" ? Object.entries(parsed.assets) : [];
  if (entries.length === 0) {
    errors.push("Provenance manifest contains no asset entries");
  }

  for (const [relPath, expected] of entries) {
    if (!isSafeRelativeAssetPath(relPath)) {
      const msg = `Unsafe relative asset path in provenance manifest: ${relPath}`;
      errors.push(msg);
      assetsReport.push({
        asset: relPath,
        bytes: 0,
        sha384: "",
        sha256: "",
        ok: false,
        error: msg,
      });
      continue;
    }
    try {
      let bytes: Uint8Array;
      let localAssetPath: string | undefined;
      if (targetKind === "http") {
        const resolvedAsset = new URL(relPath, httpBaseDirUrl!);
        if (resolvedAsset.origin !== httpBaseDirUrl!.origin) {
          throw new Error(`Provenance manifest asset resolved outside manifest origin: ${relPath}`);
        }
        bytes = await fetchBytesStrict(fetchImpl, resolvedAsset.href, enforceNetworkGuard);
      } else {
        localAssetPath = join(localBaseDir!, relPath);
        assertFileConfined(localBaseDir!, localAssetPath);
        bytes = new Uint8Array(readFileSync(localAssetPath));
      }
      const actualSha384 = computeSha384Sri(bytes);
      const actualSha256 = computeSha256Hex(bytes);
      const assetErrors: string[] = [];
      if (bytes.byteLength !== expected.bytes) {
        assetErrors.push(`size mismatch (expected ${expected.bytes}, got ${bytes.byteLength})`);
      }
      if (actualSha384 !== expected.sha384) {
        assetErrors.push(`SHA-384 mismatch (expected ${expected.sha384}, got ${actualSha384})`);
      }
      if (actualSha256 !== expected.sha256) {
        assetErrors.push(`SHA-256 mismatch (expected ${expected.sha256}, got ${actualSha256})`);
      }

      let c2paReport: C2paInspectionReport | undefined;
      if (opts.verifyC2pa && targetKind === "local" && localAssetPath && expected.c2pa?.signed) {
        c2paReport = inspectC2paManifest(localAssetPath, opts.c2paBinary);
        if (!c2paReport.ok) {
          assetErrors.push(`C2PA inspection failed: ${c2paReport.fatalErrors.join("; ")}`);
        }
      }

      if (assetErrors.length > 0) {
        const msg = `${relPath}: ${assetErrors.join("; ")}`;
        errors.push(msg);
        assetsReport.push({
          asset: relPath,
          bytes: bytes.byteLength,
          sha384: actualSha384,
          sha256: actualSha256,
          ok: false,
          ...(c2paReport ? { c2pa: c2paReport } : {}),
          error: msg,
        });
      } else {
        assetsReport.push({
          asset: relPath,
          bytes: bytes.byteLength,
          sha384: actualSha384,
          sha256: actualSha256,
          ok: true,
          ...(c2paReport ? { c2pa: c2paReport } : {}),
        });
      }
    } catch (err) {
      const msg = `${relPath}: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      assetsReport.push({
        asset: relPath,
        bytes: 0,
        sha384: "",
        sha256: "",
        ok: false,
        error: msg,
      });
    }
  }

  const assetsFailed = assetsReport.filter((a) => !a.ok).length;
  return {
    schema: PROVENANCE_VERIFY_REPORT_SCHEMA,
    ok: errors.length === 0 && assetsFailed === 0 && assetsReport.length > 0,
    target: opts.target,
    targetKind,
    manifestSource,
    manifestSha384,
    manifestSha256,
    signatureVerified,
    verifiedSigners,
    pqcCosigned,
    assetsChecked: assetsReport.length,
    assetsFailed,
    assets: assetsReport,
    errors,
  };
}
