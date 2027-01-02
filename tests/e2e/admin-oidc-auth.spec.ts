// SPDX-License-Identifier: MIT OR Apache-2.0
// Real Chromium browser E2E test for packages/admin-worker OIDC Authorization Code + PKCE S256 +
// ES256 private_key_jwt + HttpOnly/SameSite=Lax session cookies + CSRF/cross-site isolation +
// ES256 Back-Channel Logout eviction (SEC-CODE-08 / CODE-TEST-03 / CODE-TEST-05 / CODE-TEST-06).
// Zero production auth bypasses: exercises the real bundled Worker on Miniflare + D1 against a
// loopback synthetic ES256 OIDC Identity Provider.

import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { build } from "esbuild";
import { exportJWK, generateKeyPair, jwtVerify, SignJWT } from "jose";
import {
  convertV4MiniflareOptions,
  Miniflare,
  Response as MFResponse,
  type Request as MFRequest,
} from "miniflare";
import { expect, test } from "@playwright/test";

const ADMIN_ROOT = new URL("../../packages/admin-worker/", import.meta.url);
const CLIENT_ID = "sorane-admin-e2e";
const MIGRATIONS = [
  "0001_admin.sql",
  "0002_build_and_publish.sql",
  "0003_artifacts_push.sql",
  "0004_content_drafts.sql",
  "0005_contact.sql",
  "0006_pages_contact.sql",
  "0007_contact_notifications.sql",
  "0008_office_blob_ticket.sql",
  "0009_source_news.sql",
  "0010_resource_registry.sql",
  "0011_proposal_redaction.sql",
  "0012_publish_webhooks.sql",
  "0013_governance_summary.sql",
  "0014_webhook_audit_actions.sql",
  "0015_cms_publications.sql",
];

const sha256Base64Url = (value: string): string =>
  createHash("sha256").update(value).digest("base64url");
const nowSec = (): number => Math.floor(Date.now() / 1000);

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function listenLoopback(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

test("admin-worker real-browser OIDC PKCE + private_key_jwt login, CSRF/tenant isolation, and backchannel logout", async ({
  page,
}) => {
  const opKeys = await generateKeyPair("ES256", { extractable: true });
  const rpKeys = await generateKeyPair("ES256", { extractable: true });
  const opJwk = { ...(await exportJWK(opKeys.publicKey)), kid: "op-e2e", alg: "ES256", use: "sig" };
  const rpJwk = { ...(await exportJWK(rpKeys.privateKey)), kid: "rp-e2e" };

  const codes = new Map<string, { nonce: string; challenge: string; sid: string; sub: string }>();
  const sessions = new Map<string, { sub: string; authTime: number; active: boolean }>();
  const usedAssertions = new Set<string>();
  const activeSub = "owner-browser";
  let lastSid = "";
  let rpOrigin = "";
  let issuerOrigin = "";

  // Loopback synthetic OIDC Identity Provider (/authorize for the browser; /jwks, /token, /session/check for the Worker)
  const opServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", issuerOrigin);
    if (req.method === "GET" && url.pathname === "/authorize") {
      expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
      expect(url.searchParams.get("code_challenge_method")).toBe("S256");
      expect(url.searchParams.get("redirect_uri")).toBe(`${rpOrigin}/callback`);
      const code = randomUUID();
      const sid = randomUUID();
      lastSid = sid;
      sessions.set(sid, { sub: activeSub, authTime: nowSec(), active: true });
      codes.set(code, {
        nonce: url.searchParams.get("nonce") ?? "",
        challenge: url.searchParams.get("code_challenge") ?? "",
        sid,
        sub: activeSub,
      });
      const callback = new URL(`${rpOrigin}/callback`);
      callback.searchParams.set("code", code);
      callback.searchParams.set("state", url.searchParams.get("state") ?? "");
      callback.searchParams.set("iss", issuerOrigin);
      res.writeHead(302, { Location: callback.toString() });
      res.end();
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });
  const opPort = await listenLoopback(opServer);
  issuerOrigin = `http://localhost:${opPort}`;

  // Outbound Worker -> synthetic OIDC IdP handler (enforces real ES256 private_key_jwt + PKCE S256)
  async function outboundOp(request: MFRequest): Promise<MFResponse> {
    const url = new URL(request.url);
    expect(url.origin).toBe(issuerOrigin);
    if (url.pathname === "/jwks") {
      return MFResponse.json({ keys: [opJwk] });
    }
    expect(request.method).toBe("POST");
    const data: Record<string, string> =
      url.pathname === "/session/check"
        ? ((await request.json()) as Record<string, string>)
        : Object.fromEntries(new URLSearchParams(await request.text()));
    expect(data.client_id).toBe(CLIENT_ID);
    expect(data.client_assertion_type).toBe(
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    );
    const { payload, protectedHeader } = await jwtVerify(data.client_assertion, rpKeys.publicKey, {
      issuer: CLIENT_ID,
      audience: request.url,
      algorithms: ["ES256"],
      typ: "JWT",
    });
    expect(protectedHeader.kid).toBe("rp-e2e");
    expect(payload.jti).toBeTruthy();
    expect(usedAssertions.has(payload.jti!)).toBe(false);
    usedAssertions.add(payload.jti!);

    if (url.pathname === "/token") {
      const entry = codes.get(data.code);
      expect(entry).toBeDefined();
      codes.delete(data.code);
      expect(data.grant_type).toBe("authorization_code");
      expect(data.redirect_uri).toBe(`${rpOrigin}/callback`);
      expect(sha256Base64Url(data.code_verifier)).toBe(entry!.challenge);
      const user = sessions.get(entry!.sid)!;
      const idToken = await new SignJWT({
        nonce: entry!.nonce,
        sid: entry!.sid,
        sub: user.sub,
        auth_time: user.authTime,
      })
        .setProtectedHeader({ alg: "ES256", typ: "JWT", kid: "op-e2e" })
        .setIssuer(issuerOrigin)
        .setAudience(CLIENT_ID)
        .setIssuedAt(nowSec())
        .setExpirationTime(nowSec() + 300)
        .sign(opKeys.privateKey);
      return MFResponse.json({ id_token: idToken, access_token: "userinfo-only" });
    }

    expect(url.pathname).toBe("/session/check");
    const user = sessions.get(data.sid);
    return MFResponse.json(
      user?.active
        ? {
            active: true,
            sub: user.sub,
            auth_time: user.authTime,
            expires_at: nowSec() + 3600,
            lease_ttl: 60,
            app_idle_timeout: 600,
          }
        : { active: false },
    );
  }

  let mf: Miniflare | undefined;
  let rpServer: Server | undefined;

  try {
    // Bind RP HTTP bridge on localhost so Chromium treats it as a secure context for Secure/HttpOnly cookies.
    rpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      try {
        const body =
          req.method === "GET" || req.method === "HEAD" ? undefined : await readBody(req);
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (v === undefined) continue;
          if (Array.isArray(v)) {
            for (const item of v) headers.append(k, item);
          } else {
            headers.set(k, v);
          }
        }
        const workerRes = await mf!.dispatchFetch(`${rpOrigin}${req.url ?? "/"}`, {
          method: req.method,
          headers,
          body: body && body.length > 0 ? new Uint8Array(body) : undefined,
          redirect: "manual",
        });
        const outHeaders: Record<string, string | string[]> = {};
        const setCookies = workerRes.headers.getSetCookie();
        workerRes.headers.forEach((val, key) => {
          if (key.toLowerCase() === "set-cookie") return;
          outHeaders[key] = val;
        });
        if (setCookies.length > 0) {
          outHeaders["set-cookie"] = setCookies;
        }
        res.writeHead(workerRes.status, outHeaders);
        res.end(Buffer.from(await workerRes.arrayBuffer()));
      } catch (err) {
        console.error("[admin-oidc-auth e2e proxy]", err);
        res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
        res.end("Internal test proxy error");
      }
    });
    const rpPort = await listenLoopback(rpServer);
    rpOrigin = `http://localhost:${rpPort}`;

    const bundled = await build({
      entryPoints: [new URL("src/worker.ts", ADMIN_ROOT).pathname],
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      target: "es2023",
      conditions: ["workerd", "browser"],
    });

    mf = new Miniflare(
      convertV4MiniflareOptions({
        name: "admin",
        modules: true,
        script: bundled.outputFiles[0].text,
        compatibilityDate: "2026-10-08",
        compatibilityFlags: ["nodejs_compat"],
        bindings: {
          ISSUER: issuerOrigin,
          RP_ORIGIN: rpOrigin,
          CLIENT_ID,
          RP_PRIVATE_JWK: JSON.stringify(rpJwk),
          PUBLIC_ORIGIN: "https://public.sorane.example",
          EXPECTED_ENGINE: "e".repeat(64),
          ADMIN_MODE: "full",
        },
        queueProducers: { BUILD_QUEUE: "test-builds" },
        d1Databases: { DB: randomUUID() },
        outboundService: outboundOp,
      }),
    );

    const db = await mf.getD1Database("DB", "admin");
    for (const name of MIGRATIONS) {
      const migration = readFileSync(new URL(`migrations/${name}`, ADMIN_ROOT), "utf8")
        .replace(/^--.*$/gm, "")
        .trim();
      const statements = migration
        .split(/;\s*(?=PRAGMA|CREATE|ALTER|DROP|INSERT|UPDATE|$)/)
        .filter((s) => s.trim());
      await db.batch(statements.map((stmt) => db.prepare(stmt)));
    }
    await db
      .prepare("INSERT INTO admin_instance VALUES(1,?,?,?)")
      .bind(issuerOrigin, CLIENT_ID, rpOrigin)
      .run();
    await db.batch([
      db
        .prepare(
          "INSERT INTO site(id,title,artifact_namespace,artifact_repository,created_at) VALUES(?,?,?,?,?)",
        )
        .bind("alpha", "Site alpha", "test-ns", "alpha", nowSec()),
      db.prepare("INSERT INTO site_member VALUES(?,?,?)").bind("alpha", activeSub, "owner"),
      db
        .prepare(
          "INSERT INTO site(id,title,artifact_namespace,artifact_repository,created_at) VALUES(?,?,?,?,?)",
        )
        .bind("other", "Site other", "test-ns", "other", nowSec()),
      db.prepare("INSERT INTO site_member VALUES(?,?,?)").bind("other", "someone-else", "owner"),
    ]);

    // 1. Unauthenticated browser visits / -> must see sign-in page, and /api/sites fails closed with 401.
    await page.goto(`${rpOrigin}/`);
    await expect(page.getByRole("button", { name: "Mikakiでサインイン" })).toBeVisible();
    const unauthStatus = await page.evaluate(async () => (await fetch("/api/sites")).status);
    expect(unauthStatus).toBe(401);

    // 2. Real browser click triggers POST /login -> 303 to synthetic IdP /authorize (PKCE S256)
    //    -> redirect /callback -> ES256 private_key_jwt /token exchange -> authenticated site list.
    await page.getByRole("button", { name: "Mikakiでサインイン" }).click();
    await expect(page.getByRole("heading", { name: "サイトを選ぶ" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Site alpha/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Site other/ })).toHaveCount(0);

    // 3. Navigate into authorized site & verify settings access + strict CSRF and cross-tenant isolation.
    await page.getByRole("link", { name: /Site alpha/ }).click();
    await expect(page).toHaveURL(`${rpOrigin}/sites/alpha`);
    const securityChecks = await page.evaluate(async () => {
      const crossTenant = (await fetch("/api/sites/other")).status;
      const badCsrf = (
        await fetch("/api/sites/alpha/members", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": "invalid-token" },
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            revision: 1,
            sub: "attacker",
            role: "owner",
          }),
        })
      ).status;
      return { crossTenant, badCsrf };
    });
    expect(securityChecks).toEqual({ crossTenant: 404, badCsrf: 403 });

    // 4. Signed ES256 Back-Channel Logout (logout+jwt) immediately evicts the browser session.
    expect(lastSid).toBeTruthy();
    sessions.get(lastSid)!.active = false;
    const logoutToken = await new SignJWT({
      sid: lastSid,
      events: { "http://schemas.openid.net/event/backchannel-logout": {} },
    })
      .setProtectedHeader({ alg: "ES256", typ: "logout+jwt", kid: "op-e2e" })
      .setIssuer(issuerOrigin)
      .setAudience(CLIENT_ID)
      .setJti(randomUUID())
      .setIssuedAt(nowSec())
      .setExpirationTime(nowSec() + 60)
      .sign(opKeys.privateKey);
    const bcRes = await mf.dispatchFetch(`${rpOrigin}/backchannel`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ logout_token: logoutToken }).toString(),
    });
    expect(bcRes.status).toBe(200);

    // Reloading after backchannel logout must fail closed back to unauthenticated sign-in.
    await page.goto(`${rpOrigin}/`);
    await expect(page.getByRole("button", { name: "Mikakiでサインイン" })).toBeVisible();
    const afterLogoutApi = await page.evaluate(async () => (await fetch("/api/sites")).status);
    expect(afterLogoutApi).toBe(401);
  } finally {
    await mf?.dispose();
    if (rpServer) await new Promise<void>((resolve) => rpServer!.close(() => resolve()));
    await new Promise<void>((resolve) => opServer.close(() => resolve()));
  }
});
