import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

const SAFE_HOST_RE = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/i;

export const DEFAULT_HTML_ROUTES = [
  "/",
  "/security.html",
  "/architecture.html",
  "/coding-practice.html",
  "/operations.html",
  "/integration.html",
  "/mark.html",
  "/manual.html",
  "/schemas.html",
  "/security/toc.html",
  "/security/ja/toc.html",
  "/security/slides/",
  "/security/ja/slides/",
  "/books.html",
  "/books/security/",
  "/books/security/toc.html",
  "/books/security/ja/toc.html",
  "/coding-practice/toc.html",
  "/operations/toc.html",
];

export const DEFAULT_JSON_CHECKS = [
  {
    path: "/build-evidence/site-manifest.json",
    validate: (data) =>
      Array.isArray(data?.files) && data.files.length > 0 && Array.isArray(data?.sources),
  },
  {
    path: "/data/publications-manifest.json",
    validate: (data) => Array.isArray(data?.publications) && data.publications.length >= 6,
  },
  {
    path: "/schemas/index.json",
    requireCors: true,
    validate: (data) => Array.isArray(data?.schemas) && data.schemas.length >= 10,
  },
  {
    path: "/.well-known/sorane-portal.json",
    validate: (data) => typeof data?.seq === "number" && data.seq >= 1,
  },
  {
    path: "/security/spec-ir.json",
    validate: (data) => Boolean(data && typeof data === "object"),
  },
  {
    path: "/books/security/spec-ir.json",
    validate: (data) => Boolean(data && typeof data === "object"),
  },
  {
    path: "/books/security/ja/spec-ir.json",
    validate: (data) => Boolean(data && typeof data === "object"),
  },
  {
    path: "/architecture/spec-ir.json",
    validate: (data) => Boolean(data && typeof data === "object"),
  },
  {
    path: "/coding-practice/spec-ir.json",
    validate: (data) => Boolean(data && typeof data === "object"),
  },
  {
    path: "/operations/spec-ir.json",
    validate: (data) => Boolean(data && typeof data === "object"),
  },
  {
    path: "/integration/spec-ir.json",
    validate: (data) => Boolean(data && typeof data === "object"),
  },
];

export function validateStrictCspHeader(csp) {
  if (typeof csp !== "string" || !csp.trim()) {
    return { ok: false, reason: "missing Content-Security-Policy header" };
  }
  const directives = new Map();
  for (const part of csp.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...values] = trimmed.split(/\s+/);
    directives.set(name.toLowerCase(), values);
  }
  const scriptSrc = directives.get("script-src") ?? directives.get("default-src");
  if (!scriptSrc) {
    return { ok: false, reason: "CSP missing script-src and default-src" };
  }
  if (scriptSrc.includes("'unsafe-inline'")) {
    return { ok: false, reason: "CSP script-src permits 'unsafe-inline'" };
  }
  if (scriptSrc.includes("'unsafe-eval'")) {
    return { ok: false, reason: "CSP script-src permits 'unsafe-eval'" };
  }
  return { ok: true };
}

async function fetchWithRetries(url, { headers, fetchImpl, maxAttempts, retryDelayMs, check }) {
  let lastError = "unknown_error";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchImpl(url, { headers, redirect: "follow" });
      const verdict = await check(res);
      if (verdict.ok) return { ok: true, attempts: attempt, status: res.status };
      lastError = verdict.reason;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    if (attempt < maxAttempts && retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }
  return { ok: false, attempts: maxAttempts, reason: lastError };
}

export async function runPostDeploySmoke({
  hosts = ["sorane.dev"],
  protocol = "https",
  htmlRoutes = DEFAULT_HTML_ROUTES,
  jsonChecks = DEFAULT_JSON_CHECKS,
  verifyToken,
  maxAttempts = 6,
  retryDelayMs = 3000,
  fetchImpl = fetch,
} = {}) {
  if (protocol !== "https" && protocol !== "http") {
    throw new Error(`Unsupported protocol: ${protocol}`);
  }
  const headers = {
    "User-Agent": "sorane-sites-post-deploy-smoke",
    ...(verifyToken ? { "X-Sorane-Deploy-Verify": verifyToken } : {}),
  };
  const failures = [];
  let passed = 0;

  for (const host of hosts) {
    if (!SAFE_HOST_RE.test(host)) {
      throw new Error(`Invalid smoke host: ${host}`);
    }
    const base = `${protocol}://${host}`;

    for (const route of htmlRoutes) {
      const url = `${base}${route}`;
      const result = await fetchWithRetries(url, {
        headers,
        fetchImpl,
        maxAttempts,
        retryDelayMs,
        check: async (res) => {
          if (res.status !== 200) return { ok: false, reason: `HTTP ${res.status}` };
          const cspVerdict = validateStrictCspHeader(res.headers.get("content-security-policy"));
          if (!cspVerdict.ok) return cspVerdict;
          const body = await res.text();
          if (!body || !/<html[\s>]|<!doctype html>/i.test(body)) {
            return { ok: false, reason: "response body is not HTML" };
          }
          return { ok: true };
        },
      });
      if (result.ok) passed++;
      else failures.push({ host, path: route, kind: "html", reason: result.reason });
    }

    for (const spec of jsonChecks) {
      const url = `${base}${spec.path}`;
      const result = await fetchWithRetries(url, {
        headers,
        fetchImpl,
        maxAttempts,
        retryDelayMs,
        check: async (res) => {
          if (res.status !== 200) return { ok: false, reason: `HTTP ${res.status}` };
          if (spec.requireCors) {
            const acao = res.headers.get("access-control-allow-origin");
            if (acao !== "*") {
              return {
                ok: false,
                reason: `missing Access-Control-Allow-Origin: * (got ${acao ?? "none"})`,
              };
            }
          }
          let parsed;
          try {
            parsed = await res.json();
          } catch {
            return { ok: false, reason: "invalid JSON body" };
          }
          if (spec.validate && !spec.validate(parsed)) {
            return { ok: false, reason: "JSON structural check failed" };
          }
          return { ok: true };
        },
      });
      if (result.ok) passed++;
      else failures.push({ host, path: spec.path, kind: "json", reason: result.reason });
    }
  }

  return {
    ok: failures.length === 0,
    hosts,
    passed,
    failed: failures.length,
    failures,
  };
}

function writeStepSummary(report) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  const lines = [
    "### Post-Deploy Synthetic E2E Smoke Check (`SEC-REM-07` / `OPS-IR-06`)",
    "",
    `- **Hosts**: ${report.hosts.map((h) => `\`${h}\``).join(", ")}`,
    `- **Result**: \`${report.ok ? "PASS" : "FAIL"}\` (${report.passed} passed, ${report.failed} failed)`,
  ];
  if (report.failures.length > 0) {
    lines.push("", "| Host | Path | Kind | Reason |", "| --- | --- | --- | --- |");
    for (const f of report.failures) {
      lines.push(`| \`${f.host}\` | \`${f.path}\` | ${f.kind} | ${f.reason} |`);
    }
  }
  appendFileSync(summaryPath, lines.join("\n") + "\n", "utf8");
}

async function main() {
  const { values } = parseArgs({
    options: {
      host: { type: "string", multiple: true },
      "max-attempts": { type: "string", default: "6" },
      "retry-delay-ms": { type: "string", default: "3000" },
    },
  });
  const hosts = values.host?.length ? values.host : ["sorane.dev"];
  const maxAttempts = Number.parseInt(values["max-attempts"], 10);
  const retryDelayMs = Number.parseInt(values["retry-delay-ms"], 10);
  const verifyToken = process.env.SORANE_DEPLOY_VERIFY_TOKEN?.trim() || undefined;

  const report = await runPostDeploySmoke({
    hosts,
    verifyToken,
    maxAttempts: Number.isFinite(maxAttempts) && maxAttempts > 0 ? maxAttempts : 6,
    retryDelayMs: Number.isFinite(retryDelayMs) && retryDelayMs >= 0 ? retryDelayMs : 3000,
  });
  writeStepSummary(report);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
