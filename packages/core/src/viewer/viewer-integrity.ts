import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { assertFileConfined } from "../security/safe-path.ts";

export const VIEWER_MANIFEST_SCHEMA = "sorane-viewer-manifest/1" as const;

const SHA384_SRI_RE = /^sha384-[A-Za-z0-9+/]{64}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const SAFE_BASENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export interface ViewerManifestFileEntry {
  readonly bytes: number;
  readonly sha384: string;
  readonly sha256: string;
}

export interface ViewerIntegrityProvenance {
  readonly repo?: string;
  readonly release_tag?: string;
  readonly upstream_manifest_sha384?: string;
  readonly upstream_index_sha384?: string;
  readonly emitted_index_sha384?: string;
  readonly approved_sums_sha256?: string;
  readonly upstream_signature_file?: string;
  readonly upstream_signature_key_ids?: readonly string[];
}

export interface ViewerIntegrityManifest {
  readonly schema: typeof VIEWER_MANIFEST_SCHEMA;
  readonly viewer_id: string;
  readonly mode: "embedded" | "strict-csp";
  readonly protocol_version: number;
  readonly wasm_file?: string;
  readonly wasm_sha384?: string;
  readonly provenance?: ViewerIntegrityProvenance;
  readonly files: Readonly<Record<string, ViewerManifestFileEntry>>;
}

export interface BuiltViewerIntegrityManifest {
  readonly manifest: ViewerIntegrityManifest;
  readonly json: string;
  readonly sha384: string;
  readonly sha256: string;
}

export interface StrictViewerBundleVerificationResult {
  readonly verifiedManifest: boolean;
  readonly verifiedSha256Sums: boolean;
  readonly protocolVersion: 1 | 2;
  readonly upstreamManifestSha384?: string;
  readonly approvedSumsSha256?: string;
  readonly wasmSha384?: string;
  readonly files: Readonly<Record<string, ViewerManifestFileEntry>>;
}

export function computeSha384Sri(bytes: Uint8Array): string {
  return `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
}

export function computeSha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function isValidSha384Sri(value: string): boolean {
  return SHA384_SRI_RE.test(value);
}

export function isValidSha256Hex(value: string): boolean {
  return SHA256_HEX_RE.test(value);
}

export function sanitizePinnedSha384(raw: string | undefined, label: string): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!isValidSha384Sri(trimmed)) {
    throw new Error(
      `${label} must be a valid SHA-384 SRI digest (sha384-<64 base64 chars>), got: ${raw}`,
    );
  }
  return trimmed;
}

export function sanitizePinnedSha256(raw: string | undefined, label: string): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return undefined;
  if (!isValidSha256Hex(trimmed)) {
    throw new Error(
      `${label} must be a valid 64-character lowercase SHA-256 hex digest, got: ${raw}`,
    );
  }
  return trimmed;
}

export function formatShortIntegrityFingerprint(sri: string): string {
  if (sri.startsWith("sha384-") && sri.length > 20) {
    const body = sri.slice("sha384-".length);
    return `sha384-${body.slice(0, 8)}…${body.slice(-6)}`;
  }
  return sri;
}

export function entryFromBytes(bytes: Uint8Array): ViewerManifestFileEntry {
  return {
    bytes: bytes.byteLength,
    sha384: computeSha384Sri(bytes),
    sha256: computeSha256Hex(bytes),
  };
}

export function buildViewerIntegrityManifest(opts: {
  readonly viewerId: string;
  readonly mode: "embedded" | "strict-csp";
  readonly protocolVersion: number;
  readonly files: Readonly<Record<string, Uint8Array | ViewerManifestFileEntry>>;
  readonly wasmFile?: string;
  readonly provenance?: ViewerIntegrityProvenance;
}): BuiltViewerIntegrityManifest {
  const sortedEntries: Record<string, ViewerManifestFileEntry> = {};
  for (const key of Object.keys(opts.files).sort()) {
    const val = opts.files[key]!;
    sortedEntries[key] = val instanceof Uint8Array ? entryFromBytes(val) : val;
  }
  const wasmSha384 = opts.wasmFile ? sortedEntries[opts.wasmFile]?.sha384 : undefined;
  const provenanceEntries = opts.provenance
    ? Object.fromEntries(Object.entries(opts.provenance).filter(([, v]) => v !== undefined))
    : undefined;
  const hasProvenance = provenanceEntries && Object.keys(provenanceEntries).length > 0;

  const manifest: ViewerIntegrityManifest = {
    schema: VIEWER_MANIFEST_SCHEMA,
    viewer_id: opts.viewerId,
    mode: opts.mode,
    protocol_version: opts.protocolVersion,
    ...(opts.wasmFile ? { wasm_file: opts.wasmFile } : {}),
    ...(wasmSha384 ? { wasm_sha384: wasmSha384 } : {}),
    ...(hasProvenance ? { provenance: provenanceEntries as ViewerIntegrityProvenance } : {}),
    files: sortedEntries,
  };
  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  const jsonBytes = Buffer.from(json, "utf8");
  return {
    manifest,
    json,
    sha384: computeSha384Sri(jsonBytes),
    sha256: computeSha256Hex(jsonBytes),
  };
}

export function parseSha256Sums(
  text: string,
): readonly { readonly sha256: string; readonly name: string }[] {
  const out: { sha256: string; name: string }[] = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    if (!line) continue;
    const match = /^([0-9a-f]{64})[ \t]{2,}(.+)$/.exec(line);
    if (!match) {
      throw new Error(`Invalid SHA256SUMS.txt line ${i + 1}: expected "<64-hex>  <filename>"`);
    }
    const sha256 = match[1]!;
    const name = match[2]!.trim();
    if (!SAFE_BASENAME_RE.test(name) || name.includes("..")) {
      throw new Error(`Unsafe filename in SHA256SUMS.txt line ${i + 1}: ${name}`);
    }
    if (seen.has(name)) {
      throw new Error(`Duplicate entry in SHA256SUMS.txt: ${name}`);
    }
    seen.add(name);
    out.push({ sha256, name });
  }
  if (out.length === 0) {
    throw new Error("SHA256SUMS.txt is empty");
  }
  return out;
}

/**
 * Verify a `strict_viewer` source bundle against its upstream `manifest.json`, `SHA256SUMS.txt`,
 * and any operator-pinned `expectedManifestSha384` / `approvedSumsSha256` digests.
 * Fails closed on any missing pinned file, hash mismatch, or byte-size drift.
 */
export function verifyStrictViewerSourceBundle(opts: {
  readonly srcDir: string;
  readonly projectRootReal: string;
  readonly requiredFiles: readonly string[];
  readonly optionalFiles: readonly string[];
  readonly expectedManifestSha384?: string;
  readonly approvedSumsSha256?: string;
  readonly verifyManifest?: boolean;
}): StrictViewerBundleVerificationResult {
  const expectedManifest = sanitizePinnedSha384(
    opts.expectedManifestSha384,
    "build.viewer.gov_xml.strict_viewer.expected_manifest_sha384",
  );
  const expectedSums = sanitizePinnedSha256(
    opts.approvedSumsSha256,
    "build.viewer.gov_xml.strict_viewer.approved_sums_sha256",
  );
  const shouldVerify = opts.verifyManifest !== false;
  if (!shouldVerify && (expectedManifest || expectedSums)) {
    throw new Error(
      "strict_viewer verify_manifest cannot be disabled when expected_manifest_sha384 or approved_sums_sha256 is pinned",
    );
  }

  const fileBytes = new Map<string, Uint8Array>();
  const fileEntries: Record<string, ViewerManifestFileEntry> = {};

  const readConfinedAsset = (name: string): Uint8Array => {
    const cached = fileBytes.get(name);
    if (cached) return cached;
    if (!SAFE_BASENAME_RE.test(name) || name.includes("..")) {
      throw new Error(`Unsafe strict_viewer asset filename: ${name}`);
    }
    const candidate = join(opts.srcDir, name);
    if (!existsSync(candidate)) {
      throw new Error(`Strict-CSP viewer bundle is missing file "${name}"`);
    }
    const realPath = assertFileConfined(
      opts.projectRootReal,
      candidate,
      "strict_viewer.source_dir",
    );
    if (!statSync(realPath).isFile()) {
      throw new Error(`Strict-CSP viewer bundle entry is not a regular file: "${name}"`);
    }
    const bytes = readFileSync(realPath);
    fileBytes.set(name, bytes);
    fileEntries[name] = entryFromBytes(bytes);
    return bytes;
  };

  for (const name of opts.requiredFiles) {
    readConfinedAsset(name);
  }
  for (const name of opts.optionalFiles) {
    if (existsSync(join(opts.srcDir, name))) {
      readConfinedAsset(name);
    }
  }

  let verifiedManifest = false;
  let protocolVersion: 1 | 2 = 1;
  let upstreamManifestSha384: string | undefined;
  const manifestPath = join(opts.srcDir, "manifest.json");
  if (existsSync(manifestPath)) {
    const manifestBytes = readConfinedAsset("manifest.json");
    upstreamManifestSha384 = computeSha384Sri(manifestBytes);
    if (expectedManifest && upstreamManifestSha384 !== expectedManifest) {
      throw new Error(
        `strict_viewer manifest.json SHA-384 mismatch: expected ${expectedManifest}, got ${upstreamManifestSha384}`,
      );
    }
    if (shouldVerify) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(Buffer.from(manifestBytes).toString("utf8"));
      } catch (err) {
        throw new Error(
          `strict_viewer manifest.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("strict_viewer manifest.json must be a JSON object");
      }
      const parsedObj = parsed as {
        files?: unknown;
        embed_protocol_version?: unknown;
        protocol_version?: unknown;
      };
      if (parsedObj.embed_protocol_version === 2 || parsedObj.protocol_version === 2) {
        protocolVersion = 2;
      }
      const filesObj = parsedObj.files;
      if (!filesObj || typeof filesObj !== "object" || Array.isArray(filesObj)) {
        throw new Error("strict_viewer manifest.json is missing a valid files object");
      }
      const entries = Object.entries(filesObj as Record<string, unknown>);
      if (entries.length === 0) {
        throw new Error("strict_viewer manifest.json declares zero files");
      }
      const manifestedNames = new Set<string>();
      for (const [name, metaRaw] of entries) {
        if (!metaRaw || typeof metaRaw !== "object" || Array.isArray(metaRaw)) {
          throw new Error(`strict_viewer manifest.json has invalid entry for "${name}"`);
        }
        const meta = metaRaw as {
          bytes?: unknown;
          sha256?: unknown;
          integrity?: unknown;
          sha384?: unknown;
        };
        const actualBytes = readConfinedAsset(name);
        const actualEntry = fileEntries[name]!;
        if (typeof meta.bytes === "number" && meta.bytes !== actualEntry.bytes) {
          throw new Error(
            `strict_viewer "${name}" byte length mismatch: manifest declares ${meta.bytes}, got ${actualEntry.bytes}`,
          );
        }
        if (typeof meta.sha256 === "string" && meta.sha256.toLowerCase() !== actualEntry.sha256) {
          throw new Error(
            `strict_viewer "${name}" SHA-256 mismatch: manifest declares ${meta.sha256}, got ${actualEntry.sha256}`,
          );
        }
        const declaredSri =
          typeof meta.integrity === "string"
            ? meta.integrity
            : typeof meta.sha384 === "string"
              ? meta.sha384
              : undefined;
        if (!declaredSri || !isValidSha384Sri(declaredSri)) {
          throw new Error(
            `strict_viewer manifest.json is missing valid SHA-384 integrity for "${name}"`,
          );
        }
        if (declaredSri !== actualEntry.sha384) {
          throw new Error(
            `strict_viewer "${name}" SHA-384 mismatch: manifest declares ${declaredSri}, got ${actualEntry.sha384}`,
          );
        }
        manifestedNames.add(name);
        // Keep compiler happy when actualBytes was used to populate fileEntries.
        void actualBytes;
      }
      const unmanifestedMetadata = new Set([
        "manifest.json",
        "manifest.json.sig.json",
        "SHA256SUMS.txt",
      ]);
      for (const presentName of fileBytes.keys()) {
        if (unmanifestedMetadata.has(presentName) || presentName.endsWith(".sig.json")) continue;
        if (!manifestedNames.has(presentName)) {
          throw new Error(
            `strict_viewer bundle contains file "${presentName}" that is not covered by manifest.json`,
          );
        }
      }
      verifiedManifest = true;
    }
  } else if (expectedManifest) {
    throw new Error(
      "build.viewer.gov_xml.strict_viewer.expected_manifest_sha384 is configured, but source_dir is missing manifest.json",
    );
  }

  let verifiedSha256Sums = false;
  let approvedSumsSha256: string | undefined;
  const sumsPath = join(opts.srcDir, "SHA256SUMS.txt");
  if (existsSync(sumsPath)) {
    const sumsBytes = readConfinedAsset("SHA256SUMS.txt");
    approvedSumsSha256 = computeSha256Hex(sumsBytes);
    if (expectedSums && approvedSumsSha256 !== expectedSums) {
      throw new Error(
        `strict_viewer SHA256SUMS.txt SHA-256 mismatch: expected ${expectedSums}, got ${approvedSumsSha256}`,
      );
    }
    if (shouldVerify) {
      const parsedSums = parseSha256Sums(Buffer.from(sumsBytes).toString("utf8"));
      for (const { sha256, name } of parsedSums) {
        readConfinedAsset(name);
        const actual = fileEntries[name]!;
        if (actual.sha256 !== sha256) {
          throw new Error(
            `strict_viewer "${name}" SHA-256 mismatch against SHA256SUMS.txt: expected ${sha256}, got ${actual.sha256}`,
          );
        }
      }
      verifiedSha256Sums = true;
    }
  } else if (expectedSums) {
    throw new Error(
      "build.viewer.gov_xml.strict_viewer.approved_sums_sha256 is configured, but source_dir is missing SHA256SUMS.txt",
    );
  }

  const wasmSha384 = fileEntries["sorane_xml_bg.wasm"]?.sha384;
  return {
    verifiedManifest,
    verifiedSha256Sums,
    protocolVersion,
    ...(upstreamManifestSha384 ? { upstreamManifestSha384 } : {}),
    ...(approvedSumsSha256 ? { approvedSumsSha256 } : {}),
    ...(wasmSha384 ? { wasmSha384 } : {}),
    files: fileEntries,
  };
}
