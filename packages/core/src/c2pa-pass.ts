import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { resolveDigitalSourceType } from "@sorane/okf";
import type { AssetProvenanceEntry } from "./asset-provenance.ts";
import type { C2paAlgorithm, C2paConfig } from "./config.ts";
import { isBlockedHostname, isBlockedIpAddress } from "./ip-guard.ts";
import type { UsagePolicyDirectives } from "./usage-policy.ts";
import { computeSha384Sri } from "./viewer/viewer-integrity.ts";

export interface C2paCredentials {
  readonly signCert: string;
  readonly privateKey: string;
  readonly settingsPath?: string;
  readonly algorithm?: C2paAlgorithm;
  readonly tsaUrl?: string;
}

export interface C2paSiteMetadata {
  readonly title?: string;
  readonly baseUrl?: string;
  readonly copyrightHolder?: string;
  readonly license?: string;
}

export interface C2paManifestContext {
  readonly entry?: AssetProvenanceEntry;
  readonly site?: C2paSiteMetadata;
  readonly assetPath?: string;
  readonly assetSha384?: string;
  readonly createIntent?: string;
  readonly claimGenerator?: string;
  readonly resolvedIngredients?: ReadonlyArray<{
    readonly path: string;
    readonly title?: string;
    readonly relationship?: "parentOf" | "componentOf" | "inputTo";
  }>;
}

export interface SignRasterOptions {
  readonly binary?: string;
  readonly embed?: boolean;
  readonly createIntent: string;
  readonly credentials: C2paCredentials;
  readonly usagePolicy?: UsagePolicyDirectives;
  readonly manifestContext?: C2paManifestContext;
}

export interface C2paInspectionReport {
  readonly ok: boolean;
  readonly file: string;
  readonly sha384?: string;
  readonly activeManifest?: string;
  readonly claimGenerator?: string;
  readonly title?: string;
  readonly signer?: string;
  readonly algorithm?: string;
  readonly timestamp?: string;
  readonly cnsa20Compliant: boolean;
  readonly pqcReady: boolean;
  readonly validationStatus: readonly string[];
  readonly fatalErrors: readonly string[];
}

const RASTER_RE = /\.(jpe?g|png)$/i;
export const DEFAULT_C2PA_FORMATS = ["jpg", "jpeg", "png", "webp", "avif", "svg", "pdf"] as const;
const ALLOWED_C2PA_FORMAT_SET = new Set<string>([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "avif",
  "svg",
  "pdf",
  "mp4",
  "mov",
  "m4a",
  "mp3",
  "wav",
]);
const CREATE_INTENT_RE = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/;
const ALLOWED_C2PA_ALGORITHMS = new Set<C2paAlgorithm>([
  "es256",
  "es384",
  "es512",
  "ed25519",
  "ps256",
  "ps384",
  "ps512",
]);

export function isC2paRasterPath(filePath: string): boolean {
  return RASTER_RE.test(filePath);
}

/** Return true when `filePath` matches an allowed C2PA media/document format (default: jpg/jpeg/png/webp/avif/svg/pdf). */
export function isC2paSupportedPath(
  filePath: string,
  formats: readonly string[] = DEFAULT_C2PA_FORMATS,
): boolean {
  const ext = extname(filePath).replace(/^\./, "").toLowerCase();
  if (!ext || !ALLOWED_C2PA_FORMAT_SET.has(ext)) return false;
  return formats.some((f) => f.trim().replace(/^\./, "").toLowerCase() === ext);
}

export function resolveC2paCredentials(
  config: C2paConfig | undefined,
): C2paCredentials | null {
  if (config?.enabled !== true) return null;

  const signCert =
    config.certificate_path ??
    process.env.SORANE_C2PA_CERT ??
    process.env.C2PA_SIGN_CERT;
  const privateKey =
    config.private_key_path ??
    process.env.SORANE_C2PA_KEY ??
    process.env.C2PA_PRIVATE_KEY;

  if (!signCert || !privateKey) return null;
  if (!existsSync(signCert) || !existsSync(privateKey)) return null;

  const algorithm =
    config.algorithm && ALLOWED_C2PA_ALGORITHMS.has(config.algorithm)
      ? config.algorithm
      : undefined;

  return {
    signCert,
    privateKey,
    settingsPath: config.settings_path,
    algorithm,
    tsaUrl: config.tsa_url,
  };
}

/** c2patool 0.26+ 向けの署名環境（settings ファイルまたは一時 0600 TOML）。 */
function prepareSigningEnv(creds: C2paCredentials): {
  readonly env: NodeJS.ProcessEnv;
  readonly cleanup: () => void;
} {
  const env = { ...process.env };
  delete env.C2PA_PRIVATE_KEY;
  delete env.C2PA_SIGN_CERT;
  if (creds.settingsPath && existsSync(creds.settingsPath)) {
    env.C2PATOOL_SETTINGS = resolve(creds.settingsPath);
    return { env, cleanup: () => {} };
  }
  const tmpDir = mkdtempSync(join(tmpdir(), "sorane-c2pa-"));
  chmodSync(tmpDir, 0o700);
  const settingsFile = join(tmpDir, "settings.toml");
  const alg = creds.algorithm ?? "es256";
  const certPem = readFileSync(creds.signCert, "utf8");
  const keyPem = readFileSync(creds.privateKey, "utf8");
  const lines = [
    "[signer.local]",
    `alg = ${JSON.stringify(alg)}`,
    `sign_cert = ${JSON.stringify(certPem)}`,
    `private_key = ${JSON.stringify(keyPem)}`,
  ];
  if (creds.tsaUrl) {
    const rawTsa = creds.tsaUrl.trim();
    if (!/[\r\n\x00-\x1f\x7f]/.test(rawTsa)) {
      try {
        const parsedTsa = new URL(rawTsa);
        if (
          parsedTsa.protocol === "https:" &&
          !parsedTsa.username &&
          !parsedTsa.password &&
          parsedTsa.hostname &&
          !isBlockedHostname(parsedTsa.hostname) &&
          !isBlockedIpAddress(parsedTsa.hostname)
        ) {
          lines.push(`tsa_url = ${JSON.stringify(parsedTsa.href)}`);
        }
      } catch {
        // Ignore invalid TSA URL
      }
    }
  }
  writeFileSync(settingsFile, lines.join("\n") + "\n", { encoding: "utf8", mode: 0o600 });
  env.C2PATOOL_SETTINGS = settingsFile;
  return {
    env,
    cleanup: () => rmSync(tmpDir, { recursive: true, force: true }),
  };
}

/**
 * Build `-c` C2PA manifest JSON.
 * - Without `context`: preserves backwards-compatible `c2pa.training-mining` output from `usagePolicy`.
 * - With `context`: enriches manifest with `claim_generator_info`, `title`, `c2pa.actions`
 *   (IPTC `digitalSourceType` URI + `softwareAgent` from `aiSystems`), `stds.schema-org.CreativeWork`
 *   (author / license / sourceUrl), `org.sorane.provenance` (CNSA 2.0 `sha384` + origin metadata),
 *   and `ingredients`.
 */
export function buildC2paManifestConfig(
  usagePolicy?: UsagePolicyDirectives,
  context?: C2paManifestContext,
): string {
  const assertions: Array<{ label: string; data: Record<string, unknown> }> = [];

  if (usagePolicy) {
    const entries: Record<string, { use: "allowed" | "notAllowed" }> = {};
    if (usagePolicy.ai_training !== undefined) {
      const use = usagePolicy.ai_training === "allow" ? "allowed" : "notAllowed";
      entries["c2pa.ai_training"] = { use };
      entries["c2pa.ai_generative_training"] = { use };
    }
    if (usagePolicy.tdm !== undefined) {
      entries["c2pa.data_mining"] = {
        use: usagePolicy.tdm === "allow" ? "allowed" : "notAllowed",
      };
    }
    if (usagePolicy.ai_input !== undefined) {
      entries["c2pa.ai_inference"] = {
        use: usagePolicy.ai_input === "allow" ? "allowed" : "notAllowed",
      };
    }
    if (Object.keys(entries).length > 0) {
      assertions.push({ label: "c2pa.training-mining", data: { entries } });
    }
  }

  if (!context) {
    return assertions.length === 0 ? '{"assertions":[]}' : JSON.stringify({ assertions });
  }

  const entry = context.entry;
  const site = context.site;
  const dstResolved = entry?.digitalSourceType ? resolveDigitalSourceType(entry.digitalSourceType) : undefined;
  const dstUri = dstResolved?.uri ?? (context.createIntent ? `http://cv.iptc.org/newscodes/digitalsourcetype/${context.createIntent}` : undefined);

  if (dstUri || (entry?.aiSystems && entry.aiSystems.length > 0) || entry?.aiDisclosureNote) {
    const primaryAgent = entry?.aiSystems?.[0];
    const softwareAgent = primaryAgent
      ? [primaryAgent.provider, primaryAgent.name, primaryAgent.version].filter(Boolean).join(" ")
      : undefined;
    assertions.push({
      label: "c2pa.actions",
      data: {
        actions: [
          {
            action: "c2pa.created",
            ...(dstUri ? { digitalSourceType: dstUri } : {}),
            ...(softwareAgent ? { softwareAgent } : {}),
            ...(entry?.aiDisclosureNote ? { description: entry.aiDisclosureNote } : {}),
          },
        ],
      },
    });
  }

  const authorName = entry?.author ?? site?.copyrightHolder;
  const license = entry?.license ?? site?.license;
  const sourceUrl =
    entry?.sourceUrl ??
    (site?.baseUrl && context.assetPath
      ? `${site.baseUrl.replace(/\/+$/, "")}/${context.assetPath.replace(/^\/+/, "")}`
      : undefined);

  if (authorName || license || sourceUrl) {
    assertions.push({
      label: "stds.schema-org.CreativeWork",
      data: {
        "@context": "https://schema.org",
        "@type": "CreativeWork",
        ...(entry?.title || context.assetPath ? { name: entry?.title ?? context.assetPath } : {}),
        ...(authorName ? { author: [{ "@type": "Organization", name: authorName }] } : {}),
        ...(license ? { license } : {}),
        ...(sourceUrl ? { url: sourceUrl } : {}),
      },
    });
  }

  if (
    context.assetSha384 ||
    entry?.sourceUrl ||
    entry?.sourceTitle ||
    (entry?.aiSystems && entry.aiSystems.length > 0) ||
    (entry?.ingredients && entry.ingredients.length > 0)
  ) {
    assertions.push({
      label: "org.sorane.provenance",
      data: {
        schema: "sorane-c2pa-provenance/1",
        ...(context.assetPath ? { asset_path: context.assetPath } : {}),
        ...(context.assetSha384 ? { sha384: context.assetSha384 } : {}),
        ...(entry?.sourceUrl ? { source_url: entry.sourceUrl } : {}),
        ...(entry?.sourceTitle ? { source_title: entry.sourceTitle } : {}),
        ...(entry?.aiSystems ? { ai_systems: entry.aiSystems } : {}),
        ...(entry?.aiDisclosureNote ? { ai_disclosure_note: entry.aiDisclosureNote } : {}),
        ...(entry?.ingredients ? { ingredients: entry.ingredients } : {}),
      },
    });
  }

  const manifest: Record<string, unknown> = {
    claim_generator_info: [
      {
        name: context.claimGenerator ?? "sorane-sites",
        version: "1.0.0",
      },
    ],
    ...(entry?.title || context.assetPath ? { title: entry?.title ?? context.assetPath } : {}),
    assertions,
  };

  if (context.resolvedIngredients && context.resolvedIngredients.length > 0) {
    manifest.ingredients = context.resolvedIngredients.map((ing) => ({
      file_path: ing.path,
      ...(ing.title ? { title: ing.title } : {}),
      relationship: ing.relationship ?? "componentOf",
    }));
  }

  return JSON.stringify(manifest);
}

/** c2patool でメディア・文書に C2PA manifest を埋め込む。失敗時は ok: false。 */
export function signRasterWithC2pa(
  inputPath: string,
  outputPath: string,
  opts: SignRasterOptions,
): { readonly ok: boolean; readonly message?: string } {
  if (!CREATE_INTENT_RE.test(opts.createIntent)) {
    return { ok: false, message: `invalid C2PA createIntent: ${opts.createIntent}` };
  }
  const binary = opts.binary ?? "c2patool";
  const resolvedInput = resolve(inputPath);
  const resolvedOutput = resolve(outputPath);
  const { env, cleanup } = prepareSigningEnv(opts.credentials);

  try {
    const args = [
      resolvedInput,
      "-c",
      buildC2paManifestConfig(opts.usagePolicy, opts.manifestContext),
      "--create",
      opts.createIntent,
      "-o",
      resolvedOutput,
      "-f",
    ];
    if (opts.embed === false) args.push("-s");

    const result = spawnSync(binary, args, {
      env,
      encoding: "utf8",
      timeout: 60_000,
      stdio: ["ignore", "pipe", "pipe"],
    });

    if (result.status !== 0) {
      const msg = (result.stderr || result.stdout || "").trim();
      return { ok: false, message: msg.length > 0 ? msg : `c2patool exited ${result.status}` };
    }
    if (!probeC2paManifest(resolvedOutput, binary)) {
      return { ok: false, message: "signed output failed C2PA manifest probe" };
    }
    return { ok: true };
  } finally {
    cleanup();
  }
}

const FATAL_VALIDATION_CODES = new Set([
  "claimSignature.mismatch",
  "claimSignature.outsideValidity",
  "assertion.hashedURI.mismatch",
  "assertion.dataHash.mismatch",
  "assertion.bmffHash.mismatch",
]);

/** Structured C2PA manifest inspector via `c2patool` JSON output (plus CNSA 2.0 / PQC readiness flags). */
export function inspectC2paManifest(
  filePath: string,
  binary = "c2patool",
): C2paInspectionReport {
  const resolvedFile = resolve(filePath);
  const sha384 = existsSync(resolvedFile) ? computeSha384Sri(new Uint8Array(readFileSync(resolvedFile))) : undefined;
  const detailed = spawnSync(binary, [resolvedFile], {
    encoding: "utf8",
    timeout: 60_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (detailed.status !== 0 || !detailed.stdout) {
    return {
      ok: false,
      file: resolvedFile,
      ...(sha384 ? { sha384 } : {}),
      cnsa20Compliant: false,
      pqcReady: false,
      validationStatus: [],
      fatalErrors: [(detailed.stderr || detailed.stdout || "c2patool inspection failed").trim()],
    };
  }
  try {
    const parsed = JSON.parse(detailed.stdout) as {
      active_manifest?: string;
      manifests?: Record<
        string,
        {
          claim_generator?: string;
          title?: string;
          signature_info?: { issuer?: string; alg?: string; time?: string };
          validation_status?: Array<{ code?: string }>;
        }
      >;
      validation_status?: Array<{ code?: string }>;
    };
    const activeId = typeof parsed.active_manifest === "string" ? parsed.active_manifest : undefined;
    const active = activeId ? parsed.manifests?.[activeId] : undefined;
    const statuses = [
      ...(parsed.validation_status ?? []),
      ...(active?.validation_status ?? []),
    ]
      .map((s) => (typeof s.code === "string" ? s.code : ""))
      .filter(Boolean);
    const fatalErrors = statuses.filter((code) => FATAL_VALIDATION_CODES.has(code));
    const alg = active?.signature_info?.alg;
    const algLower = (alg ?? "").toLowerCase();
    const pqcReady = /ml-dsa|slh-dsa|dilithium|falcon/.test(algLower);
    const cnsa20Compliant = pqcReady || algLower === "es384" || algLower === "es512" || algLower === "ps384" || algLower === "ps512";

    return {
      ok: Boolean(activeId) && fatalErrors.length === 0,
      file: resolvedFile,
      ...(sha384 ? { sha384 } : {}),
      ...(activeId ? { activeManifest: activeId } : {}),
      ...(active?.claim_generator ? { claimGenerator: active.claim_generator } : {}),
      ...(active?.title ? { title: active.title } : {}),
      ...(active?.signature_info?.issuer ? { signer: active.signature_info.issuer } : {}),
      ...(alg ? { algorithm: alg } : {}),
      ...(active?.signature_info?.time ? { timestamp: active.signature_info.time } : {}),
      cnsa20Compliant,
      pqcReady,
      validationStatus: statuses,
      fatalErrors,
    };
  } catch (err) {
    return {
      ok: false,
      file: resolvedFile,
      ...(sha384 ? { sha384 } : {}),
      cnsa20Compliant: false,
      pqcReady: false,
      validationStatus: [],
      fatalErrors: [`Invalid c2patool JSON output: ${err instanceof Error ? err.message : String(err)}`],
    };
  }
}

/** 出力メディアに有効な C2PA manifest があるか確認（c2patool JSON / --info）。 */
export function probeC2paManifest(
  filePath: string,
  binary = "c2patool",
): boolean {
  const inspected = inspectC2paManifest(filePath, binary);
  if (inspected.activeManifest) return inspected.ok;
  const resolvedFile = resolve(filePath);
  const result = spawnSync(binary, [resolvedFile, "--info"], {
    encoding: "utf8",
    timeout: 30_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) return false;
  const stdout = String(result.stdout ?? "");
  if (/\bno\s+manifest\b|\bmanifest\s+(?:invalid|not\s+found)\b/i.test(stdout)) {
    return false;
  }
  return /\b(?:active\s+manifest|manifest\s+store|validated)\b/i.test(stdout);
}

export function c2patoolAvailable(binary = "c2patool"): boolean {
  const result = spawnSync(binary, ["--version"], {
    encoding: "utf8",
    timeout: 15_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return result.status === 0;
}