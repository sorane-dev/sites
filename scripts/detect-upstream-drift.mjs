import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

export const DEFAULT_HOST = "sorane.dev";

export const TRACKED_REPOS = [
  "sorane-dev/sorane.dev",
  "sorane-dev/sorane",
  "sorane-dev/mark",
  "sorane-dev/typeset",
];

export const TRACKED_SCHEMA_SOURCES = [
  {
    repo: "sorane-dev/mark",
    dir: "schemas",
    match: (name) => name.endsWith(".schema.json"),
  },
  {
    repo: "sorane-dev/xml",
    dir: "schemas",
    match: (name) => name.endsWith(".schema.json"),
  },
  {
    repo: "sorane-dev/send",
    dir: "docs/schemas",
    match: (name) => name.endsWith(".schema.json") || name.endsWith(".openapi.json"),
  },
];

const SHA40_RE = /^[0-9a-f]{40}$/;
const SAFE_HOST_RE = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;

export function parseDeployedSources(manifest) {
  const sources = new Map();
  if (!manifest || !Array.isArray(manifest.sources)) return sources;
  for (const entry of manifest.sources) {
    if (typeof entry !== "string") continue;
    const m = /^github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40})$/.exec(entry);
    if (m) sources.set(m[1], m[2]);
  }
  return sources;
}

export function parseDeployedSchemaHashes(manifest) {
  const hashes = new Map();
  if (!manifest || !Array.isArray(manifest.files)) return hashes;
  for (const entry of manifest.files) {
    if (!entry || typeof entry.path !== "string" || typeof entry.sha256 !== "string") continue;
    const m = /^schemas\/([A-Za-z0-9_.-]+\.(?:schema|openapi)\.json)$/.exec(entry.path);
    if (m) hashes.set(m[1], entry.sha256);
  }
  return hashes;
}

function defaultLsRemote(repo) {
  const url = `https://github.com/${repo}.git`;
  const out = execFileSync("git", ["ls-remote", url, "refs/heads/main"], {
    encoding: "utf8",
    timeout: 15_000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  const sha = out.split(/\s+/)[0] ?? "";
  if (!SHA40_RE.test(sha)) {
    throw new Error(`Invalid git ls-remote SHA for ${repo}`);
  }
  return sha;
}

function sha256Buffer(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function assertSafeRawUrl(rawUrl, repo) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error(`Refusing non-HTTPS schema URL for ${repo}`);
  }
  if (parsed.hostname !== "raw.githubusercontent.com") {
    throw new Error(`Unexpected schema download host for ${repo}: ${parsed.hostname}`);
  }
  if (!parsed.pathname.startsWith(`/${repo}/`)) {
    throw new Error(`Schema download path escaped ${repo}`);
  }
  return parsed.toString();
}

export async function fetchUpstreamSchemaHashes({
  schemaSources = TRACKED_SCHEMA_SOURCES,
  githubToken,
  fetchImpl = fetch,
} = {}) {
  const upstreamHashes = new Map();
  const apiHeaders = {
    Accept: "application/vnd.github+json",
    "User-Agent": "sorane-sites-drift-detector",
    ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
  };

  for (const source of schemaSources) {
    const apiUrl = `https://api.github.com/repos/${source.repo}/contents/${source.dir}?ref=main`;
    const listRes = await fetchImpl(apiUrl, { headers: apiHeaders, redirect: "error" });
    if (!listRes.ok) {
      throw new Error(`Failed to list ${source.repo}/${source.dir}: HTTP ${listRes.status}`);
    }
    const items = await listRes.json();
    if (!Array.isArray(items)) {
      throw new Error(`Unexpected contents response for ${source.repo}/${source.dir}`);
    }
    for (const item of items) {
      if (!item || item.type !== "file" || typeof item.name !== "string") continue;
      if (!source.match(item.name)) continue;
      if (typeof item.download_url !== "string") {
        throw new Error(`Missing download_url for ${source.repo}/${source.dir}/${item.name}`);
      }
      const safeUrl = assertSafeRawUrl(item.download_url, source.repo);
      const rawRes = await fetchImpl(safeUrl, {
        headers: { "User-Agent": "sorane-sites-drift-detector" },
        redirect: "error",
      });
      if (!rawRes.ok) {
        throw new Error(
          `Failed to download ${source.repo}/${source.dir}/${item.name}: HTTP ${rawRes.status}`,
        );
      }
      const bytes = Buffer.from(await rawRes.arrayBuffer());
      upstreamHashes.set(item.name, sha256Buffer(bytes));
    }
  }
  return upstreamHashes;
}

export async function detectUpstreamDrift({
  host = DEFAULT_HOST,
  repos = TRACKED_REPOS,
  schemaSources = TRACKED_SCHEMA_SOURCES,
  verifyToken,
  githubToken,
  fetchImpl = fetch,
  lsRemoteImpl = defaultLsRemote,
  checkSchemas = true,
} = {}) {
  if (!SAFE_HOST_RE.test(host)) {
    throw new Error(`Invalid host: ${host}`);
  }
  const manifestUrl = `https://${host}/build-evidence/site-manifest.json`;
  const headers = {
    "User-Agent": "sorane-sites-drift-detector",
    ...(verifyToken ? { "X-Sorane-Deploy-Verify": verifyToken } : {}),
  };
  const res = await fetchImpl(manifestUrl, { headers, redirect: "error" });
  if (!res.ok) {
    throw new Error(`Failed to fetch live site-manifest.json from ${host}: HTTP ${res.status}`);
  }
  const manifest = await res.json();
  const deployedSources = parseDeployedSources(manifest);
  const reasons = [];
  const repoStatus = {};

  for (const repo of repos) {
    const deployedSha = deployedSources.get(repo) ?? null;
    const upstreamSha = await lsRemoteImpl(repo);
    const drifted = deployedSha !== upstreamSha;
    repoStatus[repo] = { deployed: deployedSha, upstream: upstreamSha, drifted };
    if (drifted) {
      reasons.push(
        `${repo}:${deployedSha ? deployedSha.slice(0, 7) : "missing"}->${upstreamSha.slice(0, 7)}`,
      );
    }
  }

  let schemaStatus = { checked: false, drifted: false, changes: [] };
  if (checkSchemas) {
    const deployedSchemas = parseDeployedSchemaHashes(manifest);
    const upstreamSchemas = await fetchUpstreamSchemaHashes({
      schemaSources,
      githubToken,
      fetchImpl,
    });
    const changes = [];
    for (const [name, sha] of upstreamSchemas.entries()) {
      const prev = deployedSchemas.get(name);
      if (!prev) changes.push(`added:${name}`);
      else if (prev !== sha) changes.push(`modified:${name}`);
    }
    for (const name of deployedSchemas.keys()) {
      if (!upstreamSchemas.has(name)) changes.push(`removed:${name}`);
    }
    changes.sort();
    schemaStatus = { checked: true, drifted: changes.length > 0, changes };
    if (changes.length > 0) {
      reasons.push(`schemas(${changes.join(",")})`);
    }
  }

  return {
    shouldBuild: reasons.length > 0,
    reason: reasons.length > 0 ? reasons.join("; ") : "up_to_date",
    host,
    repos: repoStatus,
    schemas: schemaStatus,
  };
}

function writeGithubOutput(key, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const clean = String(value).replace(/[\r\n]+/g, " ");
  appendFileSync(outputPath, `${key}=${clean}\n`, "utf8");
}

function writeStepSummary(report) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  const lines = [
    "### Upstream Drift Detection",
    "",
    `- **Host**: \`${report.host}\``,
    `- **Should build**: \`${report.shouldBuild}\``,
    `- **Reason**: \`${report.reason}\``,
    "",
  ];
  appendFileSync(summaryPath, lines.join("\n") + "\n", "utf8");
}

async function main() {
  const { values } = parseArgs({
    options: {
      host: { type: "string", default: DEFAULT_HOST },
      "force-on-error": { type: "boolean", default: false },
      "skip-schemas": { type: "boolean", default: false },
    },
  });
  const verifyToken = process.env.SORANE_DEPLOY_VERIFY_TOKEN?.trim() || undefined;
  const githubToken = process.env.GITHUB_TOKEN?.trim() || undefined;
  try {
    const report = await detectUpstreamDrift({
      host: values.host,
      verifyToken,
      githubToken,
      checkSchemas: !values["skip-schemas"],
    });
    writeGithubOutput("should_build", report.shouldBuild ? "true" : "false");
    writeGithubOutput("reason", report.reason);
    writeStepSummary(report);
    console.log(JSON.stringify(report, null, 2));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (values["force-on-error"]) {
      const fallback = {
        shouldBuild: true,
        reason: `probe_error_fallback:${message}`,
        host: values.host,
      };
      writeGithubOutput("should_build", "true");
      writeGithubOutput("reason", fallback.reason);
      writeStepSummary(fallback);
      console.error(JSON.stringify(fallback, null, 2));
      return;
    }
    console.error(JSON.stringify({ ok: false, error: message }, null, 2));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
