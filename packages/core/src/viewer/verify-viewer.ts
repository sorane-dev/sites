import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { assertFileConfined } from "../security/safe-path.ts";
import { assertFetchUrlAllowed } from "../security/fetch-url-guard.ts";
import { readBoundedBytes } from "../web/mcp-protocol.ts";
import {
  computeSha256Hex,
  computeSha384Sri,
  isValidSha256Hex,
  isValidSha384Sri,
  parseSha256Sums,
  VIEWER_MANIFEST_SCHEMA,
  type ViewerIntegrityManifest,
} from "./viewer-integrity.ts";
import {
  verifyViewerManifestSignature,
  type TrustedViewerPublicKey,
  type ViewerSignatureAlgorithm,
} from "./viewer-signature.ts";

export const VIEWER_VERIFY_REPORT_SCHEMA = "sorane-viewer-verify-report/1" as const;

export interface VerifyViewerDeploymentOptions {
  /** Site root URL (`https://...`), direct manifest URL, or local directory / manifest file path. */
  readonly target: string;
  /** Optional explicit relative path or full URL to the viewer manifest. */
  readonly manifest?: string;
  /** Optional pinned SHA-384 SRI of the raw manifest file. */
  readonly expectedManifestSha384?: string;
  /** Optional pinned SHA-384 SRI of the viewer WASM binary. */
  readonly expectedWasmSha384?: string;
  /** Optional pinned 64-char hex SHA-256 of upstream SHA256SUMS.txt. */
  readonly approvedSumsSha256?: string;
  /** Optional detached signature file path or URL (`sorane-viewer-signature/1`). */
  readonly signature?: string;
  /** Pinned trusted public keys for verifying detached manifest signature. */
  readonly trustedKeys?: readonly TrustedViewerPublicKey[];
  /** Optional hybrid requirement (e.g., `["Ed25519", "ML-DSA-87"]`). */
  readonly requireAllAlgorithms?: readonly ViewerSignatureAlgorithm[];
  /** Optional custom verifier callback for non-native algorithms. */
  readonly customVerify?: (
    alg: ViewerSignatureAlgorithm,
    payload: Uint8Array,
    signature: Uint8Array,
    publicKeySpkiDer: Uint8Array,
  ) => boolean | Promise<boolean>;
  /** Check HTTP Strict-CSP headers on live HTTP(S) strict-csp targets and local `_headers` files (default true). */
  readonly checkCspHeaders?: boolean;
  /** Injectable fetch implementation for testing or custom transports. */
  readonly fetchImpl?: typeof fetch;
}

export interface VerifiedViewerFileReport {
  readonly file: string;
  readonly bytes: number;
  readonly sha384: string;
  readonly sha256: string;
  readonly ok: boolean;
  readonly error?: string;
}

export interface ViewerCspAuditReport {
  readonly url: string;
  readonly csp: string | null;
  readonly ok: boolean;
  readonly findings: readonly string[];
}

export interface VerifyViewerDeploymentReport {
  readonly schema: typeof VIEWER_VERIFY_REPORT_SCHEMA;
  readonly ok: boolean;
  readonly target: string;
  readonly targetKind: "http" | "local";
  readonly manifestSource: string;
  readonly manifestSha384?: string;
  readonly manifestSha256?: string;
  readonly viewerId?: string;
  readonly mode?: "embedded" | "strict-csp";
  readonly wasmFile?: string;
  readonly wasmSha384?: string;
  readonly signatureVerified: boolean;
  readonly verifiedSigners: ReadonlyArray<{
    readonly alg: ViewerSignatureAlgorithm;
    readonly keyId: string;
  }>;
  readonly filesChecked: number;
  readonly filesFailed: number;
  readonly files: readonly VerifiedViewerFileReport[];
  readonly cspAudits: readonly ViewerCspAuditReport[];
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

const DEFAULT_MANIFEST_CANDIDATES = [
  "viewer-strict/site-viewer-manifest.json",
  "assets/gov-xml-viewer/viewer-manifest.json",
  "assets/send-receipt-verifier/viewer-manifest.json",
  "site-viewer-manifest.json",
  "viewer-manifest.json",
] as const;

const MAX_VIEWER_FETCH_BYTES = 50 * 1024 * 1024;
const VIEWER_FETCH_TIMEOUT_MS = 30_000;
const SAFE_ASSET_REL_RE = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;

function isHttpTarget(target: string): boolean {
  return /^https?:\/\//i.test(target.trim());
}

function isSafeRelativeAssetPath(rel: string): boolean {
  if (!rel || !SAFE_ASSET_REL_RE.test(rel)) return false;
  const parts = rel.split("/");
  return parts.every((part) => part.length > 0 && part !== "." && part !== "..");
}

function auditStrictCspHeader(
  url: string,
  csp: string | null,
  kind: "html" | "worker",
): ViewerCspAuditReport {
  const findings: string[] = [];
  if (!csp) {
    findings.push(`Missing Content-Security-Policy header on ${url}`);
    return { url, csp, ok: false, findings };
  }
  if (/'unsafe-inline'/i.test(csp)) {
    findings.push(`Disallowed 'unsafe-inline' in CSP on ${url}`);
  }
  if (/'unsafe-eval'/i.test(csp)) {
    findings.push(`Disallowed 'unsafe-eval' in CSP on ${url}`);
  }
  if (kind === "html") {
    if (/'wasm-unsafe-eval'/i.test(csp)) {
      findings.push(
        `Strict-CSP HTML page should not grant 'wasm-unsafe-eval' (keep WASM compile isolated to worker.js): ${url}`,
      );
    }
    if (!/\bdefault-src\s+'none'/i.test(csp)) {
      findings.push(`Strict-CSP HTML page missing default-src 'none' on ${url}`);
    }
    if (!/\bobject-src\s+'none'/i.test(csp)) {
      findings.push(`Strict-CSP HTML page missing object-src 'none' on ${url}`);
    }
  } else if (kind === "worker") {
    if (!/'wasm-unsafe-eval'/i.test(csp)) {
      findings.push(
        `Strict-CSP Worker missing 'wasm-unsafe-eval' for WebAssembly.compile on ${url}`,
      );
    }
    if (!/\bdefault-src\s+'none'/i.test(csp)) {
      findings.push(`Strict-CSP Worker missing default-src 'none' on ${url}`);
    }
    if (!/\bobject-src\s+'none'/i.test(csp)) {
      findings.push(`Strict-CSP Worker missing object-src 'none' on ${url}`);
    }
  }
  return { url, csp, ok: findings.length === 0, findings };
}

interface CloudflareHeaderRule {
  readonly pattern: string;
  readonly entries: readonly {
    readonly remove: boolean;
    readonly name: string;
    readonly value: string;
  }[];
}

function parseCloudflareHeadersFile(raw: string): CloudflareHeaderRule[] {
  const rules: CloudflareHeaderRule[] = [];
  let current: {
    pattern: string;
    entries: { remove: boolean; name: string; value: string }[];
  } | null = null;
  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!/^\s/.test(rawLine)) {
      current = { pattern: trimmed, entries: [] };
      rules.push(current);
      continue;
    }
    if (!current) continue;
    if (trimmed.startsWith("!")) {
      const name = trimmed.slice(1).trim();
      if (name) current.entries.push({ remove: true, name, value: "" });
      continue;
    }
    const colon = trimmed.indexOf(":");
    if (colon > 0) {
      current.entries.push({
        remove: false,
        name: trimmed.slice(0, colon).trim(),
        value: trimmed.slice(colon + 1).trim(),
      });
    }
  }
  return rules;
}

function resolveCloudflareHeader(
  pathname: string,
  rules: readonly CloudflareHeaderRule[],
  headerName: string,
): string | null {
  const targetKey = headerName.toLowerCase();
  let resolved: string | null = null;
  for (const rule of rules) {
    const matched =
      rule.pattern === "/*"
        ? true
        : rule.pattern.endsWith("/*")
          ? pathname.startsWith(rule.pattern.slice(0, -1))
          : pathname === rule.pattern;
    if (!matched) continue;
    for (const entry of rule.entries) {
      if (entry.name.toLowerCase() !== targetKey) continue;
      resolved = entry.remove ? null : entry.value;
    }
  }
  return resolved;
}

async function fetchBytesStrict(
  fetchImpl: typeof fetch,
  url: string,
  enforceNetworkGuard: boolean,
): Promise<{ bytes: Uint8Array; headers: Headers; status: number }> {
  if (enforceNetworkGuard) {
    await assertFetchUrlAllowed(url, { allowInsecureHttp: true });
  }
  const res = await fetchImpl(url, {
    redirect: "error",
    signal: AbortSignal.timeout(VIEWER_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const bounded = await readBoundedBytes(res, MAX_VIEWER_FETCH_BYTES);
  if (!bounded.ok) {
    throw new Error(
      bounded.reason === "too_large"
        ? `Response exceeds maximum viewer asset size (${MAX_VIEWER_FETCH_BYTES} bytes) fetching ${url}`
        : `Failed to read response body fetching ${url}`,
    );
  }
  return { bytes: bounded.bytes, headers: res.headers, status: res.status };
}

function resolveHttpBaseAndManifest(
  target: string,
  explicitManifest?: string,
): {
  candidateUrls: string[];
} {
  const baseUrl = new URL(target);
  if (explicitManifest) {
    if (isHttpTarget(explicitManifest)) {
      return { candidateUrls: [explicitManifest] };
    }
    const baseDir = baseUrl.pathname.endsWith("/") ? baseUrl : new URL(`${baseUrl.href}/`);
    return { candidateUrls: [new URL(explicitManifest.replace(/^\/+/, ""), baseDir).href] };
  }
  if (baseUrl.pathname.endsWith(".json")) {
    return { candidateUrls: [baseUrl.href] };
  }
  const baseDir = baseUrl.pathname.endsWith("/") ? baseUrl : new URL(`${baseUrl.href}/`);
  return {
    candidateUrls: DEFAULT_MANIFEST_CANDIDATES.map((rel) => new URL(rel, baseDir).href),
  };
}

function resolveLocalManifest(
  target: string,
  explicitManifest?: string,
): {
  manifestPath: string;
  baseDir: string;
} {
  const resolvedTarget = resolve(target);
  if (explicitManifest) {
    const manifestPath = resolve(resolvedTarget, explicitManifest);
    assertFileConfined(resolvedTarget, manifestPath);
    return { manifestPath, baseDir: resolve(manifestPath, "..") };
  }
  if (existsSync(resolvedTarget) && statSync(resolvedTarget).isFile()) {
    return { manifestPath: resolvedTarget, baseDir: resolve(resolvedTarget, "..") };
  }
  for (const rel of DEFAULT_MANIFEST_CANDIDATES) {
    const candidate = resolve(resolvedTarget, rel);
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return { manifestPath: candidate, baseDir: resolve(candidate, "..") };
    }
  }
  throw new Error(
    `No viewer manifest found under ${resolvedTarget} (checked: ${DEFAULT_MANIFEST_CANDIDATES.join(", ")})`,
  );
}

/**
 * Independently verify a live deployed URL or local `dist/` viewer bundle against its
 * `sorane-viewer-manifest/1` manifest, optional SHA-384/SHA-256 pins, optional detached
 * Ed25519 / ML-DSA signature (`sorane-viewer-signature/1`), every listed asset byte-for-byte,
 * and Strict-CSP HTTP headers. Fail-closed on any discrepancy.
 */
export async function verifyViewerDeployment(
  opts: VerifyViewerDeploymentOptions,
): Promise<VerifyViewerDeploymentReport> {
  const targetKind: "http" | "local" = isHttpTarget(opts.target) ? "http" : "local";
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const enforceNetworkGuard = !opts.fetchImpl;
  const errors: string[] = [];
  const warnings: string[] = [];
  const filesReport: VerifiedViewerFileReport[] = [];
  const cspAudits: ViewerCspAuditReport[] = [];

  if (opts.expectedManifestSha384 && !isValidSha384Sri(opts.expectedManifestSha384.trim())) {
    errors.push(`Invalid expectedManifestSha384 format: ${opts.expectedManifestSha384}`);
  }
  if (opts.expectedWasmSha384 && !isValidSha384Sri(opts.expectedWasmSha384.trim())) {
    errors.push(`Invalid expectedWasmSha384 format: ${opts.expectedWasmSha384}`);
  }
  if (opts.approvedSumsSha256 && !isValidSha256Hex(opts.approvedSumsSha256.trim().toLowerCase())) {
    errors.push(`Invalid approvedSumsSha256 format: ${opts.approvedSumsSha256}`);
  }
  if (errors.length > 0) {
    return {
      schema: VIEWER_VERIFY_REPORT_SCHEMA,
      ok: false,
      target: opts.target,
      targetKind,
      manifestSource: opts.manifest ?? opts.target,
      signatureVerified: false,
      verifiedSigners: [],
      filesChecked: 0,
      filesFailed: 0,
      files: [],
      cspAudits: [],
      errors,
      warnings,
    };
  }

  let manifestSource = "";
  let manifestBytes: Uint8Array;
  let httpBaseDirUrl: URL | null = null;
  let localBaseDir: string | null = null;

  try {
    if (targetKind === "http") {
      const { candidateUrls } = resolveHttpBaseAndManifest(opts.target, opts.manifest);
      let loaded: { url: string; bytes: Uint8Array } | null = null;
      const attemptErrors: string[] = [];
      for (const candidateUrl of candidateUrls) {
        try {
          const fetched = await fetchBytesStrict(fetchImpl, candidateUrl, enforceNetworkGuard);
          loaded = { url: candidateUrl, bytes: fetched.bytes };
          break;
        } catch (err) {
          attemptErrors.push(err instanceof Error ? err.message : String(err));
        }
      }
      if (!loaded) {
        throw new Error(`Unable to fetch viewer manifest (${attemptErrors.join("; ")})`);
      }
      manifestSource = loaded.url;
      manifestBytes = loaded.bytes;
      httpBaseDirUrl = new URL("./", loaded.url);
    } else {
      const resolved = resolveLocalManifest(opts.target, opts.manifest);
      manifestSource = resolved.manifestPath;
      manifestBytes = new Uint8Array(readFileSync(resolved.manifestPath));
      localBaseDir = resolved.baseDir;
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
    return {
      schema: VIEWER_VERIFY_REPORT_SCHEMA,
      ok: false,
      target: opts.target,
      targetKind,
      manifestSource: opts.manifest ?? opts.target,
      signatureVerified: false,
      verifiedSigners: [],
      filesChecked: 0,
      filesFailed: 0,
      files: [],
      cspAudits: [],
      errors,
      warnings,
    };
  }

  const manifestSha384 = computeSha384Sri(manifestBytes);
  const manifestSha256 = computeSha256Hex(manifestBytes);

  if (opts.expectedManifestSha384 && manifestSha384 !== opts.expectedManifestSha384.trim()) {
    errors.push(
      `Manifest SHA-384 pin mismatch: expected ${opts.expectedManifestSha384.trim()}, actual ${manifestSha384}`,
    );
  }

  // Optional detached signature verification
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
          sigBytes = (await fetchBytesStrict(fetchImpl, opts.signature, enforceNetworkGuard)).bytes;
        } else if (opts.signature && targetKind === "http" && !existsSync(opts.signature)) {
          const sigUrl = new URL(opts.signature, httpBaseDirUrl!);
          if (sigUrl.origin !== httpBaseDirUrl!.origin) {
            throw new Error(
              `Detached signature URL must stay on manifest origin (${httpBaseDirUrl!.origin})`,
            );
          }
          sigBytes = (await fetchBytesStrict(fetchImpl, sigUrl.href, enforceNetworkGuard)).bytes;
        } else if (opts.signature) {
          sigBytes = new Uint8Array(readFileSync(resolve(opts.signature)));
        } else if (targetKind === "http") {
          sigBytes = (
            await fetchBytesStrict(fetchImpl, `${manifestSource}.sig.json`, enforceNetworkGuard)
          ).bytes;
        } else {
          sigBytes = new Uint8Array(readFileSync(`${manifestSource}.sig.json`));
        }
        const sigDoc = JSON.parse(new TextDecoder().decode(sigBytes)) as unknown;
        const sigResult = await verifyViewerManifestSignature(
          manifestBytes,
          sigDoc,
          opts.trustedKeys,
          {
            expectedManifestSchema: VIEWER_MANIFEST_SCHEMA,
            requireAllAlgorithms: opts.requireAllAlgorithms,
            customVerify: opts.customVerify,
          },
        );
        signatureVerified = sigResult.ok;
        verifiedSigners = sigResult.verifiedSignatures;
        if (!sigResult.ok) {
          errors.push(...sigResult.errors);
        }
      } catch (err) {
        errors.push(
          `Detached signature verification failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  let parsed: ViewerIntegrityManifest;
  try {
    parsed = JSON.parse(new TextDecoder().decode(manifestBytes)) as ViewerIntegrityManifest;
  } catch (err) {
    errors.push(`Manifest JSON parse error: ${err instanceof Error ? err.message : String(err)}`);
    return {
      schema: VIEWER_VERIFY_REPORT_SCHEMA,
      ok: false,
      target: opts.target,
      targetKind,
      manifestSource,
      manifestSha384,
      manifestSha256,
      signatureVerified,
      verifiedSigners,
      filesChecked: 0,
      filesFailed: 0,
      files: [],
      cspAudits: [],
      errors,
      warnings,
    };
  }

  if (parsed.schema !== VIEWER_MANIFEST_SCHEMA) {
    errors.push(
      `Unexpected viewer manifest schema: ${String(parsed.schema)} (expected ${VIEWER_MANIFEST_SCHEMA})`,
    );
  }
  if (!parsed.files || typeof parsed.files !== "object" || Object.keys(parsed.files).length === 0) {
    errors.push("Viewer manifest contains no files entries");
  }

  if (opts.expectedWasmSha384) {
    const pinnedWasm = opts.expectedWasmSha384.trim();
    if (!parsed.wasm_sha384) {
      errors.push("Manifest does not declare wasm_sha384");
    } else if (parsed.wasm_sha384 !== pinnedWasm) {
      errors.push(
        `WASM SHA-384 pin mismatch: expected ${pinnedWasm}, manifest reports ${parsed.wasm_sha384}`,
      );
    }
  }

  if (opts.approvedSumsSha256) {
    const pinnedSums = opts.approvedSumsSha256.trim().toLowerCase();
    const provSums = parsed.provenance?.approved_sums_sha256?.toLowerCase();
    if (provSums && provSums !== pinnedSums) {
      errors.push(
        `Manifest provenance approved_sums_sha256 mismatch: expected ${pinnedSums}, got ${provSums}`,
      );
    }
  }

  const fileEntries =
    parsed.files && typeof parsed.files === "object" ? Object.entries(parsed.files) : [];
  const checkCsp = opts.checkCspHeaders !== false;
  let verifiedWasmPin = false;
  let verifiedSumsPin = false;
  let parsedSumsEntries: readonly { readonly sha256: string; readonly name: string }[] | null =
    null;
  const verifiedSha256ByFile = new Map<string, string>();

  for (const [relPath, expected] of fileEntries) {
    if (!isSafeRelativeAssetPath(relPath)) {
      const msg = `Unsafe relative file path in manifest: ${relPath}`;
      errors.push(msg);
      filesReport.push({ file: relPath, bytes: 0, sha384: "", sha256: "", ok: false, error: msg });
      continue;
    }

    try {
      let bytes: Uint8Array;
      let responseHeaders: Headers | null = null;
      let assetUrl = "";
      if (targetKind === "http") {
        const resolvedAsset = new URL(relPath, httpBaseDirUrl!);
        if (resolvedAsset.origin !== httpBaseDirUrl!.origin) {
          throw new Error(`Manifest asset resolved outside manifest origin: ${relPath}`);
        }
        assetUrl = resolvedAsset.href;
        const fetched = await fetchBytesStrict(fetchImpl, assetUrl, enforceNetworkGuard);
        bytes = fetched.bytes;
        responseHeaders = fetched.headers;
      } else {
        const assetPath = join(localBaseDir!, relPath);
        assertFileConfined(localBaseDir!, assetPath);
        bytes = new Uint8Array(readFileSync(assetPath));
      }

      const actualSha384 = computeSha384Sri(bytes);
      const actualSha256 = computeSha256Hex(bytes);
      const fileErrors: string[] = [];

      if (bytes.byteLength !== expected.bytes) {
        fileErrors.push(`size mismatch (expected ${expected.bytes}, got ${bytes.byteLength})`);
      }
      if (actualSha384 !== expected.sha384) {
        fileErrors.push(`SHA-384 mismatch (expected ${expected.sha384}, got ${actualSha384})`);
      }
      if (actualSha256 !== expected.sha256) {
        fileErrors.push(`SHA-256 mismatch (expected ${expected.sha256}, got ${actualSha256})`);
      }
      if (parsed.wasm_file === relPath) {
        if (parsed.wasm_sha384 && actualSha384 !== parsed.wasm_sha384) {
          fileErrors.push(`WASM file SHA-384 disagrees with manifest wasm_sha384`);
        }
        if (opts.expectedWasmSha384 && actualSha384 === opts.expectedWasmSha384.trim()) {
          verifiedWasmPin = true;
        }
      }

      // If SHA256SUMS.txt is present in the verified file list, check optional approvedSumsSha256 and parse entries.
      if (relPath === "SHA256SUMS.txt") {
        if (opts.approvedSumsSha256) {
          if (actualSha256 !== opts.approvedSumsSha256.trim().toLowerCase()) {
            fileErrors.push(`SHA256SUMS.txt digest does not match approvedSumsSha256`);
          } else {
            verifiedSumsPin = true;
          }
        }
        try {
          parsedSumsEntries = parseSha256Sums(new TextDecoder().decode(bytes));
        } catch (err) {
          fileErrors.push(
            `SHA256SUMS.txt parse error: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      if (targetKind === "http" && checkCsp && parsed.mode === "strict-csp" && responseHeaders) {
        if (relPath === "index.html") {
          const audit = auditStrictCspHeader(
            assetUrl,
            responseHeaders.get("Content-Security-Policy"),
            "html",
          );
          cspAudits.push(audit);
          if (!audit.ok) errors.push(...audit.findings);
        } else if (relPath === "worker.js") {
          const audit = auditStrictCspHeader(
            assetUrl,
            responseHeaders.get("Content-Security-Policy"),
            "worker",
          );
          cspAudits.push(audit);
          if (!audit.ok) errors.push(...audit.findings);
        }
      }

      if (fileErrors.length > 0) {
        const msg = `${relPath}: ${fileErrors.join("; ")}`;
        errors.push(msg);
        filesReport.push({
          file: relPath,
          bytes: bytes.byteLength,
          sha384: actualSha384,
          sha256: actualSha256,
          ok: false,
          error: msg,
        });
      } else {
        verifiedSha256ByFile.set(relPath, actualSha256);
        filesReport.push({
          file: relPath,
          bytes: bytes.byteLength,
          sha384: actualSha384,
          sha256: actualSha256,
          ok: true,
        });
      }
    } catch (err) {
      const msg = `${relPath}: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      filesReport.push({ file: relPath, bytes: 0, sha384: "", sha256: "", ok: false, error: msg });
    }
  }

  if (opts.expectedWasmSha384 && !verifiedWasmPin) {
    errors.push(
      `Pinned expectedWasmSha384 could not be verified against an actual WASM asset in manifest.files (wasm_file=${String(parsed.wasm_file ?? "missing")})`,
    );
  }
  if (opts.approvedSumsSha256 && !verifiedSumsPin) {
    errors.push(
      "Pinned approvedSumsSha256 requires SHA256SUMS.txt to be present and verified in manifest.files",
    );
  }
  if (parsedSumsEntries) {
    const isRewrittenIndex =
      Boolean(parsed.provenance?.upstream_index_sha384) &&
      parsed.provenance?.upstream_index_sha384 !== parsed.provenance?.emitted_index_sha384;
    for (const { name, sha256 } of parsedSumsEntries) {
      if (name === "index.html" && isRewrittenIndex) continue;
      const actual = verifiedSha256ByFile.get(name);
      if (actual && actual !== sha256) {
        errors.push(`SHA256SUMS.txt mismatch for "${name}": expected ${sha256}, got ${actual}`);
      }
    }
  }

  if (targetKind === "local" && checkCsp && parsed.mode === "strict-csp" && localBaseDir) {
    const resolvedTarget = resolve(opts.target);
    const headersPath = join(resolvedTarget, "_headers");
    if (
      existsSync(resolvedTarget) &&
      statSync(resolvedTarget).isDirectory() &&
      existsSync(headersPath) &&
      statSync(headersPath).isFile()
    ) {
      const mountRel = relative(resolvedTarget, localBaseDir)
        .replaceAll("\\", "/")
        .replace(/^\/+|\/+$/g, "");
      if (!mountRel.startsWith("..")) {
        const prefix = mountRel ? `/${mountRel}` : "";
        const rules = parseCloudflareHeadersFile(readFileSync(headersPath, "utf8"));
        const manifestFileNames = new Set(fileEntries.map(([name]) => name));
        if (manifestFileNames.has("index.html")) {
          const indexPath = `${prefix}/index.html`;
          const audit = auditStrictCspHeader(
            `_headers:${indexPath}`,
            resolveCloudflareHeader(indexPath, rules, "Content-Security-Policy"),
            "html",
          );
          cspAudits.push(audit);
          if (!audit.ok) errors.push(...audit.findings);
        }
        if (manifestFileNames.has("worker.js")) {
          const workerPath = `${prefix}/worker.js`;
          const audit = auditStrictCspHeader(
            `_headers:${workerPath}`,
            resolveCloudflareHeader(workerPath, rules, "Content-Security-Policy"),
            "worker",
          );
          cspAudits.push(audit);
          if (!audit.ok) errors.push(...audit.findings);
        }
      }
    }
  }

  const filesFailed = filesReport.filter((f) => !f.ok).length;
  return {
    schema: VIEWER_VERIFY_REPORT_SCHEMA,
    ok: errors.length === 0 && filesFailed === 0 && filesReport.length > 0,
    target: opts.target,
    targetKind,
    manifestSource,
    manifestSha384,
    manifestSha256,
    viewerId: parsed.viewer_id,
    mode: parsed.mode,
    wasmFile: parsed.wasm_file,
    wasmSha384: parsed.wasm_sha384,
    signatureVerified,
    verifiedSigners,
    filesChecked: filesReport.length,
    filesFailed,
    files: filesReport,
    cspAudits,
    errors,
    warnings,
  };
}
