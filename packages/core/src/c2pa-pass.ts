import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { C2paAlgorithm, C2paConfig } from "./config.ts";
import type { UsagePolicyDirectives } from "./usage-policy.ts";

export interface C2paCredentials {
  readonly signCert: string;
  readonly privateKey: string;
  readonly settingsPath?: string;
  readonly algorithm?: C2paAlgorithm;
  readonly tsaUrl?: string;
}

export interface SignRasterOptions {
  readonly binary?: string;
  readonly embed?: boolean;
  readonly createIntent: string;
  readonly credentials: C2paCredentials;
  readonly usagePolicy?: UsagePolicyDirectives;
}

const RASTER_RE = /\.(jpe?g|png)$/i;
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
  if (creds.tsaUrl && /^https:\/\//i.test(creds.tsaUrl.trim())) {
    lines.push(`tsa_url = ${JSON.stringify(creds.tsaUrl.trim())}`);
  }
  writeFileSync(settingsFile, lines.join("\n") + "\n", { encoding: "utf8", mode: 0o600 });
  env.C2PATOOL_SETTINGS = settingsFile;
  return {
    env,
    cleanup: () => rmSync(tmpDir, { recursive: true, force: true }),
  };
}

/** Build `-c` manifest JSON with optional `c2pa.training-mining` assertion from `UsagePolicyDirectives`. */
export function buildC2paManifestConfig(usagePolicy?: UsagePolicyDirectives): string {
  if (!usagePolicy) return '{"assertions":[]}';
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
  if (Object.keys(entries).length === 0) return '{"assertions":[]}';
  return JSON.stringify({
    assertions: [{ label: "c2pa.training-mining", data: { entries } }],
  });
}

/** c2patool でラスタ画像に C2PA manifest を埋め込む。失敗時は false。 */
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
      buildC2paManifestConfig(opts.usagePolicy),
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

/** 出力画像に有効な C2PA manifest があるか確認（c2patool JSON / --info）。 */
export function probeC2paManifest(
  filePath: string,
  binary = "c2patool",
): boolean {
  const resolvedFile = resolve(filePath);
  const detailed = spawnSync(binary, [resolvedFile], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (detailed.status === 0 && detailed.stdout) {
    try {
      const parsed = JSON.parse(detailed.stdout) as {
        active_manifest?: unknown;
        manifests?: Record<string, { validation_status?: Array<{ code?: string }> }>;
        validation_status?: Array<{ code?: string }>;
      };
      if (typeof parsed.active_manifest === "string" && parsed.active_manifest.length > 0) {
        const statuses = [
          ...(parsed.validation_status ?? []),
          ...(parsed.manifests?.[parsed.active_manifest]?.validation_status ?? []),
        ];
        return !statuses.some((s) => typeof s.code === "string" && FATAL_VALIDATION_CODES.has(s.code));
      }
    } catch {
      // fall through to --info probe
    }
  }
  const result = spawnSync(binary, [resolvedFile, "--info"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) return false;
  const out = `${result.stdout}\n${result.stderr}`;
  return /manifest|validated|active manifest/i.test(out);
}

export function c2patoolAvailable(binary = "c2patool"): boolean {
  const result = spawnSync(binary, ["--version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return result.status === 0;
}