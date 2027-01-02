import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  ADDITIONAL_CRYPTO_INVENTORY,
  BANNED_HASH_ALGORITHMS,
  BANNED_JWS_ALGORITHMS,
  BANNED_MAC_ALGORITHMS,
  LEGACY_EXEMPTIONS,
  SUPPORTED_HASH_ALGORITHMS,
} from "../supply-chain/hash-algorithms.ts";

interface CbomComponent {
  readonly "bom-ref"?: string;
  readonly cryptoProperties?: {
    readonly assetType?: string;
    readonly algorithmProperties?: {
      readonly primitive?: string;
    };
    readonly oid?: string;
  };
}

interface CbomDoc {
  readonly components?: readonly CbomComponent[];
}

const DEFAULT_ROOT = resolve(import.meta.dirname, "..");

const SCAN_REL_DIRS = [
  "packages/core/src",
  "packages/core/assets",
  "packages/cli/src",
  "packages/font/src",
  "packages/okf/src",
  "packages/search/src",
  "packages/search/assets",
  "packages/xml-viewer-assets/wasm",
  "packages/admin-worker/src",
  "packages/admin-worker/assets",
  "packages/admin-worker/scripts",
  "packages/admin-worker/vendor",
  "packages/ssg-worker/src",
  "packages/ssg-worker/scripts",
  "packages/public-worker/src",
  "scripts",
] as const;

const SOURCE_EXTENSIONS = new Set([".ts", ".mts", ".mjs", ".js"]);
const SKIP_FILES = new Set([
  "scripts/cbom-check.ts",
  // Prebuilt upstream bundles from sorane-dev/send (audited under sorane-dev/send CBOM;
  // contain KEM/AEAD algorithm agility tables such as X-Wing/ML-KEM-1024/AES-256-GCM).
  "packages/core/assets/send-receipt-verifier/send-receipt-verifier.mjs",
  "packages/core/assets/sorane-send-contact/contact-send.mjs",
]);
const SKIP_DIRS = new Set(["node_modules", "dist", "full"]);

function normalizeAlgoToken(raw: string): string {
  return raw.trim().toLowerCase().replace(/^sha-/, "sha");
}

function listSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(path));
    } else if (entry.isFile()) {
      const extDot = entry.name.lastIndexOf(".");
      const ext = extDot >= 0 ? entry.name.slice(extDot) : "";
      if (SOURCE_EXTENSIONS.has(ext)) out.push(path);
    }
  }
  return out;
}

export interface ScannedCryptoFindings {
  readonly hashes: ReadonlyArray<{ readonly algo: string; readonly file: string }>;
  readonly hmacs: ReadonlyArray<{ readonly algo: string; readonly file: string }>;
  readonly jwsAlgs: ReadonlyArray<{ readonly alg: string; readonly file: string }>;
}

export function scanCryptoUsageInFiles(
  files: ReadonlyArray<{ readonly relPath: string; readonly content: string }>,
): ScannedCryptoFindings {
  const hashes: { algo: string; file: string }[] = [];
  const hmacs: { algo: string; file: string }[] = [];
  const jwsAlgs: { alg: string; file: string }[] = [];

  const createHashRe = /createHash\(\s*["']([^"']+)["']\s*\)/g;
  const subtleDigestRe = /(?:crypto\.)?subtle\.digest\(\s*["']([^"']+)["']/g;
  const createHmacRe = /createHmac\(\s*["']([^"']+)["']/g;
  const joseAlgsRe = /algorithms\s*:\s*\[([^\]]*)\]/g;
  const protectedHeaderAlgRe = /setProtectedHeader\(\s*\{[^}]*\balg\s*:\s*["']([^"']+)["']/g;
  const stringLitRe = /["']([^"']+)["']/g;

  for (const { relPath, content } of files) {
    if (SKIP_FILES.has(relPath)) continue;
    for (const m of content.matchAll(createHashRe)) {
      hashes.push({ algo: normalizeAlgoToken(m[1]!), file: relPath });
    }
    for (const m of content.matchAll(subtleDigestRe)) {
      hashes.push({ algo: normalizeAlgoToken(m[1]!), file: relPath });
    }
    for (const m of content.matchAll(createHmacRe)) {
      hmacs.push({ algo: normalizeAlgoToken(m[1]!), file: relPath });
    }
    for (const m of content.matchAll(joseAlgsRe)) {
      for (const lit of m[1]!.matchAll(stringLitRe)) {
        jwsAlgs.push({ alg: lit[1]!, file: relPath });
      }
    }
    for (const m of content.matchAll(protectedHeaderAlgRe)) {
      jwsAlgs.push({ alg: m[1]!, file: relPath });
    }
  }

  return { hashes, hmacs, jwsAlgs };
}

export function checkCbomCompliance(rootDir = DEFAULT_ROOT): string[] {
  const errors: string[] = [];
  const cbomPath = join(rootDir, "cbom.json");
  const websiteCbomPath = join(rootDir, "website/static/cbom.json");

  const doc = JSON.parse(readFileSync(cbomPath, "utf8")) as CbomDoc;
  const cbomComponents = new Map<string, CbomComponent>();
  for (const comp of doc.components ?? []) {
    const ref = comp["bom-ref"];
    if (!ref) {
      errors.push("cbom.json component missing bom-ref");
      continue;
    }
    cbomComponents.set(ref, comp);
  }

  const expectedRefs = new Map<
    string,
    { assetType: string; oid?: string }
  >();
  for (const h of SUPPORTED_HASH_ALGORITHMS) {
    expectedRefs.set(h.bomRef, { assetType: "algorithm", oid: h.oid });
  }
  for (const ex of LEGACY_EXEMPTIONS) {
    expectedRefs.set(ex.bomRef, { assetType: "algorithm", oid: ex.oid });
  }
  for (const entry of ADDITIONAL_CRYPTO_INVENTORY) {
    expectedRefs.set(entry.bomRef, {
      assetType: entry.assetType,
      oid: entry.oid,
    });
  }

  for (const [ref, spec] of expectedRefs) {
    const comp = cbomComponents.get(ref);
    if (!comp) {
      errors.push(`inventory ${ref} missing in cbom.json`);
      continue;
    }
    if (comp.cryptoProperties?.assetType !== spec.assetType) {
      errors.push(`cbom.json ${ref} assetType mismatch`);
    }
    if (spec.oid && comp.cryptoProperties?.oid !== spec.oid) {
      errors.push(`cbom.json ${ref} oid mismatch (expected ${spec.oid})`);
    }
  }
  for (const ref of cbomComponents.keys()) {
    if (!expectedRefs.has(ref)) {
      errors.push(`cbom.json ${ref} not in supply-chain/hash-algorithms.ts`);
    }
  }

  if (existsSync(websiteCbomPath)) {
    const siteDoc = JSON.parse(readFileSync(websiteCbomPath, "utf8")) as CbomDoc;
    if (
      JSON.stringify(siteDoc.components ?? []) !==
      JSON.stringify(doc.components ?? [])
    ) {
      errors.push(
        "website/static/cbom.json components drifted from cbom.json (run node scripts/supply-chain-status.ts)",
      );
    }
  }

  const files: { relPath: string; content: string }[] = [];
  for (const relDir of SCAN_REL_DIRS) {
    for (const abs of listSourceFiles(join(rootDir, relDir))) {
      const relPath = relative(rootDir, abs).replace(/\\/g, "/");
      files.push({ relPath, content: readFileSync(abs, "utf8") });
    }
  }

  const findings = scanCryptoUsageInFiles(files);
  const supportedHashes = new Set(SUPPORTED_HASH_ALGORITHMS.map((a) => a.nodeName));
  const exemptionsByHash = new Map<string, Set<string>>();
  for (const ex of LEGACY_EXEMPTIONS) {
    if (ex.primitive !== "hash") continue;
    const paths = exemptionsByHash.get(ex.algorithm) ?? new Set<string>();
    paths.add(ex.path);
    exemptionsByHash.set(ex.algorithm, paths);
  }

  for (const { algo, file } of findings.hashes) {
    if (BANNED_HASH_ALGORITHMS.has(algo)) {
      const allowedPaths = exemptionsByHash.get(algo);
      if (!allowedPaths?.has(file)) {
        errors.push(`banned hash '${algo}' used outside exempted path in ${file}`);
      }
      continue;
    }
    if (!supportedHashes.has(algo)) {
      errors.push(`unregistered hash '${algo}' in ${file}; update hash-algorithms.ts & cbom.json`);
    }
  }

  const allowedMacHashes = new Set(["sha256", "sha384", "sha512"]);
  for (const { algo, file } of findings.hmacs) {
    if (BANNED_MAC_ALGORITHMS.has(algo) || !allowedMacHashes.has(algo)) {
      errors.push(`unregistered or weak HMAC '${algo}' in ${file}`);
    }
  }

  const allowedJwsAlgs = new Set(["ES256", "ES384", "ML-DSA-65", "ML-DSA-87"]);
  for (const { alg, file } of findings.jwsAlgs) {
    if (BANNED_JWS_ALGORITHMS.has(alg) || !allowedJwsAlgs.has(alg)) {
      errors.push(`banned or unregistered JWS algorithm '${alg}' in ${file}`);
    }
  }

  return errors;
}

function main(): void {
  const errors = checkCbomCompliance(DEFAULT_ROOT);
  if (errors.length > 0) {
    for (const err of errors) console.error(`cbom-check: ${err}`);
    process.exitCode = 1;
    return;
  }
  console.log("cbom-check: ok");
}

const isMain =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(import.meta.filename);

if (isMain) {
  main();
}
