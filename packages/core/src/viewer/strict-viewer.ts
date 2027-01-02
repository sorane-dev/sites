import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  GovXmlFontBundleConfig,
  GovXmlStrictViewerConfig,
  GovXmlStrictViewerTrustedKeyConfig,
  GovXmlXslCatalogConfig,
} from "../config/config.ts";
import { escapeXml } from "../security/html-escape.ts";
import { assertFileConfined, resolveConfinedPath } from "../security/safe-path.ts";
import { isStrictCspViewerHtmlHead } from "../security/security-headers.ts";
import {
  buildViewerIntegrityManifest,
  computeSha384Sri,
  entryFromBytes,
  VIEWER_MANIFEST_SCHEMA,
  verifyStrictViewerSourceBundle,
  type ViewerManifestFileEntry,
} from "./viewer-integrity.ts";
import {
  verifyViewerManifestSignatureSync,
  type TrustedViewerPublicKey,
  type ViewerSignatureAlgorithm,
} from "./viewer-signature.ts";

export { computeSha384Sri };

const SAFE_MOUNT_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/;
const SAFE_SAME_ORIGIN_PATH_RE = /^\/(?!\/)[^\s"'<>\\$`\x00-\x1f\x7f]{1,256}$/;
const SAFE_DATA_ATTR_NAME_RE = /^data-[a-z0-9-]+$/i;

export interface XslCatalogManifestEntry {
  readonly id: string;
  readonly kind: "xsl" | "xml_view";
  readonly label: string;
  readonly url: string;
  readonly sha384: string;
  readonly stylesheet_href?: string;
  readonly form_id?: string;
  readonly root_tag?: string;
  readonly namespace?: string;
}

export interface XslCatalogManifest {
  readonly version: 1;
  readonly entries: readonly XslCatalogManifestEntry[];
}

export interface FontBundleChunkEntry {
  readonly id: string;
  readonly url: string;
  readonly sha384: string;
  readonly unicode_range?: string;
  readonly bases?: readonly string[];
}

export interface FontBundleManifest {
  readonly family: string;
  readonly version: string;
  readonly chunks: readonly FontBundleChunkEntry[];
}

export interface EmittedStrictViewerResult {
  readonly mountPath: string;
  readonly indexWebPath: string;
  readonly embedParentOrigin?: string;
  readonly copiedFiles: readonly string[];
  readonly siteManifestWebPath: string;
  readonly siteManifestSha384: string;
  readonly protocolVersion: 1 | 2;
  readonly upstreamManifestSha384?: string;
  readonly approvedSumsSha256?: string;
  readonly wasmSha384?: string;
  readonly verifiedManifest: boolean;
  readonly verifiedSha256Sums: boolean;
  readonly verifiedSignature: boolean;
  readonly signatureKeyIds?: readonly string[];
}

export interface EmittedXslCatalogResult {
  readonly outDirRel: string;
  readonly manifestWebPath: string;
  readonly entryCount: number;
}

export interface EmittedFontBundleResult {
  readonly outDirRel: string;
  readonly manifestWebPath: string;
  readonly chunkCount: number;
}

export function sanitizeMountSubdir(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? fallback).replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
  if (
    !cleaned ||
    !SAFE_MOUNT_RE.test(cleaned) ||
    cleaned.split("/").some((seg) => seg === "" || seg === "." || seg === "..")
  ) {
    throw new Error(`Invalid output subdirectory: ${raw ?? fallback}`);
  }
  return cleaned;
}

export function sanitizeSameOriginEndpoint(
  raw: string | undefined,
  label: string,
): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!SAFE_SAME_ORIGIN_PATH_RE.test(trimmed)) {
    throw new Error(
      `${label} must be a same-origin root-relative path starting with '/' (got: ${raw})`,
    );
  }
  return trimmed;
}

export function sanitizeEmbedOrigin(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/[\r\n\x00-\x1f\x7f"'<>]/.test(trimmed)) {
    throw new Error(`Invalid embed_parent_origin: ${raw}`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid embed_parent_origin URL: ${raw}`);
  }
  const isLocalHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (parsed.username || parsed.password || (parsed.protocol !== "https:" && !isLocalHttp)) {
    throw new Error(
      `embed_parent_origin must be an https:// (or localhost http://) origin: ${raw}`,
    );
  }
  return parsed.origin;
}

function resolveConfinedDir(rootDir: string, relDir: string, label: string): string {
  return resolveConfinedPath(rootDir, relDir, label, "directory");
}

const escapeAttr = escapeXml;

/**
 * Safely apply zero-trust same-origin data-* attributes onto the opening `<html>` tag
 * of a Strict-CSP `viewer-strict/index.html` without introducing inline scripts/styles
 * or breaking external `<link>` / `<script>` SRI hashes.
 */
export function applyStrictViewerDataAttributes(
  indexHtml: string,
  attrs: Readonly<Record<string, string | undefined>>,
): string {
  const openTagMatch = /<html\b[^>]*>/i.exec(indexHtml);
  if (!openTagMatch) {
    throw new Error("Strict-CSP viewer index.html is missing an opening <html> tag.");
  }
  let tag = openTagMatch[0];
  for (const [name, value] of Object.entries(attrs)) {
    if (!value) continue;
    if (!SAFE_DATA_ATTR_NAME_RE.test(name)) {
      throw new Error(`Invalid strict_viewer data attribute name: ${name}`);
    }
    const attrPattern = new RegExp(`\\s${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`, "gi");
    tag = tag.replace(attrPattern, "");
    const rendered = ` ${name}="${escapeAttr(value)}">`;
    tag = tag.replace(/>$/, () => rendered);
  }
  return (
    indexHtml.slice(0, openTagMatch.index) +
    tag +
    indexHtml.slice(openTagMatch.index + openTagMatch[0].length)
  );
}

/**
 * Build a deterministic SHA-384 SRI XSL / `xml_view` catalog manifest and copy catalog files
 * into `dist/<out_dir>/`. Output format is 100% compatible with `sorane-dev/xml`'s
 * `scripts/build-xsl-catalog.mjs` and `createXslCatalogClient`.
 */
export function emitXslCatalog(opts: {
  readonly projectDir: string;
  readonly outDir: string;
  readonly config: GovXmlXslCatalogConfig;
}): EmittedXslCatalogResult {
  const srcDir = resolveConfinedDir(
    opts.projectDir,
    opts.config.source_dir,
    "xsl_catalog.source_dir",
  );
  const outDirRel = sanitizeMountSubdir(opts.config.out_dir, "api/xsl-catalog");
  const destDir = join(opts.outDir, outDirRel);
  mkdirSync(destDir, { recursive: true });

  const normalizedBase = `/${outDirRel}`;
  const names = readdirSync(srcDir).sort();
  const nameSet = new Set(names);
  const entries: XslCatalogManifestEntry[] = [];

  const projectRootReal = realpathSync(resolve(opts.projectDir));
  for (const name of names) {
    if (name === "manifest.json" || name.endsWith(".meta.json")) continue;
    const filePath = assertFileConfined(projectRootReal, join(srcDir, name), "xsl_catalog");
    const info = statSync(filePath);
    if (!info.isFile()) continue;

    const ext = extname(name).toLowerCase();
    if (ext !== ".json" && ext !== ".xsl" && ext !== ".xslt") continue;
    const stem = basename(name, extname(name));
    const bytes = readFileSync(filePath);
    const sha384 = computeSha384Sri(bytes);

    if (ext === ".json") {
      const view = JSON.parse(bytes.toString("utf8")) as Record<string, unknown>;
      const root = (view.root && typeof view.root === "object" ? view.root : {}) as Record<
        string,
        unknown
      >;
      const rootTag =
        typeof root.name === "string"
          ? root.name
          : Array.isArray(root.names) && typeof root.names[0] === "string"
            ? root.names[0]
            : "";
      const namespace = typeof root.namespace === "string" ? root.namespace : "";
      const id = String(view.id || stem);
      copyFileSync(filePath, join(destDir, name));
      entries.push({
        id,
        kind: "xml_view",
        label: String(view.title || id),
        url: `${normalizedBase}/${name}`,
        sha384,
        form_id: id,
        ...(rootTag ? { root_tag: rootTag } : {}),
        ...(namespace ? { namespace } : {}),
      });
    } else {
      let meta: Record<string, unknown> = {};
      const sidecar = `${stem}.meta.json`;
      if (nameSet.has(sidecar)) {
        const sidecarPath = assertFileConfined(
          projectRootReal,
          join(srcDir, sidecar),
          "xsl_catalog",
        );
        meta = JSON.parse(readFileSync(sidecarPath, "utf8")) as Record<string, unknown>;
      }
      const id = String(meta.id || stem);
      copyFileSync(filePath, join(destDir, name));
      entries.push({
        id,
        kind: "xsl",
        label: String(meta.label || id),
        url: `${normalizedBase}/${name}`,
        sha384,
        stylesheet_href: String(meta.stylesheet_href || name),
        ...(meta.form_id ? { form_id: String(meta.form_id) } : {}),
        ...(meta.root_tag ? { root_tag: String(meta.root_tag) } : {}),
        ...(meta.namespace ? { namespace: String(meta.namespace) } : {}),
      });
    }
  }

  const manifest: XslCatalogManifest = { version: 1, entries };
  writeFileSync(join(destDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return {
    outDirRel,
    manifestWebPath: `${normalizedBase}/manifest.json`,
    entryCount: entries.length,
  };
}

/**
 * Validate and deploy a static Bunsen Mincho WOFF2 chunk bundle (`bunsen-manifest.json` or
 * `manifest.json` + `.woff2` chunks) into `dist/<out_dir>/`. Verifies existing SHA-384 hashes
 * and fills missing chunk hashes deterministically.
 */
export function emitFontBundle(opts: {
  readonly projectDir: string;
  readonly outDir: string;
  readonly config: GovXmlFontBundleConfig;
}): EmittedFontBundleResult {
  const srcDir = resolveConfinedDir(
    opts.projectDir,
    opts.config.source_dir,
    "font_bundle.source_dir",
  );
  const outDirRel = sanitizeMountSubdir(opts.config.out_dir, "fonts/bunsen");
  const destDir = join(opts.outDir, outDirRel);
  mkdirSync(destDir, { recursive: true });

  const manifestName = existsSync(join(srcDir, "bunsen-manifest.json"))
    ? "bunsen-manifest.json"
    : existsSync(join(srcDir, "manifest.json"))
      ? "manifest.json"
      : "";
  if (!manifestName) {
    throw new Error(
      `font_bundle.source_dir must contain bunsen-manifest.json or manifest.json: ${opts.config.source_dir}`,
    );
  }

  const projectRootReal = realpathSync(resolve(opts.projectDir));
  const manifestPath = assertFileConfined(
    projectRootReal,
    join(srcDir, manifestName),
    "font_bundle",
  );
  const rawManifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    family?: unknown;
    version?: unknown;
    chunks?: unknown;
  };
  if (!Array.isArray(rawManifest.chunks)) {
    throw new Error(`Invalid font bundle manifest (${manifestName}): missing chunks array.`);
  }

  const normalizedBase = `/${outDirRel}`;
  const chunks: FontBundleChunkEntry[] = [];
  for (const item of rawManifest.chunks) {
    if (!item || typeof item !== "object") {
      throw new Error(`Invalid chunk entry in ${manifestName}.`);
    }
    const entry = item as Record<string, unknown>;
    const rawFile =
      typeof entry.file === "string"
        ? entry.file
        : typeof entry.url === "string"
          ? basename(entry.url)
          : "";
    if (
      !rawFile ||
      rawFile.includes("/") ||
      rawFile.includes("\\") ||
      rawFile.includes("..") ||
      extname(rawFile).toLowerCase() !== ".woff2"
    ) {
      throw new Error(
        `Invalid chunk filename in ${manifestName} (expected .woff2): ${String(rawFile)}`,
      );
    }
    const chunkCandidate = join(srcDir, rawFile);
    if (!existsSync(chunkCandidate)) {
      throw new Error(`Font bundle chunk file not found: ${rawFile}`);
    }
    const chunkSrc = assertFileConfined(projectRootReal, chunkCandidate, "font_bundle");
    if (!statSync(chunkSrc).isFile()) {
      throw new Error(`Font bundle chunk file not found: ${rawFile}`);
    }
    const bytes = readFileSync(chunkSrc);
    const actualSha384 = computeSha384Sri(bytes);
    if (typeof entry.sha384 === "string" && entry.sha384.trim().length > 0) {
      if (entry.sha384.trim() !== actualSha384) {
        throw new Error(
          `Font bundle chunk SHA-384 mismatch for ${rawFile}: expected ${entry.sha384}, got ${actualSha384}`,
        );
      }
    }
    copyFileSync(chunkSrc, join(destDir, rawFile));
    const bases = Array.isArray(entry.bases)
      ? entry.bases
          .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
          .map((b) => b.trim().toUpperCase())
      : undefined;
    chunks.push({
      id:
        typeof entry.id === "string" && entry.id.trim()
          ? entry.id.trim()
          : basename(rawFile, extname(rawFile)),
      url: `${normalizedBase}/${rawFile}`,
      sha384: actualSha384,
      ...(typeof entry.unicode_range === "string" && entry.unicode_range.trim()
        ? { unicode_range: entry.unicode_range.trim() }
        : {}),
      ...(bases && bases.length > 0 ? { bases } : {}),
    });
  }

  const outManifest: FontBundleManifest = {
    family:
      typeof rawManifest.family === "string" && rawManifest.family.trim()
        ? rawManifest.family.trim()
        : "Bunsen Mincho",
    version:
      typeof rawManifest.version === "string" && rawManifest.version.trim()
        ? rawManifest.version.trim()
        : "1.0",
    chunks,
  };
  writeFileSync(join(destDir, manifestName), `${JSON.stringify(outManifest, null, 2)}\n`, "utf8");
  return {
    outDirRel,
    manifestWebPath: `${normalizedBase}/${manifestName}`,
    chunkCount: chunks.length,
  };
}

export const REQUIRED_STRICT_VIEWER_FILES = [
  "index.html",
  "viewer.css",
  "viewer.mjs",
  "worker.js",
  "sorane_xml.js",
  "sorane_xml_bg.wasm",
] as const;

export const OPTIONAL_STRICT_VIEWER_FILES = [
  "public-trust.json",
  "licenses.txt",
  "manifest.json",
  "manifest.json.sig.json",
  "SHA256SUMS.txt",
  "embed-sdk.mjs",
  "embed-sdk.d.mts",
] as const;

const SAFE_SIG_BASENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export interface StrictViewerSignatureVerificationResult {
  readonly verifiedSignature: boolean;
  readonly signatureFileName?: string;
  readonly signatureKeyIds: readonly string[];
}

/**
 * Fail-closed verification of a detached `sorane-viewer-signature/1` envelope over upstream
 * `manifest.json` inside `strict_viewer.source_dir` against operator-pinned `trusted_public_keys`.
 */
export function verifyStrictViewerTrustedSignature(opts: {
  readonly projectDir: string;
  readonly projectRootReal: string;
  readonly srcDir: string;
  readonly signatureFile?: string;
  readonly trustedPublicKeys?: readonly GovXmlStrictViewerTrustedKeyConfig[];
  readonly requireAllAlgorithms?: boolean;
}): StrictViewerSignatureVerificationResult {
  const hasTrustedKeys = Array.isArray(opts.trustedPublicKeys) && opts.trustedPublicKeys.length > 0;
  const hasSigFile = typeof opts.signatureFile === "string" && opts.signatureFile.trim().length > 0;
  if (!hasTrustedKeys && !hasSigFile) {
    return { verifiedSignature: false, signatureKeyIds: [] };
  }
  if (!hasTrustedKeys) {
    throw new Error(
      "build.viewer.gov_xml.strict_viewer.signature_file requires at least one entry in trusted_public_keys",
    );
  }
  const sigFileName = hasSigFile ? opts.signatureFile!.trim() : "manifest.json.sig.json";
  if (!SAFE_SIG_BASENAME_RE.test(sigFileName) || sigFileName.includes("..")) {
    throw new Error(`Invalid strict_viewer.signature_file filename: ${sigFileName}`);
  }
  const manifestPath = join(opts.srcDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(
      "build.viewer.gov_xml.strict_viewer.trusted_public_keys is configured, but source_dir is missing manifest.json",
    );
  }
  const realManifestPath = assertFileConfined(
    opts.projectRootReal,
    manifestPath,
    "strict_viewer.source_dir",
  );
  const manifestBytes = new Uint8Array(readFileSync(realManifestPath));

  const sigPath = join(opts.srcDir, sigFileName);
  if (!existsSync(sigPath)) {
    throw new Error(
      `strict_viewer detached signature file not found in source_dir: "${sigFileName}"`,
    );
  }
  const realSigPath = assertFileConfined(
    opts.projectRootReal,
    sigPath,
    "strict_viewer.signature_file",
  );
  if (!statSync(realSigPath).isFile()) {
    throw new Error(`strict_viewer.signature_file is not a regular file: "${sigFileName}"`);
  }

  let rawEnvelope: unknown;
  try {
    rawEnvelope = JSON.parse(readFileSync(realSigPath, "utf8"));
  } catch (err) {
    throw new Error(
      `strict_viewer signature file "${sigFileName}" is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const trustedKeys: TrustedViewerPublicKey[] = opts.trustedPublicKeys!.map((entry, idx) => {
    const alg: ViewerSignatureAlgorithm = entry.algorithm ?? "Ed25519";
    let publicKey = "";
    if (entry.public_key_file && entry.public_key_file.trim()) {
      const keyFilePath = resolveConfinedPath(
        opts.projectDir,
        entry.public_key_file.trim(),
        `strict_viewer.trusted_public_keys[${idx}].public_key_file`,
        "file",
      );
      publicKey = readFileSync(keyFilePath, "utf8").trim();
    } else if (entry.public_key_pem && entry.public_key_pem.trim()) {
      publicKey = entry.public_key_pem.trim();
    } else if (entry.public_key_spki_b64 && entry.public_key_spki_b64.trim()) {
      publicKey = entry.public_key_spki_b64.trim();
    } else {
      throw new Error(
        `strict_viewer.trusted_public_keys[${idx}] must specify public_key_pem, public_key_spki_b64, or public_key_file`,
      );
    }
    return {
      ...(entry.key_id ? { keyId: entry.key_id } : {}),
      alg,
      publicKey,
    };
  });

  const requiredAlgorithms = opts.requireAllAlgorithms
    ? [...new Set(trustedKeys.map((k) => k.alg))]
    : undefined;

  const result = verifyViewerManifestSignatureSync(manifestBytes, rawEnvelope, trustedKeys, {
    expectedManifestSchema: VIEWER_MANIFEST_SCHEMA,
    requireAllAlgorithms: requiredAlgorithms,
  });
  if (!result.ok) {
    throw new Error(
      `strict_viewer detached signature verification failed: ${result.errors.join("; ")}`,
    );
  }

  return {
    verifiedSignature: true,
    signatureFileName: sigFileName,
    signatureKeyIds: result.verifiedSignatures.map((s) => `${s.alg}:${s.keyId}`),
  };
}

/**
 * Copy a pre-built Strict-CSP split `@sorane/xml` viewer bundle into `dist/<mount_path>/`
 * after verifying upstream `manifest.json` / `SHA256SUMS.txt`, any operator-pinned digests
 * (`expected_manifest_sha384`, `approved_sums_sha256`), and optional detached signatures
 * (`trusted_public_keys` / `signature_file`), wire declared same-origin cooperation hooks,
 * and emit `site-viewer-manifest.json` (`sorane-viewer-manifest/1`).
 */
export function emitStrictViewerBundle(opts: {
  readonly projectDir: string;
  readonly outDir: string;
  readonly config: GovXmlStrictViewerConfig;
  readonly autoFontBundlePath?: string;
  readonly autoXslCatalogPath?: string;
}): EmittedStrictViewerResult {
  if (!opts.config.source_dir) {
    throw new Error(
      "build.viewer.gov_xml.strict_viewer.source_dir is required when strict_viewer is enabled.",
    );
  }
  const projectRootReal = realpathSync(resolve(opts.projectDir));
  const srcDir = resolveConfinedDir(
    opts.projectDir,
    opts.config.source_dir,
    "strict_viewer.source_dir",
  );
  const mountPath = sanitizeMountSubdir(opts.config.mount_path, "viewer-strict");

  // Fail closed before creating or writing anything into dist/ if upstream digests or signatures fail verification.
  const verified = verifyStrictViewerSourceBundle({
    srcDir,
    projectRootReal,
    requiredFiles: REQUIRED_STRICT_VIEWER_FILES,
    optionalFiles: OPTIONAL_STRICT_VIEWER_FILES,
    expectedManifestSha384: opts.config.expected_manifest_sha384,
    approvedSumsSha256: opts.config.approved_sums_sha256,
    verifyManifest: opts.config.verify_manifest,
  });
  const sigVerification = verifyStrictViewerTrustedSignature({
    projectDir: opts.projectDir,
    projectRootReal,
    srcDir,
    signatureFile: opts.config.signature_file,
    trustedPublicKeys: opts.config.trusted_public_keys,
    requireAllAlgorithms: opts.config.require_all_algorithms,
  });

  const rawIndex = readFileSync(
    assertFileConfined(projectRootReal, join(srcDir, "index.html"), "strict_viewer.source_dir"),
    "utf8",
  );
  if (!isStrictCspViewerHtmlHead(rawIndex.slice(0, 4096))) {
    throw new Error(
      `strict_viewer.source_dir/index.html does not match the Strict-CSP @sorane/xml viewer contract (expected data-viewer-mode="strict-csp" and zero 'unsafe-inline').`,
    );
  }

  const revocationProxy = sanitizeSameOriginEndpoint(
    opts.config.revocation_proxy,
    "strict_viewer.revocation_proxy",
  );
  const tsaProxy = sanitizeSameOriginEndpoint(opts.config.tsa_proxy, "strict_viewer.tsa_proxy");
  const fontBundle =
    sanitizeSameOriginEndpoint(opts.config.font_bundle, "strict_viewer.font_bundle") ??
    opts.autoFontBundlePath;
  const fontProxy = sanitizeSameOriginEndpoint(opts.config.font_proxy, "strict_viewer.font_proxy");
  const xslCatalog =
    sanitizeSameOriginEndpoint(opts.config.xsl_catalog, "strict_viewer.xsl_catalog") ??
    opts.autoXslCatalogPath;
  const auditTelemetry = sanitizeSameOriginEndpoint(
    opts.config.audit_telemetry,
    "strict_viewer.audit_telemetry",
  );
  const embedParentOrigin = sanitizeEmbedOrigin(opts.config.embed_parent_origin);

  const updatedIndex = applyStrictViewerDataAttributes(rawIndex, {
    "data-revocation-proxy": revocationProxy,
    "data-tsa-proxy": tsaProxy,
    "data-font-bundle": fontBundle,
    "data-font-proxy": fontProxy,
    "data-xsl-catalog": xslCatalog,
    "data-audit-telemetry": auditTelemetry,
    "data-embed-parent-origin": embedParentOrigin,
  });

  const destDir = join(opts.outDir, mountPath);
  mkdirSync(destDir, { recursive: true });

  const copiedFiles: string[] = [];
  const emittedFileEntries: Record<string, ViewerManifestFileEntry> = {};
  const updatedIndexBytes = Buffer.from(updatedIndex, "utf8");
  writeFileSync(join(destDir, "index.html"), updatedIndexBytes);
  copiedFiles.push("index.html");
  emittedFileEntries["index.html"] = entryFromBytes(updatedIndexBytes);

  const copyCandidates = new Set<string>([
    ...REQUIRED_STRICT_VIEWER_FILES.slice(1),
    ...OPTIONAL_STRICT_VIEWER_FILES,
  ]);
  if (sigVerification.signatureFileName) {
    copyCandidates.add(sigVerification.signatureFileName);
  }
  for (const name of copyCandidates) {
    const srcPath = join(srcDir, name);
    if (!existsSync(srcPath)) continue;
    const realSrc = assertFileConfined(projectRootReal, srcPath, "strict_viewer.source_dir");
    if (!statSync(realSrc).isFile()) continue;
    copyFileSync(realSrc, join(destDir, name));
    copiedFiles.push(name);
    emittedFileEntries[name] = verified.files[name] ?? entryFromBytes(readFileSync(realSrc));
  }

  const siteManifest = buildViewerIntegrityManifest({
    viewerId: "@sorane/xml-strict-viewer",
    mode: "strict-csp",
    protocolVersion: verified.protocolVersion,
    wasmFile: "sorane_xml_bg.wasm",
    files: emittedFileEntries,
    provenance: {
      repo: "sorane-dev/xml",
      upstream_manifest_sha384: verified.upstreamManifestSha384,
      upstream_index_sha384: verified.files["index.html"]?.sha384,
      emitted_index_sha384: emittedFileEntries["index.html"]!.sha384,
      approved_sums_sha256: verified.approvedSumsSha256,
      ...(sigVerification.signatureFileName
        ? { upstream_signature_file: sigVerification.signatureFileName }
        : {}),
      ...(sigVerification.signatureKeyIds.length > 0
        ? { upstream_signature_key_ids: sigVerification.signatureKeyIds }
        : {}),
    },
  });
  writeFileSync(join(destDir, "site-viewer-manifest.json"), siteManifest.json, "utf8");
  copiedFiles.push("site-viewer-manifest.json");

  return {
    mountPath,
    indexWebPath: `/${mountPath}/index.html`,
    ...(embedParentOrigin ? { embedParentOrigin } : {}),
    copiedFiles,
    siteManifestWebPath: `/${mountPath}/site-viewer-manifest.json`,
    siteManifestSha384: siteManifest.sha384,
    protocolVersion: verified.protocolVersion,
    ...(verified.upstreamManifestSha384
      ? { upstreamManifestSha384: verified.upstreamManifestSha384 }
      : {}),
    ...(verified.approvedSumsSha256 ? { approvedSumsSha256: verified.approvedSumsSha256 } : {}),
    ...(verified.wasmSha384 ? { wasmSha384: verified.wasmSha384 } : {}),
    verifiedManifest: verified.verifiedManifest,
    verifiedSha256Sums: verified.verifiedSha256Sums,
    verifiedSignature: sigVerification.verifiedSignature,
    ...(sigVerification.signatureKeyIds.length > 0
      ? { signatureKeyIds: sigVerification.signatureKeyIds }
      : {}),
  };
}

export interface EmittedXmlSchemasResult {
  readonly outDirRel: string;
  readonly files: readonly string[];
}

function bundledXmlSchemasDir(): string {
  return fileURLToPath(new URL("../../assets/gov-xml-viewer/schemas", import.meta.url).href);
}

/**
 * Emit the 9 bundled official `@sorane/xml` Draft 2020-12 JSON Schemas into `dist/<out_dir>/`
 * (default: `dist/schemas/*.schema.json`) so canonical `$id` URIs such as
 * `https://sorane.dev/schemas/gov-document.schema.json` and
 * `https://sorane.dev/schemas/render-envelope.schema.json` resolve directly, alongside an
 * `index.json` directory listing with SHA-384 digests.
 */
export function emitXmlSchemas(opts: {
  readonly outDir: string;
  readonly outSubdir?: string;
}): EmittedXmlSchemasResult {
  const srcDir = bundledXmlSchemasDir();
  const outDirRel = sanitizeMountSubdir(opts.outSubdir, "schemas");
  const destDir = join(opts.outDir, outDirRel);
  mkdirSync(destDir, { recursive: true });

  const schemaNames = readdirSync(srcDir)
    .filter((name) => name.endsWith(".schema.json"))
    .sort();
  const catalogEntries: { id: string; title: string; file: string; url: string; sha384: string }[] =
    [];

  for (const name of schemaNames) {
    const srcPath = join(srcDir, name);
    if (!statSync(srcPath).isFile()) continue;
    const bytes = readFileSync(srcPath);
    const parsed = JSON.parse(bytes.toString("utf8")) as { $id?: string; title?: string };
    copyFileSync(srcPath, join(destDir, name));
    catalogEntries.push({
      id: typeof parsed.$id === "string" ? parsed.$id : `/${outDirRel}/${name}`,
      title: typeof parsed.title === "string" ? parsed.title : name,
      file: name,
      url: `/${outDirRel}/${name}`,
      sha384: computeSha384Sri(bytes),
    });
  }

  writeFileSync(
    join(destDir, "index.json"),
    `${JSON.stringify({ schema_draft: "https://json-schema.org/draft/2020-12/schema", schemas: catalogEntries }, null, 2)}\n`,
    "utf8",
  );

  return {
    outDirRel,
    files: [...schemaNames, "index.json"],
  };
}
