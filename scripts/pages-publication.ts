import { createHash, randomUUID } from "node:crypto";

export type Statement = { sql: string; params?: (string | number)[] };
export type Deployment = {
  id: string;
  url: string;
  environment: string;
  latest_stage: { status: string };
  deployment_trigger: { metadata: { branch: string; commit_hash: string } };
};
export type Publication = {
  origin: string;
  site_id: string;
  event_id: string;
  deployment_id: string;
  form_digest: string;
  policy_digest: string;
  enabled: number;
};
export type PublicationIO = {
  query: (statements: Statement[]) => Promise<Record<string, unknown>[][]>;
  current: () => Promise<Deployment>;
  deployment: (id: string) => Promise<Deployment>;
  deploy: (onCreated: (id: string) => void) => Promise<string>;
  rollback: (id: string) => Promise<void>;
  verify: (deployment: Deployment, publication: Publication[]) => Promise<void>;
};
export type PublicationPlan = {
  site: string;
  origins: string[];
  actor: string;
  commit: string;
  formDigest: string;
  enabled: boolean;
  rollback?: string;
  syncCurrent?: boolean;
};
export const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SHA = /^[0-9a-f]{64}$/;
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const formPresent = (html: string) =>
  /<form\b[^>]*data-sorane-contact\b[^>]*action="\/_contact"/.test(html);
function rewriteScriptElements(html: string, transform: (script: string) => string): string {
  const lower = html.toLowerCase();
  let out = "";
  let i = 0;
  while (i < html.length) {
    const start = lower.indexOf("<script", i);
    if (start === -1) {
      out += html.slice(i);
      break;
    }
    const boundary = lower[start + 7];
    if (
      boundary !== ">" &&
      boundary !== " " &&
      boundary !== "\t" &&
      boundary !== "\n" &&
      boundary !== "\r" &&
      boundary !== "\f" &&
      boundary !== "/"
    ) {
      out += html.slice(i, start + 7);
      i = start + 7;
      continue;
    }
    const openEnd = html.indexOf(">", start + 7);
    if (openEnd === -1) {
      out += html.slice(i);
      break;
    }
    const closeStart = lower.indexOf("</script", openEnd + 1);
    if (closeStart === -1) {
      out += html.slice(i);
      break;
    }
    const closeEnd = html.indexOf(">", closeStart + 8);
    if (closeEnd === -1) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, start);
    out += transform(html.slice(start, closeEnd + 1));
    i = closeEnd + 1;
  }
  return out;
}

const CF_BEACON_SRC_RE = /\bsrc="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js[^"]*"/;

// Pages injects this analytics script after the uploaded HTML has been hashed.
// No other HTML changes are ignored.
export const withoutPagesAnalytics = (html: string) =>
  rewriteScriptElements(html, (script) => {
    const openEnd = script.indexOf(">");
    const openTag = script.slice(0, openEnd + 1);
    const body = script.slice(openEnd + 1, script.lastIndexOf("<"));
    if (
      body === "" &&
      script.startsWith("<script") &&
      script.endsWith("</script>") &&
      CF_BEACON_SRC_RE.test(openTag)
    ) {
      return "";
    }
    return script;
  });

export function withoutPagesTransforms(html: string) {
  return rewriteScriptElements(withoutPagesAnalytics(html), (script) => {
    if (!script.startsWith("<script>") || !script.endsWith("</script>")) return script;
    // Bot Management adds this reviewed bootstrap on custom domains, with a
    // fresh ray and timestamp. Pin its entire remaining source: a script that
    // merely mentions Cloudflare, or contains extra code, must still fail.
    const params = /window\.__CF\$cv\$params=\{r:'([a-f0-9]{16})',t:'[A-Za-z0-9+/=]+'\};/.exec(
      script,
    );
    if (!params) return script;
    const canonical = script.replace(params[0], "window.__CF$cv$params={r:'RAY',t:'TIME'};");
    if (digest(canonical) === "016660f3823e7f69cbe84c7b6e6e3219103232ab0ac3cf4094bb7a48cfffef36")
      return "";
    // The newer bootstrap also incorporates the same ray ID in the script URL.
    const withRayUrl = canonical.replace(`?ray=${params[1]}`, "?ray=RAY");
    return digest(withRayUrl) === "69dd8893936a4d122ab9539efcddaa035fe04cda961ccc480c7a2a75b6d07d64"
      ? ""
      : script;
  });
}

export function policyDigest(
  site: string,
  origin: string,
  deployment: string,
  formDigest: string,
  enabled: number,
) {
  return digest(JSON.stringify({ site, origin, deployment, formDigest, enabled }));
}

export function records(
  plan: Pick<PublicationPlan, "site" | "origins" | "formDigest" | "enabled">,
  deployment: string,
): Publication[] {
  return plan.origins.map((origin) => ({
    origin,
    site_id: plan.site,
    event_id: randomUUID(),
    deployment_id: deployment,
    form_digest: plan.formDigest,
    enabled: Number(plan.enabled),
    policy_digest: policyDigest(
      plan.site,
      origin,
      deployment,
      plan.formDigest,
      Number(plan.enabled),
    ),
  }));
}

function validate(records: Publication[], site: string, origins: string[]) {
  if (
    records.length !== origins.length ||
    new Set(records.map((p) => p.origin)).size !== origins.length ||
    records.some(
      (p) =>
        !origins.includes(p.origin) ||
        p.site_id !== site ||
        !UUID.test(p.event_id) ||
        !UUID.test(p.deployment_id) ||
        !SHA.test(p.form_digest) ||
        ![0, 1].includes(p.enabled) ||
        p.policy_digest !== policyDigest(site, p.origin, p.deployment_id, p.form_digest, p.enabled),
    )
  )
    throw new Error("invalid_publication");
}

export function publicationStatements(
  next: Publication[],
  actor: string,
  reason: string,
  expected?: Publication[],
): Statement[] {
  if (
    !next.length ||
    !actor ||
    actor.length > 255 ||
    !reason ||
    reason.length > 1000 ||
    /[\x00-\x1f\x7f]/.test(actor + reason)
  )
    throw new Error("invalid_audit");
  if (next.some((p) => /[\x00-\x1f\x7f]/.test(p.origin + p.site_id)))
    throw new Error("invalid_publication");
  validate(
    next,
    next[0].site_id,
    next.map((p) => p.origin),
  );
  if (expected)
    validate(
      expected,
      next[0].site_id,
      next.map((p) => p.origin),
    );
  // Check every origin before changing any of them. D1 executes the entire batch
  // atomically; a stale publication or revoked owner aborts the audit and pointers.
  const guardSql =
    expected && expected.length > 0
      ? expected
          .map(
            () =>
              "EXISTS(SELECT 1 FROM pages_contact_publication WHERE origin=? AND site_id=? AND event_id=?)",
          )
          .join(" AND ")
      : "1";
  const guardParams =
    expected && expected.length > 0
      ? expected.flatMap((p) => [p.origin, p.site_id, p.event_id])
      : [];
  const statements: Statement[] = [];
  for (const [index, p] of next.entries()) {
    const owner =
      p.enabled === 0 ? "1" : "EXISTS(SELECT 1 FROM site_member WHERE site_id=? AND role='owner')";
    const ownerParams = p.enabled === 0 ? [] : [p.site_id];
    const rowGuardSql = index === 0 ? guardSql : "1";
    const rowGuardParams = index === 0 ? guardParams : [];
    statements.push({
      sql: `INSERT INTO pages_contact_event(id,site_id,origin,deployment_id,form_digest,policy_digest,enabled,actor,reason,created_at)
VALUES(?,?,?,?,?,?,?,?,?,
CASE WHEN ${owner} AND ${rowGuardSql} THEN unixepoch() ELSE NULL END)`,
      params: [
        p.event_id,
        p.site_id,
        p.origin,
        p.deployment_id,
        p.form_digest,
        p.policy_digest,
        p.enabled,
        actor,
        reason,
        ...ownerParams,
        ...rowGuardParams,
      ],
    });
    statements.push({
      sql: `INSERT INTO pages_contact_publication(origin,site_id,event_id,deployment_id,form_digest,policy_digest,enabled,published_at)
VALUES(?,?,?,?,?,?,?,unixepoch())
ON CONFLICT(origin) DO UPDATE SET site_id=excluded.site_id,event_id=excluded.event_id,deployment_id=excluded.deployment_id,
form_digest=excluded.form_digest,policy_digest=excluded.policy_digest,enabled=excluded.enabled,published_at=excluded.published_at`,
      params: [
        p.origin,
        p.site_id,
        p.event_id,
        p.deployment_id,
        p.form_digest,
        p.policy_digest,
        p.enabled,
      ],
    });
  }
  return statements;
}

/**
 * Formats a parameterized Statement as self-contained SQL strictly for CLI
 * scripts that emit statements for manual `wrangler d1 execute`.
 */
export function formatStatementForCli(stmt: Statement): string {
  const params = stmt.params ?? [];
  const placeholderCount = (stmt.sql.match(/\?/g) ?? []).length;
  if (placeholderCount !== params.length) {
    throw new Error("statement_parameter_count_mismatch");
  }
  let idx = 0;
  return stmt.sql.replace(/\?/g, () => {
    const val = params[idx++];
    if (typeof val === "number") {
      if (!Number.isInteger(val)) throw new Error("invalid_sql_number");
      return String(val);
    }
    if (typeof val === "string") {
      if (/[\x00-\x1f\x7f]/.test(val)) throw new Error("invalid_sql_string");
      return `'${val.replaceAll("'", "''")}'`;
    }
    throw new Error("unsupported_sql_parameter");
  });
}

function production(d: Deployment) {
  if (
    !UUID.test(d.id) ||
    d.environment !== "production" ||
    d.latest_stage?.status !== "success" ||
    d.deployment_trigger?.metadata?.branch !== "main" ||
    d.url !== `https://${d.id.slice(0, 8)}.sorane.pages.dev`
  )
    throw new Error("invalid_production_deployment");
}

async function readPolicies(io: PublicationIO, plan: PublicationPlan): Promise<Publication[]> {
  const result = await io.query([
    { sql: "SELECT * FROM pages_contact_publication WHERE site_id=?", params: [plan.site] },
  ]);
  const rows = result[0] as Publication[];
  validate(rows, plan.site, plan.origins);
  return rows;
}

async function history(
  io: PublicationIO,
  plan: PublicationPlan,
  deployment: string,
): Promise<Publication[]> {
  const result = await io.query(
    plan.origins.map((origin) => ({
      sql: `SELECT origin,site_id,id AS event_id,deployment_id,form_digest,policy_digest,enabled FROM pages_contact_event
WHERE site_id=? AND origin=? AND deployment_id=? AND reason NOT LIKE 'pause:%' ORDER BY created_at DESC,rowid DESC LIMIT 1`,
      params: [plan.site, origin, deployment],
    })),
  );
  const rows = result.flat() as Publication[];
  validate(rows, plan.site, plan.origins);
  return rows;
}

const same = (a: Publication[], b: Publication[]) =>
  a.length === b.length &&
  a.every((p) => b.some((q) => q.origin === p.origin && q.event_id === p.event_id));
const renew = (rows: Publication[], enabled?: number) =>
  rows.map((p) => ({
    ...p,
    event_id: randomUUID(),
    enabled: enabled ?? p.enabled,
    policy_digest: policyDigest(
      p.site_id,
      p.origin,
      p.deployment_id,
      p.form_digest,
      enabled ?? p.enabled,
    ),
  }));

export async function publishPages(io: PublicationIO, plan: PublicationPlan) {
  let phase = "preflight",
    previous: Deployment | undefined,
    baseline: Publication[] | undefined;
  let ownDeployment: string | undefined,
    paused = false;
  const known: Publication[][] = [];
  const write = async (next: Publication[], expected: Publication[], reason: string) => {
    known.push(next); // A lost response may still have committed this transaction.
    await io.query(publicationStatements(next, plan.actor, reason, expected));
  };
  try {
    if (
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(plan.site) ||
      !SHA.test(plan.formDigest) ||
      !plan.actor ||
      plan.actor.length > 255 ||
      /[\x00-\x1f\x7f]/.test(plan.actor) ||
      !/^[0-9a-f]{40}$/.test(plan.commit) ||
      !plan.origins.length ||
      plan.origins.length > 8 ||
      new Set(plan.origins).size !== plan.origins.length ||
      plan.origins.some(
        (origin) => new URL(origin).origin !== origin || !origin.startsWith("https://"),
      ) ||
      (plan.rollback && (!UUID.test(plan.rollback) || plan.syncCurrent))
    )
      throw new Error("invalid_plan");
    previous = await io.current();
    production(previous);
    baseline = await readPolicies(io, plan);
    known.push(baseline);
    if (
      !plan.syncCurrent &&
      !plan.rollback &&
      baseline.some((p) => p.deployment_id !== previous!.id)
    )
      throw new Error("publication_out_of_sync");
    let target: Deployment | undefined, next: Publication[] | undefined;
    if (plan.rollback || plan.syncCurrent) {
      target = plan.syncCurrent ? previous : await io.deployment(plan.rollback!);
      production(target);
      next = renew(await history(io, plan, target.id));
    }
    const owner = await io.query([
      {
        sql: "SELECT COUNT(*) AS n FROM site_member WHERE site_id=? AND role='owner'",
        params: [plan.site],
      },
    ]);
    if ((next?.some((p) => p.enabled) ?? plan.enabled) && Number(owner[0][0]?.n) === 0)
      throw new Error("owner_required");
    phase = "pause";
    const suspended = renew(baseline, 0);
    paused = true;
    await write(suspended, baseline, "pause: Pages publication transition");
    // Recheck immediately before the external mutation. A foreign release is
    // never rolled back or granted this run's contact policy.
    if ((await io.current()).id !== previous.id) throw new Error("concurrent_deployment");
    phase = plan.rollback ? "rollback" : plan.syncCurrent ? "sync" : "deploy";
    if (plan.rollback) {
      ownDeployment = target!.id;
      await io.rollback(ownDeployment);
    } else if (!plan.syncCurrent) {
      ownDeployment = await io.deploy((id) => {
        if (UUID.test(id)) ownDeployment = id;
      });
      if (!UUID.test(ownDeployment)) throw new Error("invalid_deployment_id");
      target = await io.deployment(ownDeployment);
      production(target);
      if (target.deployment_trigger.metadata.commit_hash !== plan.commit)
        throw new Error("wrong_source_commit");
      next = records(plan, ownDeployment);
    }
    phase = "verify";
    if ((await io.current()).id !== target!.id) throw new Error("concurrent_deployment");
    await io.verify(target!, next!);
    if ((await io.current()).id !== target!.id) throw new Error("concurrent_deployment");
    phase = "activate";
    await write(next!, suspended, "publish: Verified production Pages deployment");
    if ((await io.current()).id !== target!.id) throw new Error("concurrent_deployment");
    if (!same(await readPolicies(io, plan), next!)) throw new Error("publication_changed");
    return {
      ok: true,
      phase: "complete",
      deployment_id: target!.id,
      contact_enabled: next!.some((p) => p.enabled),
      origins: next!.length,
    };
  } catch (error) {
    const allowed = new Set([
      "invalid_plan",
      "invalid_publication",
      "invalid_production_deployment",
      "publication_out_of_sync",
      "owner_required",
      "concurrent_deployment",
      "wrong_source_commit",
      "invalid_deployment_id",
      "pages_upload_failed",
      "published_form_mismatch",
      "publication_changed",
      "cloudflare_request_failed",
      "publication_query_failed",
      "wrong_production_branch",
    ]);
    const code =
      error instanceof Error && allowed.has(error.message) ? error.message : `${phase}_failed`;
    if (!paused || !baseline || !previous) return { ok: false, phase, code, recovery: "unchanged" };
    try {
      let currentPolicies = await readPolicies(io, plan);
      if (!known.some((rows) => same(rows, currentPolicies)))
        throw new Error("foreign_publication");
      // Fail closed even if activation committed but its response was lost.
      if (currentPolicies.some((p) => p.enabled)) {
        const suspended = renew(currentPolicies, 0);
        await write(suspended, currentPolicies, "pause: Failed Pages publication");
        currentPolicies = suspended;
      }
      let current = await io.current();
      production(current);
      if (current.id !== previous.id) {
        if (current.id !== ownDeployment) throw new Error("foreign_deployment");
        await io.rollback(previous.id);
        current = await io.current();
        production(current);
      }
      if (current.id !== previous.id || baseline.some((p) => p.deployment_id !== previous!.id))
        throw new Error("rollback_unverified");
      await io.verify(previous, baseline);
      if ((await io.current()).id !== previous.id) throw new Error("concurrent_deployment");
      await write(renew(baseline), currentPolicies, "restore: Failed Pages publication recovered");
      if ((await io.current()).id !== previous.id) {
        const restored = await readPolicies(io, plan);
        if (known.some((rows) => same(rows, restored)))
          await write(
            renew(restored, 0),
            restored,
            "pause: Concurrent Pages deployment during recovery",
          );
        throw new Error("concurrent_deployment");
      }
      return { ok: false, phase, code, recovery: "restored", deployment_id: previous.id };
    } catch {
      return { ok: false, phase, code, recovery: "manual_review_required" };
    }
  }
}

export function cloudflareClient(
  token: string,
  account: string,
  database: string,
  fetchImpl: typeof fetch = fetch,
) {
  if (
    !token ||
    token.trim() !== token ||
    /\s/.test(token) ||
    !/^[0-9a-f]{32}$/.test(account) ||
    !UUID.test(database)
  )
    throw new Error("invalid_cloudflare_credentials");
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}`;
  async function api(path: string, body?: unknown) {
    try {
      const response = await fetchImpl(base + path, {
        method: body === undefined ? "GET" : "POST",
        redirect: "error",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const data = (await response.json()) as { success?: boolean; result?: unknown };
      if (!response.ok || data.success !== true || data.result === undefined) throw new Error();
      return data.result;
    } catch {
      throw new Error("cloudflare_request_failed");
    }
  }
  return {
    current: async () => {
      const project = (await api("/pages/projects/sorane")) as {
        production_branch: string;
        canonical_deployment: Deployment;
      };
      if (project.production_branch !== "main") throw new Error("wrong_production_branch");
      return project.canonical_deployment;
    },
    deployment: async (id: string) => {
      if (!UUID.test(id)) throw new Error("invalid_deployment_id");
      return (await api(`/pages/projects/sorane/deployments/${id}`)) as Deployment;
    },
    rollback: async (id: string) => {
      if (!UUID.test(id)) throw new Error("invalid_deployment_id");
      await api(`/pages/projects/sorane/deployments/${id}/rollback`, {});
    },
    query: async (batch: Statement[]) => {
      const results = (await api(`/d1/database/${database}/query`, { batch })) as {
        success: boolean;
        results: Record<string, unknown>[];
      }[];
      if (
        !Array.isArray(results) ||
        results.length !== batch.length ||
        results.some((r) => r.success !== true || !Array.isArray(r.results))
      )
        throw new Error("publication_query_failed");
      return results.map((r) => r.results);
    },
  };
}

export type VerifyMismatchDiagnostic = {
  origin: string;
  attempts: number;
  status?: number;
  cf_mitigated?: string | null;
  cf_cache_status?: string | null;
  received_digest_prefix?: string;
  expected_digest_prefix: string;
  form_present?: boolean;
  body_bytes?: number;
  has_cf_cv?: boolean;
  has_beacon?: boolean;
  error?: string;
};

export type VerifyPublishedFormOptions = {
  maxAttempts?: number;
  retryDelayMs?: number;
  onMismatch?: (diagnostic: VerifyMismatchDiagnostic) => void;
  /** Optional header sent only to custom production origins (`policies`) to satisfy an operator WAF Skip rule. */
  verifyHeader?: { name: string; value: string };
};

export async function verifyPublishedForm(
  d: Deployment,
  policies: Publication[],
  fetchImpl: typeof fetch = fetch,
  options: VerifyPublishedFormOptions = {},
) {
  production(d);
  const maxAttempts = Math.max(1, Math.min(20, Math.floor(options.maxAttempts ?? 6)));
  const retryDelayMs = Math.max(0, Math.min(10000, Math.floor(options.retryDelayMs ?? 2000)));
  let extraHeader: [string, string] | undefined;
  if (options.verifyHeader) {
    const { name, value } = options.verifyHeader;
    if (
      !/^[A-Za-z0-9-]{1,64}$/.test(name) ||
      !value ||
      value.length > 256 ||
      /[\r\n\x00-\x1f\x7f]/.test(value)
    ) {
      throw new Error("invalid_verify_header");
    }
    extraHeader = [name, value];
  }
  for (const origin of [d.url, ...policies.map((p) => p.origin)]) {
    const policy = policies.find((p) => p.origin === origin) ?? policies[0];
    const reqHeaders: Record<string, string> = { "Cache-Control": "no-cache" };
    if (extraHeader && origin !== d.url) {
      reqHeaders[extraHeader[0]] = extraHeader[1];
    }
    let verified = false;
    let lastDiag: VerifyMismatchDiagnostic = {
      origin,
      attempts: 0,
      expected_digest_prefix: policy.form_digest.slice(0, 12),
    };
    for (let attempt = 0; attempt < maxAttempts && !verified; attempt++) {
      try {
        let response = await fetchImpl(origin + "/contact.html", {
          headers: reqHeaders,
          redirect: "manual",
          signal: AbortSignal.timeout(15000),
        });
        if (response.status === 308 || response.status === 301) {
          const loc = response.headers?.get("location")?.trim();
          if (loc !== "/contact" && loc !== origin + "/contact") {
            throw new Error("unexpected_redirect");
          }
          response = await fetchImpl(origin + "/contact", {
            headers: reqHeaders,
            redirect: "error",
            signal: AbortSignal.timeout(15000),
          });
        }
        const raw = await response.text();
        const html = withoutPagesTransforms(raw);
        const receivedDigest = digest(html);
        const present = formPresent(html);
        const missing = policy.form_digest === digest("") && policy.enabled === 0;
        verified = missing
          ? !present
          : response.ok && receivedDigest === policy.form_digest && (!policy.enabled || present);
        if (!verified) {
          lastDiag = {
            origin,
            attempts: attempt + 1,
            status: response.status,
            cf_mitigated: response.headers?.get("cf-mitigated") ?? null,
            cf_cache_status: response.headers?.get("cf-cache-status") ?? null,
            received_digest_prefix: receivedDigest.slice(0, 12),
            expected_digest_prefix: policy.form_digest.slice(0, 12),
            form_present: present,
            body_bytes: raw.length,
            has_cf_cv: raw.includes("__CF$cv$params"),
            has_beacon: raw.includes("cloudflareinsights.com/beacon.min.js"),
          };
        }
      } catch (err) {
        // A transient edge response must not activate an unverified form.
        lastDiag = {
          origin,
          attempts: attempt + 1,
          expected_digest_prefix: policy.form_digest.slice(0, 12),
          error: err instanceof Error ? err.name : "fetch_error",
        };
      }
      if (!verified && attempt < maxAttempts - 1 && retryDelayMs > 0)
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
    if (!verified) {
      options.onMismatch?.(lastDiag);
      throw new Error("published_form_mismatch");
    }
  }
}
