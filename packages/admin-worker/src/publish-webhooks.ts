import { isBlockedHostname, isBlockedIpAddress } from "../../core/src/ip-guard.ts";

const SITE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const MAX_ATTEMPTS = 8;
const LEASE_SECONDS = 180;
const WEBHOOK_FETCH_TIMEOUT_MS = 8_000;

async function hmacSha256Hex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

const ACTIVE_WEBHOOK_POLICY = `SELECT 1 FROM publish_webhook_policy p
  JOIN site_member m ON m.site_id=p.site_id AND m.sub=p.owner_sub AND m.role='owner'
  WHERE p.policy_id=publish_webhook_delivery.policy_id AND p.site_id=publish_webhook_delivery.site_id AND p.enabled=1`;

export interface PublishWebhookDeliveryRow {
  readonly id: string;
  readonly site_id: string;
  readonly approval_id: string;
  readonly policy_id: string;
  readonly candidate_digest: string;
  readonly attempts: number;
  readonly endpoint_url: string;
  readonly secret_hmac: string | null;
  readonly format: "webhook" | "websub";
}

/**
 * Parse comma-separated operator allowlist of canonical HTTPS webhook origins
 * (same strict canonical-origin format as `SOURCE_FEED_ORIGINS`).
 * Returns `null` when unset or empty (backwards-compatible: allow any SSRF-safe HTTPS origin).
 * Returns a (possibly empty) `Set<string>` when non-empty entries are configured (fail-closed).
 */
export function parseWebhookAllowedOrigins(raw?: string): Set<string> | null {
  if (!raw) return null;
  const entries = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0) return null;
  const allowed = new Set<string>();
  for (const entry of entries) {
    if (/[\r\n\x00-\x1f\x7f]/.test(entry)) continue;
    try {
      const parsed = new URL(entry);
      if (
        parsed.protocol === "https:" &&
        parsed.origin === entry &&
        !parsed.username &&
        !parsed.password &&
        (parsed.port === "" || parsed.port === "443") &&
        !isBlockedHostname(parsed.hostname) &&
        !isBlockedIpAddress(parsed.hostname)
      ) {
        allowed.add(parsed.origin);
      }
    } catch {
      // Ignore malformed entries; valid origins still apply, or empty set fails closed.
    }
  }
  return allowed;
}

/** Validate webhook/WebSub endpoint URL (HTTPS only, default port, SSRF-safe, optional origin allowlist). */
export function validateWebhookEndpointUrl(raw: string, allowedOrigins?: string): string {
  if (/[\r\n\x00-\x1f\x7f]/.test(raw)) {
    throw new Error("invalid_webhook_url");
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("invalid_webhook_url");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !url.hostname ||
    (url.port !== "" && url.port !== "443")
  ) {
    throw new Error("invalid_webhook_url");
  }
  if (isBlockedHostname(url.hostname) || isBlockedIpAddress(url.hostname)) {
    throw new Error("blocked_webhook_host");
  }
  const allowlist = parseWebhookAllowedOrigins(allowedOrigins);
  if (allowlist !== null && !allowlist.has(url.origin)) {
    throw new Error("webhook_origin_not_allowed");
  }
  return url.href;
}

export async function buildPublishWebhookRequest(
  row: PublishWebhookDeliveryRow,
  publicOrigin: string,
  publishedAt = Math.floor(Date.now() / 1000),
): Promise<{ readonly headers: Record<string, string>; readonly body: string }> {
  const pubBase = `${publicOrigin.replace(/\/$/, "")}/${row.site_id}/`;
  if (row.format === "websub") {
    const form = new URLSearchParams({
      "hub.mode": "publish",
      "hub.url": `${pubBase}feed.xml`,
    });
    return {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "sorane-publish-webhook/0.5",
      },
      body: form.toString(),
    };
  }

  const payload = JSON.stringify({
    event: "site.published",
    site_id: row.site_id,
    approval_id: row.approval_id,
    candidate_digest: row.candidate_digest,
    publication_url: pubBase,
    catalog_url: `${pubBase}catalog.jsonld`,
    dcat_url: `${pubBase}catalog-dcat.jsonld`,
    dcat_turtle_url: `${pubBase}catalog-dcat.ttl`,
    faq_data_url: `${pubBase}data/faq.json`,
    okfc_url: `${pubBase}okf/site.okfc`,
    portal_pointer_url: `${pubBase}.well-known/sorane-portal.json`,
    published_at: publishedAt,
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "User-Agent": "sorane-publish-webhook/0.5",
    "X-Sorane-Event": "site.published",
    "X-Sorane-Delivery": row.id,
  };
  if (row.secret_hmac) {
    const sig = await hmacSha256Hex(row.secret_hmac, payload);
    headers["X-Sorane-Signature-256"] = `sha256=${sig}`;
  }
  return { headers, body: payload };
}

/**
 * Durable outbox drain for publication webhooks / WebSub hubs.
 * Re-verifies owner membership and HTTPS SSRF guard before each outbound POST.
 */
export interface WebhookPreparedStatement {
  bind(...values: unknown[]): WebhookPreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta: { changes?: number } }>;
}

export interface WebhookDbSession {
  prepare(sql: string): WebhookPreparedStatement;
}

export interface PublishWebhookEnv {
  readonly DB: {
    withSession(constraint?: string): WebhookDbSession;
  };
  readonly PUBLIC_ORIGIN: string;
  readonly WEBHOOK_ALLOWED_ORIGINS?: string;
}

export interface DrainPublishWebhooksResult {
  sent: number;
  retried: number;
  failed: number;
  cancelled: number;
}

export async function drainPublishWebhooks(
  env: PublishWebhookEnv,
  opts: {
    readonly siteId?: string;
    readonly limit?: number;
    readonly fetchImpl?: typeof fetch;
    readonly now?: () => number;
  } = {},
): Promise<DrainPublishWebhooksResult> {
  const summary: DrainPublishWebhooksResult = { sent: 0, retried: 0, failed: 0, cancelled: 0 };
  if (opts.siteId !== undefined && !SITE.test(opts.siteId)) return summary;

  const db = env.DB.withSession("first-primary");
  const timestamp = opts.now ?? (() => Math.floor(Date.now() / 1000));
  const now = timestamp();
  const limit = Math.max(1, Math.min(25, opts.limit ?? 10));
  const fetcher = opts.fetchImpl ?? fetch;

  const cancelQuery = opts.siteId
    ? db
        .prepare(
          `UPDATE publish_webhook_delivery SET state='cancelled',lease_token=NULL,lease_until=0
           WHERE site_id=? AND state IN ('pending','sending') AND lease_until<=?
           AND NOT EXISTS(${ACTIVE_WEBHOOK_POLICY})`,
        )
        .bind(opts.siteId, now)
    : db
        .prepare(
          `UPDATE publish_webhook_delivery SET state='cancelled',lease_token=NULL,lease_until=0
           WHERE state IN ('pending','sending') AND lease_until<=?
           AND NOT EXISTS(${ACTIVE_WEBHOOK_POLICY})`,
        )
        .bind(now);
  const cancelled = await cancelQuery.run();
  summary.cancelled = cancelled.meta.changes ?? 0;

  for (let i = 0; i < limit; i++) {
    const t = timestamp();
    const token = crypto.randomUUID();
    const claimed = opts.siteId
      ? await db
          .prepare(
            `UPDATE publish_webhook_delivery
             SET state='sending',lease_token=?,lease_until=?
             WHERE id=(
               SELECT id FROM publish_webhook_delivery
               WHERE site_id=? AND state IN ('pending','sending') AND lease_until<=? AND next_at<=?
                 AND attempts<? AND EXISTS(${ACTIVE_WEBHOOK_POLICY})
               ORDER BY next_at,id LIMIT 1
             )
             RETURNING id,site_id,approval_id,policy_id,candidate_digest,attempts`,
          )
          .bind(token, t + LEASE_SECONDS, opts.siteId, t, t, MAX_ATTEMPTS)
          .first<
            Pick<
              PublishWebhookDeliveryRow,
              "id" | "site_id" | "approval_id" | "policy_id" | "candidate_digest" | "attempts"
            >
          >()
      : await db
          .prepare(
            `UPDATE publish_webhook_delivery
             SET state='sending',lease_token=?,lease_until=?
             WHERE id=(
               SELECT id FROM publish_webhook_delivery
               WHERE state IN ('pending','sending') AND lease_until<=? AND next_at<=?
                 AND attempts<? AND EXISTS(${ACTIVE_WEBHOOK_POLICY})
               ORDER BY next_at,id LIMIT 1
             )
             RETURNING id,site_id,approval_id,policy_id,candidate_digest,attempts`,
          )
          .bind(token, t + LEASE_SECONDS, t, t, MAX_ATTEMPTS)
          .first<
            Pick<
              PublishWebhookDeliveryRow,
              "id" | "site_id" | "approval_id" | "policy_id" | "candidate_digest" | "attempts"
            >
          >();
    if (!claimed) break;

    const row = await db
      .prepare(
        `SELECT d.id,d.site_id,d.approval_id,d.policy_id,d.candidate_digest,d.attempts,
                p.endpoint_url,p.secret_hmac,p.format
         FROM publish_webhook_delivery d
         JOIN publish_webhook_policy p ON p.policy_id=d.policy_id AND p.site_id=d.site_id
         JOIN site_member m ON m.site_id=p.site_id AND m.sub=p.owner_sub AND m.role='owner'
         WHERE d.id=? AND d.lease_token=? AND p.enabled=1`,
      )
      .bind(claimed.id, token)
      .first<PublishWebhookDeliveryRow>();

    if (!row) {
      await db
        .prepare(
          `UPDATE publish_webhook_delivery SET state='cancelled',lease_token=NULL,lease_until=0
           WHERE id=? AND lease_token=?`,
        )
        .bind(claimed.id, token)
        .run();
      summary.cancelled++;
      continue;
    }

    if (
      !SITE.test(row.site_id) ||
      !UUID.test(row.approval_id) ||
      !SHA256.test(row.candidate_digest)
    ) {
      await db
        .prepare(
          `UPDATE publish_webhook_delivery SET state='failed',lease_token=NULL,lease_until=0,error_code='invalid_row'
           WHERE id=? AND lease_token=?`,
        )
        .bind(row.id, token)
        .run();
      summary.failed++;
      continue;
    }

    let targetUrl: string;
    try {
      targetUrl = validateWebhookEndpointUrl(row.endpoint_url, env.WEBHOOK_ALLOWED_ORIGINS);
    } catch (err) {
      const code = err instanceof Error ? err.message : "invalid_webhook_url";
      await db
        .prepare(
          `UPDATE publish_webhook_delivery SET state='failed',lease_token=NULL,lease_until=0,error_code=?
           WHERE id=? AND lease_token=?`,
        )
        .bind(code, row.id, token)
        .run();
      summary.failed++;
      continue;
    }

    const req = await buildPublishWebhookRequest(row, env.PUBLIC_ORIGIN, t);
    let status = 0;
    let errCode: string | null = null;
    try {
      const res = await fetcher(targetUrl, {
        method: "POST",
        headers: req.headers,
        body: req.body,
        redirect: "manual",
        signal: AbortSignal.timeout(WEBHOOK_FETCH_TIMEOUT_MS),
      });
      status = res.status;
      await res.body?.cancel();
    } catch {
      errCode = "network_error";
    }

    const attempts = row.attempts + 1;
    if (status >= 200 && status < 300) {
      await db
        .prepare(
          `UPDATE publish_webhook_delivery
           SET state='sent',attempts=?,delivered_at=?,lease_token=NULL,lease_until=0,error_code=NULL
           WHERE id=? AND lease_token=?`,
        )
        .bind(attempts, timestamp(), row.id, token)
        .run();
      summary.sent++;
    } else if (status >= 400 && status < 500 && status !== 429) {
      await db
        .prepare(
          `UPDATE publish_webhook_delivery
           SET state='failed',attempts=?,lease_token=NULL,lease_until=0,error_code=?
           WHERE id=? AND lease_token=?`,
        )
        .bind(attempts, `http_${status}`, row.id, token)
        .run();
      summary.failed++;
    } else if (attempts >= MAX_ATTEMPTS) {
      await db
        .prepare(
          `UPDATE publish_webhook_delivery
           SET state='failed',attempts=?,lease_token=NULL,lease_until=0,error_code=?
           WHERE id=? AND lease_token=?`,
        )
        .bind(attempts, errCode ?? `http_${status || 0}`, row.id, token)
        .run();
      summary.failed++;
    } else {
      const backoff = Math.min(3600, 30 * 2 ** (attempts - 1));
      await db
        .prepare(
          `UPDATE publish_webhook_delivery
           SET state='pending',attempts=?,next_at=?,lease_token=NULL,lease_until=0,error_code=?
           WHERE id=? AND lease_token=?`,
        )
        .bind(attempts, timestamp() + backoff, errCode ?? `http_${status || 0}`, row.id, token)
        .run();
      summary.retried++;
    }
  }

  return summary;
}

/**
 * Send an owner-initiated test ping to a registered publish webhook or WebSub hub.
 * Re-verifies active owner membership and SSRF URL constraints; never returns secrets.
 */
export async function sendTestWebhookPing(
  env: PublishWebhookEnv,
  siteId: string,
  policyId: string,
  opts: { readonly fetchImpl?: typeof fetch; readonly now?: () => number } = {},
): Promise<{ readonly ok: boolean; readonly status: number; readonly error_code: string | null }> {
  if (!SITE.test(siteId) || !UUID.test(policyId)) {
    return { ok: false, status: 400, error_code: "invalid_input" };
  }
  const db = env.DB.withSession("first-primary");
  const row = await db
    .prepare(
      `SELECT p.site_id,p.policy_id,p.endpoint_url,p.secret_hmac,p.format
       FROM publish_webhook_policy p
       JOIN site_member m ON m.site_id=p.site_id AND m.sub=p.owner_sub AND m.role='owner'
       WHERE p.site_id=? AND p.policy_id=?`,
    )
    .bind(siteId, policyId)
    .first<{
      site_id: string;
      policy_id: string;
      endpoint_url: string;
      secret_hmac: string | null;
      format: "webhook" | "websub";
    }>();
  if (!row) {
    return { ok: false, status: 404, error_code: "webhook_not_found" };
  }

  let targetUrl: string;
  try {
    targetUrl = validateWebhookEndpointUrl(row.endpoint_url, env.WEBHOOK_ALLOWED_ORIGINS);
  } catch (err) {
    return {
      ok: false,
      status: 400,
      error_code: err instanceof Error ? err.message : "invalid_webhook_url",
    };
  }

  const ts = (opts.now ?? (() => Math.floor(Date.now() / 1000)))();
  const fetcher = opts.fetchImpl ?? fetch;
  let headers: Record<string, string>;
  let body: string;

  if (row.format === "websub") {
    const pubBase = `${env.PUBLIC_ORIGIN.replace(/\/$/, "")}/${siteId}/`;
    const form = new URLSearchParams({
      "hub.mode": "publish",
      "hub.url": `${pubBase}feed.xml`,
    });
    headers = {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "sorane-publish-webhook/0.5",
    };
    body = form.toString();
  } else {
    body = JSON.stringify({
      event: "site.webhook.ping",
      site_id: siteId,
      policy_id: policyId,
      timestamp: ts,
    });
    headers = {
      "Content-Type": "application/json; charset=utf-8",
      "User-Agent": "sorane-publish-webhook/0.5",
      "X-Sorane-Event": "site.webhook.ping",
    };
    if (row.secret_hmac) {
      headers["X-Sorane-Signature-256"] = `sha256=${await hmacSha256Hex(row.secret_hmac, body)}`;
    }
  }

  try {
    const res = await fetcher(targetUrl, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(WEBHOOK_FETCH_TIMEOUT_MS),
    });
    const ok = res.status >= 200 && res.status < 300;
    await res.body?.cancel();
    return {
      ok,
      status: res.status,
      error_code: ok ? null : `http_${res.status}`,
    };
  } catch {
    return { ok: false, status: 502, error_code: "network_error" };
  }
}

/**
 * Reset a failed delivery belonging to an active owner policy and attempt immediate redelivery.
 */
export async function retryWebhookDelivery(
  env: PublishWebhookEnv,
  siteId: string,
  deliveryId: string,
  opts: { readonly fetchImpl?: typeof fetch; readonly now?: () => number } = {},
): Promise<{ readonly retried: boolean; readonly drain?: DrainPublishWebhooksResult }> {
  if (!SITE.test(siteId) || !deliveryId || deliveryId.length > 128) {
    return { retried: false };
  }
  const db = env.DB.withSession("first-primary");
  const ts = (opts.now ?? (() => Math.floor(Date.now() / 1000)))();
  const res = await db
    .prepare(
      `UPDATE publish_webhook_delivery
       SET state='pending',attempts=0,next_at=?,lease_token=NULL,lease_until=0,error_code=NULL
       WHERE id=? AND site_id=? AND state='failed' AND EXISTS(${ACTIVE_WEBHOOK_POLICY})`,
    )
    .bind(ts, deliveryId, siteId)
    .run();
  if ((res.meta.changes ?? 0) !== 1) {
    return { retried: false };
  }
  const drain = await drainPublishWebhooks(env, {
    siteId,
    limit: 1,
    fetchImpl: opts.fetchImpl,
    now: opts.now,
  });
  return { retried: true, drain };
}
