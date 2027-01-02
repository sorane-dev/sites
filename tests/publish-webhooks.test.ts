import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import {
  drainPublishWebhooks,
  retryWebhookDelivery,
  sendTestWebhookPing,
  validateWebhookEndpointUrl,
} from "../packages/admin-worker/src/publish-webhooks.ts";
import { COMMIT, fixture, now } from "./helpers/admin-fixture.ts";

test("validateWebhookEndpointUrl enforces HTTPS and blocks SSRF targets", () => {
  assert.equal(
    validateWebhookEndpointUrl("https://hooks.example.org/sorane"),
    "https://hooks.example.org/sorane",
  );
  for (const bad of [
    "http://hooks.example.org/sorane",
    "https://user:pass@hooks.example.org/sorane",
    "https://localhost/hook",
    "https://127.0.0.1/hook",
    "https://10.0.0.5/hook",
    "https://169.254.169.254/latest/meta-data",
    "https://192.168.1.1/hook",
    "https://[::1]/hook",
    "https://service.internal/hook",
    "https://hooks.example.org/hook\r\nEvil: 1",
  ]) {
    assert.throws(() => validateWebhookEndpointUrl(bad), `expected block for ${bad}`);
  }
});

test("publication approval enqueues webhook/websub deliveries, verifies HMAC, retries 503, and cancels on owner revocation", async (t) => {
  const f = await fixture(t);
  await f.seedSite("alpha", { owner: "owner", editor: "editor", publisher: "publisher" });

  const webhookPolicyId = randomUUID();
  const websubPolicyId = randomUUID();
  const secret = "test-webhook-secret";

  await f.db.batch([
    f.db
      .prepare(
        "INSERT INTO publish_webhook_policy(site_id,policy_id,owner_sub,endpoint_url,secret_hmac,format,enabled,updated_at) VALUES('alpha',?,'owner','https://harvester.example/webhook',?,'webhook',1,?)",
      )
      .bind(webhookPolicyId, secret, now()),
    f.db
      .prepare(
        "INSERT INTO publish_webhook_policy(site_id,policy_id,owner_sub,endpoint_url,secret_hmac,format,enabled,updated_at) VALUES('alpha',?,'owner','https://hub.example/websub',NULL,'websub',1,?)",
      )
      .bind(websubPolicyId, now()),
  ]);

  const approvalId = randomUUID();
  const proposalId = randomUUID();
  const candidate = "b".repeat(64);
  await f.db.batch([
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','owner','proposal.submit','{}',1,?)",
      )
      .bind(proposalId, now()),
    f.db
      .prepare(
        "INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,created_at,expected_repository_id,state) VALUES(?,'alpha',?,'Direct approval','owner',?,'immutable-repository-id','approved')",
      )
      .bind(proposalId, COMMIT, now()),
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','publisher','proposal.approve','{}',2,?)",
      )
      .bind(approvalId, now()),
    f.db
      .prepare(
        "INSERT INTO publication_approval(id,proposal_id,site_id,commit_id,approved_by,approved_at,candidate_digest,tree_hash,engine_id) VALUES(?,?,'alpha',?,'publisher',?,?,?,?)",
      )
      .bind(approvalId, proposalId, COMMIT, now(), candidate, "c".repeat(40), "e".repeat(64)),
  ]);

  const queued = (
    await f.db
      .prepare(
        "SELECT id,policy_id,state,candidate_digest FROM publish_webhook_delivery WHERE approval_id=? ORDER BY id",
      )
      .bind(approvalId)
      .all<{ id: string; policy_id: string; state: string; candidate_digest: string }>()
  ).results;
  assert.equal(queued.length, 2);
  assert.ok(queued.every((q) => q.state === "pending" && q.candidate_digest === candidate));

  const received: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  const res1 = await drainPublishWebhooks(
    { DB: f.db, PUBLIC_ORIGIN: "https://public.sorane.example" },
    {
      siteId: "alpha",
      fetchImpl: async (input, init) => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const hdrs = Object.fromEntries(new Headers(init?.headers).entries());
        const body = String(init?.body ?? "");
        received.push({ url, headers: hdrs, body });
        // Succeed webhook, return 503 for websub to test retry backoff.
        return new Response(null, { status: url.includes("websub") ? 503 : 204 });
      },
    },
  );
  assert.deepEqual(res1, { sent: 1, retried: 1, failed: 0, cancelled: 0 });

  const wh = received.find((r) => r.url === "https://harvester.example/webhook")!;
  const expectedSig = `sha256=${createHmac("sha256", secret).update(wh.body).digest("hex")}`;
  assert.equal(wh.headers["x-sorane-signature-256"], expectedSig);
  const whJson = JSON.parse(wh.body) as Record<string, unknown>;
  assert.equal(whJson.event, "site.published");
  assert.equal(whJson.dcat_turtle_url, "https://public.sorane.example/alpha/catalog-dcat.ttl");
  assert.equal(whJson.faq_data_url, "https://public.sorane.example/alpha/data/faq.json");
  assert.equal(whJson.okfc_url, "https://public.sorane.example/alpha/okf/site.okfc");
  assert.equal(
    whJson.portal_pointer_url,
    "https://public.sorane.example/alpha/.well-known/sorane-portal.json",
  );

  const ws = received.find((r) => r.url === "https://hub.example/websub")!;
  assert.equal(ws.headers["content-type"], "application/x-www-form-urlencoded");
  assert.equal(
    ws.body,
    "hub.mode=publish&hub.url=https%3A%2F%2Fpublic.sorane.example%2Falpha%2Ffeed.xml",
  );

  // Revoking owner role cancels the remaining pending websub delivery without making an HTTP call.
  await f.db
    .prepare("UPDATE site_member SET role='editor' WHERE site_id='alpha' AND sub='owner'")
    .run();
  const res2 = await drainPublishWebhooks(
    { DB: f.db, PUBLIC_ORIGIN: "https://public.sorane.example" },
    {
      siteId: "alpha",
      fetchImpl: async () => {
        assert.fail("cancelled delivery must not make outbound fetch");
      },
    },
  );
  assert.deepEqual(res2, { sent: 0, retried: 0, failed: 0, cancelled: 1 });
});

test("owner-only webhook management API & settings UI redact secrets and validate endpoints (5C.2)", async (t) => {
  const f = await fixture(t);
  await f.seedSite("alpha", { owner: "owner", editor: "editor" });
  const owner = await f.login("owner");
  const editor = await f.login("editor");

  const policyId = randomUUID();
  const rev0 = await f.db
    .prepare("SELECT revision FROM site WHERE id='alpha'")
    .first<number>("revision");

  // Non-owner cannot register webhook
  const denied = await editor.post("/api/sites/alpha/webhooks", {
    operationId: randomUUID(),
    revision: rev0,
    policyId,
    endpointUrl: "https://hooks.example.org/ingest",
    format: "webhook",
    enabled: true,
  });
  assert.equal(denied.status, 403);

  // SSRF URL rejected with 400
  const ssrf = await owner.post("/api/sites/alpha/webhooks", {
    operationId: randomUUID(),
    revision: rev0,
    policyId,
    endpointUrl: "https://127.0.0.1/internal",
    format: "webhook",
    enabled: true,
  });
  assert.equal(ssrf.status, 400);

  // Owner registers webhook with HMAC secret
  const secretValue = "super-secret-token-value";
  const created = await owner.post("/api/sites/alpha/webhooks", {
    operationId: randomUUID(),
    revision: rev0,
    policyId,
    endpointUrl: "https://hooks.example.org/ingest",
    format: "webhook",
    enabled: true,
    secretHmac: secretValue,
  });
  assert.equal(created.status, 201, await created.clone().text());

  // Secret never leaks in siteDetails, audit log, or settings HTML
  const detailsText = await (await owner.get("/api/sites/alpha")).text();
  assert.equal(detailsText.includes(secretValue), false);
  assert.match(detailsText, /"has_secret":1/);

  const auditText = await (await owner.get("/api/sites/alpha/audit")).text();
  assert.equal(auditText.includes(secretValue), false);
  const auditJson = JSON.parse(auditText) as {
    operations: Array<{ action: string; payload: string }>;
  };
  assert.equal(JSON.parse(auditJson.operations[0]!.payload).has_secret, true);

  const settingsHtml = await (await owner.get("/sites/alpha?view=settings")).text();
  assert.equal(settingsHtml.includes(secretValue), false);
  assert.match(settingsHtml, /公開通知（Webhook \/ WebSub）/);
  assert.match(settingsHtml, /https:\/\/hooks\.example\.org\/ingest/);
  assert.match(settingsHtml, /設定済み/);
  assert.match(settingsHtml, /テスト送信/);

  const pingOkHtml = await (
    await owner.get("/sites/alpha?view=settings&webhook_notice=ping_ok")
  ).text();
  assert.match(pingOkHtml, /テスト通知を送信しました/);
  const pingFailedHtml = await (
    await owner.get("/sites/alpha?view=settings&webhook_notice=ping_failed")
  ).text();
  assert.match(pingFailedHtml, /テスト通知の送信に失敗しました/);
  const badNoticeHtml = await (
    await owner.get("/sites/alpha?view=settings&webhook_notice=%3Cscript%3Ealert(1)%3C%2Fscript%3E")
  ).text();
  assert.equal(badNoticeHtml.includes("<script>alert(1)</script>"), false);
  assert.equal(badNoticeHtml.includes('role="status"'), false);

  // Ping & retry RBAC + validation via API (without external outbound calls through fixture)
  const editorPing = await editor.post("/api/sites/alpha/webhooks/ping", { policyId });
  assert.equal(editorPing.status, 403);
  const badPing = await owner.post("/api/sites/alpha/webhooks/ping", { policyId: "not-uuid" });
  assert.equal(badPing.status, 400);
  const missingPing = await owner.post("/api/sites/alpha/webhooks/ping", {
    policyId: randomUUID(),
  });
  assert.equal(missingPing.status, 404);
  const editorRetry = await editor.post("/api/sites/alpha/webhooks/retry", {
    deliveryId: "missing",
  });
  assert.equal(editorRetry.status, 403);
  const missingRetry = await owner.post("/api/sites/alpha/webhooks/retry", {
    deliveryId: "missing",
  });
  assert.equal(missingRetry.status, 200);
  assert.equal(((await missingRetry.json()) as { retried: boolean }).retried, false);

  // Direct sendTestWebhookPing & retryWebhookDelivery with injected fetch + seeded failed delivery
  const pingDeliveries: Array<{
    url: string;
    headers: Record<string, string>;
    body: string;
    redirect?: string;
  }> = [];
  const pingRes = await sendTestWebhookPing(
    { DB: f.db, PUBLIC_ORIGIN: "https://public.sorane.example" },
    "alpha",
    policyId,
    {
      fetchImpl: async (url, init) => {
        pingDeliveries.push({
          url: String(url),
          headers: (init?.headers ?? {}) as Record<string, string>,
          body: String(init?.body ?? ""),
          redirect: init?.redirect,
        });
        return new Response("ok", { status: 200 });
      },
    },
  );
  assert.equal(pingRes.ok, true);
  assert.equal(pingRes.status, 200);
  assert.equal(pingDeliveries.length, 1);
  assert.equal(pingDeliveries[0]!.redirect, "manual");
  assert.equal(JSON.parse(pingDeliveries[0]!.body).event, "site.webhook.ping");
  const expectedSig = `sha256=${createHmac("sha256", secretValue).update(pingDeliveries[0]!.body).digest("hex")}`;
  assert.equal(pingDeliveries[0]!.headers["X-Sorane-Signature-256"], expectedSig);

  const failedProp = randomUUID();
  const failedApproval = randomUUID();
  await f.db.batch([
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','owner','proposal.submit','{}',2,?)",
      )
      .bind(failedProp, now()),
    f.db
      .prepare(
        "INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,created_at,state) VALUES(?,'alpha',?,'msg','owner',?,'approved')",
      )
      .bind(failedProp, COMMIT, now()),
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','owner','proposal.approve','{}',3,?)",
      )
      .bind(failedApproval, now()),
    f.db
      .prepare(
        "INSERT INTO publication_approval(id,proposal_id,site_id,commit_id,approved_by,approved_at,candidate_digest) VALUES(?,?,'alpha',?,'owner',?,?)",
      )
      .bind(failedApproval, failedProp, COMMIT, now(), "c".repeat(64)),
  ]);
  const deliveryId = `${failedApproval}:${policyId}`;
  await f.db
    .prepare(
      "UPDATE publish_webhook_delivery SET state='failed',attempts=8,error_code='http_410' WHERE id=?",
    )
    .bind(deliveryId)
    .run();

  const failedSettingsHtml = await (await owner.get("/sites/alpha?view=settings")).text();
  assert.match(failedSettingsHtml, /webhooks\/retry/);
  assert.match(failedSettingsHtml, /再送/);

  const redeliveryRes = await retryWebhookDelivery(
    { DB: f.db, PUBLIC_ORIGIN: "https://public.sorane.example" },
    "alpha",
    deliveryId,
    { fetchImpl: async () => new Response("ok", { status: 202 }) },
  );
  assert.equal(redeliveryRes.retried, true);
  assert.equal(redeliveryRes.drain?.sent, 1);
  const redeliveredRow = await f.db
    .prepare("SELECT state,attempts,error_code FROM publish_webhook_delivery WHERE id=?")
    .bind(deliveryId)
    .first<{ state: string; attempts: number; error_code: string | null }>();
  assert.equal(redeliveredRow?.state, "sent");
  assert.equal(redeliveredRow?.attempts, 1);
  assert.equal(redeliveredRow?.error_code, null);

  // Owner removes webhook
  const rev1 = await f.db
    .prepare("SELECT revision FROM site WHERE id='alpha'")
    .first<number>("revision");
  const removed = await owner.post("/api/sites/alpha/webhooks/remove", {
    operationId: randomUUID(),
    revision: rev1,
    policyId,
  });
  assert.equal(removed.status, 201);
  const after = (await (await owner.get("/api/sites/alpha")).json()) as { webhooks: unknown[] };
  assert.equal(after.webhooks.length, 0);
});

test("WEBHOOK_ALLOWED_ORIGINS enforces operator allowlist across registration, ping, and delivery drain", async (t) => {
  const f = await fixture(t, {
    workers: [],
    engine: "e".repeat(64),
    bucket: "unused",
    bindings: { WEBHOOK_ALLOWED_ORIGINS: "https://hooks.example.org, https://hub.example" },
  });
  await f.seedSite("alpha", { owner: "owner", publisher: "publisher" });
  const owner = await f.login("owner");

  const rev0 = await f.db
    .prepare("SELECT revision FROM site WHERE id='alpha'")
    .first<number>("revision");
  const disallowedPolicyId = randomUUID();
  const blockedReg = await owner.post("/api/sites/alpha/webhooks", {
    operationId: randomUUID(),
    revision: rev0,
    policyId: disallowedPolicyId,
    endpointUrl: "https://unlisted.example.org/hook",
    format: "webhook",
    enabled: true,
  });
  assert.equal(blockedReg.status, 400);
  assert.deepEqual(await blockedReg.json(), { error: "webhook_origin_not_allowed" });

  const allowedPolicyId = randomUUID();
  const allowedReg = await owner.post("/api/sites/alpha/webhooks", {
    operationId: randomUUID(),
    revision: rev0,
    policyId: allowedPolicyId,
    endpointUrl: "https://hooks.example.org/ingest",
    format: "webhook",
    enabled: true,
  });
  assert.equal(allowedReg.status, 201, await allowedReg.clone().text());

  // Ping succeeds when origin is allowlisted and fails closed without fetch when allowlist tightens.
  const pingAllowed = await sendTestWebhookPing(
    {
      DB: f.db,
      PUBLIC_ORIGIN: "https://public.sorane.example",
      WEBHOOK_ALLOWED_ORIGINS: "https://hooks.example.org",
    },
    "alpha",
    allowedPolicyId,
    { fetchImpl: async () => new Response("ok", { status: 200 }) },
  );
  assert.deepEqual(pingAllowed, { ok: true, status: 200, error_code: null });

  const pingDenied = await sendTestWebhookPing(
    {
      DB: f.db,
      PUBLIC_ORIGIN: "https://public.sorane.example",
      WEBHOOK_ALLOWED_ORIGINS: "https://hub.example",
    },
    "alpha",
    allowedPolicyId,
    {
      fetchImpl: async () => {
        assert.fail("disallowed webhook origin must not trigger outbound fetch on ping");
      },
    },
  );
  assert.deepEqual(pingDenied, {
    ok: false,
    status: 400,
    error_code: "webhook_origin_not_allowed",
  });

  // Drain enforces WEBHOOK_ALLOWED_ORIGINS even for pre-existing policies in D1.
  const propId = randomUUID();
  const approvalId = randomUUID();
  await f.db.batch([
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','owner','proposal.submit','{}',2,?)",
      )
      .bind(propId, now()),
    f.db
      .prepare(
        "INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,created_at,state) VALUES(?,'alpha',?,'msg','owner',?,'approved')",
      )
      .bind(propId, COMMIT, now()),
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','publisher','proposal.approve','{}',3,?)",
      )
      .bind(approvalId, now()),
    f.db
      .prepare(
        "INSERT INTO publication_approval(id,proposal_id,site_id,commit_id,approved_by,approved_at,candidate_digest) VALUES(?,?,'alpha',?,'publisher',?,?)",
      )
      .bind(approvalId, propId, COMMIT, now(), "d".repeat(64)),
  ]);

  const drainDenied = await drainPublishWebhooks(
    {
      DB: f.db,
      PUBLIC_ORIGIN: "https://public.sorane.example",
      WEBHOOK_ALLOWED_ORIGINS: "https://hub.example",
    },
    {
      siteId: "alpha",
      fetchImpl: async () => {
        assert.fail("disallowed webhook origin must not trigger outbound fetch on drain");
      },
    },
  );
  assert.deepEqual(drainDenied, { sent: 0, retried: 0, failed: 1, cancelled: 0 });
  const delivery = await f.db
    .prepare(
      "SELECT state,error_code FROM publish_webhook_delivery WHERE approval_id=? AND policy_id=?",
    )
    .bind(approvalId, allowedPolicyId)
    .first<{ state: string; error_code: string | null }>();
  assert.deepEqual(delivery, { state: "failed", error_code: "webhook_origin_not_allowed" });
});
