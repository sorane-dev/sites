import {
  BROWSER,
  SESSION,
  HttpError,
  fail,
  random,
  hash,
  escape,
  cookie,
  cookieHeader,
  baseHeaders,
  formCsrf,
  readForm,
  current,
  requireSession,
  login,
  callback,
  backchannel,
  logout,
  cleanup,
  type Session,
} from "../vendor/mikaki/oidc.ts";
import { errors } from "jose";
import {
  ROLES,
  can,
  checkInstance,
  getSite,
  listSites,
  siteDetails,
  mutate,
  type Action,
  type Role,
} from "./store.ts";
import { enqueueBuilds, preview, redactProposal } from "./builds.ts";
import {
  assertSafeOfficeArchive,
  contentDraft,
  decodeOfficeBase64,
  draftDigest,
  MAX_DRAFT_REQUEST,
  MAX_OFFICE_DRAFT_REQUEST,
} from "@sorane/ssg-worker/draft-input";
import { readBoundedUtf8Body } from "@sorane/core/workers";
import { CSS, SCRIPT, shell, roleLabels } from "./ui.ts";
import { article, workspace, articleList, editorPage, editorDraft } from "./editor.ts";
import {
  ibisOfficeOrigin,
  ibisOfficeExpectedVersion,
  ibisOfficeHandoffMode,
  soraneDocsExpectedManifestSha384,
  soraneDocsExpectedWasmSha256,
  sha384Sri,
  createOfficeBlobTicket,
  verifyOfficeBlobTicket,
  fetchOfficeFile,
  officeDraft,
  officeEditorPage,
} from "./office.ts";
import { reviewPage, settingsPage, type WebhookNotice } from "./site-views.ts";
import {
  listInquiries,
  getInquiry,
  updateInquiry,
  cleanupInquiries,
  INQUIRY_STATUSES,
} from "./inquiries.ts";
import {
  drainPublishWebhooks,
  retryWebhookDelivery,
  sendTestWebhookPing,
  validateWebhookEndpointUrl,
} from "./publish-webhooks.ts";

import {
  addSource,
  cmsConflicts,
  cmsRuns,
  cmsSources,
  collectDueSources,
  manualCollection,
  setSourceEnabled,
} from "./cms-collect.ts";
import {
  cmsDocumentHistory,
  cmsDocuments,
  cmsPolicy,
  saveDocuments,
  setNewsSince,
} from "./cms-documents.ts";
import { cmsDraft, cmsItems, saveNews } from "./cms-news.ts";
import {
  cmsPublication,
  cmsPublicationHistory,
  cmsPublications,
  savePublicationReleases,
  syncPublicationToLandingDraft,
} from "./cms-publications.ts";
import { cmsResource, cmsResources } from "./cms-resources.ts";
import { cmsPage } from "./cms-ui.ts";
import {
  buildCompareItemsFromFrontmatter,
  buildCompareItemsFromRelease,
  previewComparePage,
  resolveConstrainedPreviewUrl,
  type ComparePreviewItem,
} from "./preview-compare.ts";

const SITE_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COMMIT = /^[0-9a-f]{40}$/;
const WEBHOOK_NOTICES = new Set<WebhookNotice>([
  "ping_ok",
  "ping_failed",
  "retry_ok",
  "retry_queued",
  "retry_none",
]);
const UTF8_ENCODER = new TextEncoder();

function json(env: SoraneAdminEnv, value: unknown, status = 200): Response {
  const headers = baseHeaders(env);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(value), { status, headers });
}
function page(
  env: SoraneAdminEnv,
  title: string,
  body: string,
  browser?: string,
  status = 200,
  extraCsp = "",
): Response {
  const headers = baseHeaders(env);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set(
    "Content-Security-Policy",
    `default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self' ${env.ISSUER}; frame-ancestors 'none'; base-uri 'none'${extraCsp ? `; ${extraCsp}` : ""}`,
  );
  if (browser) headers.append("Set-Cookie", cookieHeader(BROWSER, browser, 86400));
  const content =
    body.includes('class="app-shell"') || body.includes('class="center-page"')
      ? body
      : `<div class="center-page"><a class="brand" href="/">sorane<span class="brand-dot">.</span></a><main><h1>${escape(title)}</h1>${body}</main></div>`;
  return new Response(
    `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · sorane</title><link rel="stylesheet" href="/admin.css"><script src="/admin.js" defer></script></head><body>${content}</body></html>`,
    { status, headers },
  );
}
function config(env: SoraneAdminEnv): void {
  if (!["full", "inquiries"].includes(String(env.ADMIN_MODE ?? "full")))
    fail(503, "invalid_configuration");
  for (const value of [env.ISSUER, env.RP_ORIGIN]) {
    const url = new URL(value);
    if (
      url.origin !== value ||
      url.username ||
      url.password ||
      (url.protocol !== "https:" &&
        !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    )
      fail(503, "invalid_configuration");
  }
  if (!env.CLIENT_ID || env.CLIENT_ID === "register-this-rp-with-mikaki")
    fail(503, "admin_not_configured");
  const publicOrigin = new URL(env.PUBLIC_ORIGIN);
  if (
    publicOrigin.origin !== env.PUBLIC_ORIGIN ||
    publicOrigin.protocol !== "https:" ||
    publicOrigin.origin === String(env.RP_ORIGIN) ||
    !/^[0-9a-f]{64}$/.test(env.EXPECTED_ENGINE)
  )
    fail(503, "invalid_publication_configuration");
}
async function assertConstantTimeCsrf(
  request: Request,
  env: SoraneAdminEnv,
  supplied: string,
): Promise<void> {
  if (request.headers.get("Origin") !== env.RP_ORIGIN) fail(403, "invalid_origin");
  const browser = cookie(request, BROWSER);
  if (!browser || !supplied) fail(403, "invalid_csrf");
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", UTF8_ENCODER.encode(await hash(browser))),
    crypto.subtle.digest("SHA-256", UTF8_ENCODER.encode(supplied)),
  ]);
  if (!crypto.subtle.timingSafeEqual(left, right)) fail(403, "invalid_csrf");
}
async function csrf(request: Request, env: SoraneAdminEnv): Promise<void> {
  await assertConstantTimeCsrf(request, env, request.headers.get("X-CSRF-Token") ?? "");
}
async function verifyFormCsrfConstantTime(request: Request, env: SoraneAdminEnv): Promise<void> {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/x-www-form-urlencoded")
    return;
  if (request.headers.get("Origin") !== env.RP_ORIGIN) fail(403, "invalid_origin");
  if (!cookie(request, BROWSER)) fail(403, "invalid_csrf");
  const bodyRes = await readBoundedUtf8Body(request.clone(), 131072);
  if (!bodyRes.ok)
    fail(
      bodyRes.reason === "too_large" ? 413 : 400,
      bodyRes.reason === "too_large" ? "request_too_large" : "invalid_body",
    );
  const params = new URLSearchParams(bodyRes.text);
  await assertConstantTimeCsrf(request, env, params.get("csrf") ?? "");
}
function applySecurityHeaders(env: SoraneAdminEnv, response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "same-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  const csp = headers.get("Content-Security-Policy");
  if (csp?.includes("'unsafe-inline'")) {
    headers.set(
      "Content-Security-Policy",
      `default-src 'none'; form-action 'self' ${env.ISSUER}; frame-ancestors 'none'; base-uri 'none'`,
    );
  }
  if (String(env.RP_ORIGIN).startsWith("https://")) {
    headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
async function body(
  request: Request,
  env: SoraneAdminEnv,
  limit = 8192,
): Promise<Record<string, unknown>> {
  if (request.headers.get("Content-Type")?.split(";")[0] === "application/x-www-form-urlencoded") {
    await verifyFormCsrfConstantTime(request, env);
    const form = await readForm(request, env);
    form.delete("csrf");
    const value: Record<string, unknown> = Object.fromEntries(form);
    if (typeof value.revision === "string" && /^[1-9][0-9]*$/.test(value.revision))
      value.revision = Number(value.revision);
    return value;
  }
  await csrf(request, env);
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json")
    fail(415, "unsupported_media_type");
  if (!request.body) fail(400, "missing_body");
  const bodyRes = await readBoundedUtf8Body(request, limit);
  if (!bodyRes.ok) {
    fail(
      bodyRes.reason === "too_large" ? 413 : 400,
      bodyRes.reason === "too_large" ? "request_too_large" : "invalid_json",
    );
  }
  let value: unknown;
  try {
    value = JSON.parse(bodyRes.text);
  } catch {
    fail(400, "invalid_json");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "invalid_json");
  return value as Record<string, unknown>;
}
function input(
  value: Record<string, unknown>,
  action: Action,
  proposalId?: string,
  allowedWebhookOrigins?: string,
) {
  const keys = [
    "operationId",
    "revision",
    ...(action === "member.set"
      ? ["sub", "role"]
      : action === "member.remove"
        ? ["sub"]
        : action === "webhook.set"
          ? ["policyId", "endpointUrl", "format", "enabled", "secretHmac"]
          : action === "webhook.remove"
            ? ["policyId"]
            : action === "proposal.submit"
              ? ["commit", "message"]
              : ["commit", "candidate"]),
  ];
  if (Object.keys(value).some((key) => !keys.includes(key))) fail(400, "unknown_field");
  if (
    typeof value.operationId !== "string" ||
    !UUID.test(value.operationId) ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    value.revision >= Number.MAX_SAFE_INTEGER
  )
    fail(400, "invalid_operation");
  const result: Parameters<typeof mutate>[4] = {
    operationId: value.operationId,
    revision: value.revision,
  };
  if (action.startsWith("member.")) {
    if (
      typeof value.sub !== "string" ||
      !value.sub ||
      value.sub.length > 255 ||
      /[\x00-\x1f\x7f]/.test(value.sub)
    )
      fail(400, "invalid_subject");
    result.sub = value.sub;
    if (action === "member.set") {
      if (!ROLES.includes(value.role as Role)) fail(400, "invalid_role");
      result.role = value.role as Role;
    }
  } else if (action.startsWith("webhook.")) {
    if (typeof value.policyId !== "string" || !UUID.test(value.policyId))
      fail(400, "invalid_policy_id");
    result.policyId = value.policyId;
    if (action === "webhook.set") {
      if (typeof value.endpointUrl !== "string") fail(400, "invalid_webhook_url");
      try {
        result.endpointUrl = validateWebhookEndpointUrl(
          value.endpointUrl.trim(),
          allowedWebhookOrigins,
        );
      } catch (err) {
        fail(400, err instanceof Error ? err.message : "invalid_webhook_url");
      }
      if (value.format !== "webhook" && value.format !== "websub")
        fail(400, "invalid_webhook_format");
      result.format = value.format;
      const enabledRaw = value.enabled;
      const enabled =
        enabledRaw === true || enabledRaw === 1 || enabledRaw === "1" || enabledRaw === "true"
          ? 1
          : enabledRaw === false || enabledRaw === 0 || enabledRaw === "0" || enabledRaw === "false"
            ? 0
            : enabledRaw === undefined
              ? 1
              : fail(400, "invalid_webhook_enabled");
      result.enabled = enabled;
      if (value.secretHmac !== undefined && value.secretHmac !== null) {
        if (
          typeof value.secretHmac !== "string" ||
          value.secretHmac.length > 256 ||
          /[\r\n\x00-\x1f\x7f]/.test(value.secretHmac)
        ) {
          fail(400, "invalid_webhook_secret");
        }
        if (value.secretHmac.length > 0) result.secretHmac = value.secretHmac;
      }
    }
  } else {
    if (typeof value.commit !== "string" || !COMMIT.test(value.commit)) fail(400, "invalid_commit");
    result.commit = value.commit;
    if (action === "proposal.submit") {
      if (typeof value.message !== "string" || !value.message.trim() || value.message.length > 1000)
        fail(400, "invalid_message");
      result.message = value.message.trim();
    } else {
      if (typeof value.candidate !== "string" || !/^[0-9a-f]{64}$/.test(value.candidate))
        fail(400, "invalid_candidate");
      result.proposalId = proposalId;
      result.candidate = value.candidate;
    }
  }
  return result;
}
function fields(csrfToken: string, revision: number) {
  return `${formCsrf(csrfToken)}<input type="hidden" name="operationId" value="${random().slice(0, 36)}"><input type="hidden" name="revision" value="${revision}">`;
}
async function draftInput(value: Record<string, unknown>, form = false) {
  const keys = ["operationId", "revision", "commit", "message", "repositoryId", "changes"];
  if (Object.keys(value).some((key) => !keys.includes(key))) fail(400, "unknown_field");
  const result = input(
    {
      operationId: value.operationId,
      revision: value.revision,
      commit: value.commit,
      message: value.message,
    },
    "proposal.submit",
  );
  try {
    result.draft = contentDraft({
      schema: 1,
      repository: value.repositoryId,
      changes:
        form && typeof value.changes === "string" ? JSON.parse(value.changes) : value.changes,
    });
    for (const change of result.draft.changes) {
      if (change.base64 !== undefined) {
        await assertSafeOfficeArchive(decodeOfficeBase64(change.base64));
      }
    }
  } catch {
    fail(400, "invalid_content_draft");
  }
  return result;
}
async function home(request: Request, env: SoraneAdminEnv): Promise<Response> {
  const browser = cookie(request, BROWSER) || random();
  const token = await hash(browser),
    session = await current(request, env);
  const inboxMode = String(env.ADMIN_MODE) === "inquiries";
  const brand =
    '<a class="brand" href="/"><span class="brand-mark">s</span>sorane<span class="brand-dot">.</span></a>';
  if (!session)
    return page(
      env,
      "サイト管理にサインイン",
      `<div class="center-page">${brand}<main><section><p class="eyebrow">WELCOME</p><h1>${inboxMode ? "問い合わせを、ここで確認。" : "書くことから、はじめよう。"}</h1><p>${inboxMode ? "受付内容を確認し、対応状況を管理できます。" : "原稿を整えて、プレビューを確認。<br>あなたのサイトを、ここから育てられます。"}</p><form method="post" action="/login">${formCsrf(token)}<button>Mikakiでサインイン</button></form><p><small>Passkeyで安全にサインインします。</small></p></section></main></div>`,
      browser,
    );
  const sites = await listSites(env, session.sub),
    inquiriesOnly = String(env.ADMIN_MODE) === "inquiries";
  return page(
    env,
    "サイト一覧",
    `<div class="center-page">${brand}<main><p class="eyebrow">YOUR SITES</p><h1>サイトを選ぶ</h1><p>${inquiriesOnly ? "受信箱を開いて、問い合わせを確認できます。" : "編集するサイトを開いて、続きを書きましょう。"}</p><div class="site-grid">${sites.map((site) => `<a class="site-card" href="/sites/${site.id}"><h2>${escape(site.title)}</h2><span>${inquiriesOnly ? "問い合わせを確認する" : "記事を管理する"} →</span><small>${roleLabels[site.role]}</small></a>`).join("")}</div>${sites.length ? "" : `<section><h2>サイトへのアクセスが必要です</h2><p>サイトの管理者に、次の識別子を伝えてください。</p><code>${escape(session.sub)}</code></section>`}<details class="technical"><summary>アカウント</summary><p>Mikakiの識別子：<code>${escape(session.sub)}</code></p><form method="post" action="/logout">${formCsrf(token)}<button class="secondary">ログアウト</button></form></details></main></div>`,
    browser,
  );
}
async function sitePage(
  request: Request,
  env: SoraneAdminEnv,
  session: Session,
  siteId: string,
): Promise<Response> {
  const site = await getSite(env, siteId, session.sub);
  if (String(env.ADMIN_MODE) === "inquiries") {
    const headers = baseHeaders(env);
    headers.set("Location", `/sites/${site.id}/inquiries`);
    return new Response(null, { status: 303, headers });
  }
  const {
    members,
    proposals,
    publication,
    webhooks = [],
    webhook_deliveries = [],
  } = await siteDetails(env, site);
  const browser = cookie(request, BROWSER) || random(),
    token = await hash(browser);
  const hidden = () => fields(token, site.revision),
    url = new URL(request.url);
  const editor = url.pathname.endsWith("/editor"),
    office = url.pathname.endsWith("/office"),
    compare = url.pathname.endsWith("/preview-compare");
  const requested = url.searchParams.get("view") ?? "articles";
  const view = compare
    ? url.searchParams.get("publication")
      ? "cms"
      : "review"
    : editor || office
      ? "articles"
      : requested;
  if (!["articles", "review", "settings", "cms"].includes(view)) fail(404, "not_found");
  if (view === "settings" && site.role !== "owner") fail(403, "permission_denied");
  let content: string,
    extraCsp = "";
  if (compare) {
    extraCsp = `frame-src ${env.PUBLIC_ORIGIN}`;
    const pubId = url.searchParams.get("publication");
    const proposalParam = url.searchParams.get("proposal");
    const pathParam = url.searchParams.get("path");
    let baseUrl = `${env.PUBLIC_ORIGIN}/${site.id}/`;
    let isCandidatePreview = false;
    const targetProposal = proposalParam
      ? proposals.find((p) => p.id === proposalParam)
      : undefined;
    if (proposalParam && !targetProposal) fail(404, "proposal_not_found");
    if (targetProposal && targetProposal.build_status === "ready") {
      const fresh = await requireSession(request, env, true);
      const ticket = await preview(env, fresh, site, targetProposal.id);
      baseUrl = ticket.url;
      isCandidatePreview = true;
    }
    if (pubId) {
      const rel = await cmsPublication(env, site.id, pubId);
      if (!rel) fail(404, "publication_not_found");
      const items = buildCompareItemsFromRelease(env.PUBLIC_ORIGIN, baseUrl, rel);
      content = previewComparePage({
        site,
        title: rel.title,
        code: rel.code || undefined,
        version: rel.version,
        status: rel.status,
        tlp: rel.tlp,
        bundleDigest: rel.bundle_digest,
        isCandidatePreview,
        backHref: `/sites/${site.id}?view=cms&tab=publications&publication=${encodeURIComponent(rel.id)}`,
        backLabel: "出版物バンドルへ戻る",
        items,
      });
    } else if (targetProposal && pathParam) {
      const source = await workspace(env, site.id, targetProposal.id);
      const file = source.articles.find((f) => f.path === pathParam);
      if (!file) fail(404, "article_not_found");
      const parsed = article(file.text);
      const pub = parsed.publication ?? {};
      const items = buildCompareItemsFromFrontmatter(env.PUBLIC_ORIGIN, baseUrl, file.path, pub);
      content = previewComparePage({
        site,
        title: parsed.title,
        code: typeof pub.code === "string" ? pub.code : undefined,
        version: typeof pub.version === "string" ? pub.version : undefined,
        status: typeof pub.status === "string" ? pub.status : undefined,
        tlp: typeof pub.tlp === "string" ? pub.tlp : undefined,
        isCandidatePreview,
        backHref: `/sites/${site.id}/editor?${new URLSearchParams({ proposal: targetProposal.id, path: file.path })}`,
        backLabel: "原稿エディタへ戻る",
        items,
      });
    } else {
      const releases = await cmsPublications(env, site.id);
      const items: ComparePreviewItem[] = [];
      const seen = new Set<string>();
      for (const rel of releases) {
        for (const item of buildCompareItemsFromRelease(env.PUBLIC_ORIGIN, baseUrl, rel)) {
          if (seen.has(item.url)) continue;
          seen.add(item.url);
          items.push({ ...item, label: `${rel.code || rel.id}: ${item.label}` });
        }
      }
      if (targetProposal?.governance_summary) {
        try {
          const parsed = JSON.parse(targetProposal.governance_summary) as {
            publications?: Array<{ mountPath: string; hasSlides?: boolean }>;
          };
          for (const p of parsed.publications ?? []) {
            const tocUrl = resolveConstrainedPreviewUrl(
              env.PUBLIC_ORIGIN,
              baseUrl,
              `${p.mountPath}/toc.html`,
            );
            if (tocUrl && !seen.has(tocUrl)) {
              seen.add(tocUrl);
              items.push({
                label: `/${p.mountPath}/ 目次 (WebPub)`,
                kind: "WebPub",
                format: "HTML",
                url: tocUrl,
                pane: "web",
              });
            }
            if (p.hasSlides) {
              const slidesUrl = resolveConstrainedPreviewUrl(
                env.PUBLIC_ORIGIN,
                baseUrl,
                `${p.mountPath}/slides/`,
              );
              if (slidesUrl && !seen.has(slidesUrl)) {
                seen.add(slidesUrl);
                items.push({
                  label: `/${p.mountPath}/ スライド`,
                  kind: "Slides",
                  format: "HTML",
                  url: slidesUrl,
                  pane: "companion",
                });
              }
            }
          }
        } catch {
          /* ignore malformed summary */
        }
      }
      const indexUrl = resolveConstrainedPreviewUrl(env.PUBLIC_ORIGIN, baseUrl, "index.html");
      if (items.length === 0 && indexUrl) {
        items.push({
          label: "サイトトップ (Web)",
          kind: "HTML",
          format: "Web",
          url: indexUrl,
          pane: "web",
        });
      }
      content = previewComparePage({
        site,
        title: targetProposal
          ? `並置プレビュー：${targetProposal.message}`
          : `${site.title} の並置プレビュー`,
        isCandidatePreview,
        backHref: `/sites/${site.id}?view=review`,
        backLabel: "確認・公開へ戻る",
        items,
      });
    }
  } else if (view === "review")
    content = reviewPage(env, site, proposals, publication, token, hidden);
  else if (view === "cms") content = await cmsPage(env, site, token, url.searchParams);
  else if (view === "settings") {
    const rawNotice = url.searchParams.get("webhook_notice");
    const webhookNotice =
      rawNotice && WEBHOOK_NOTICES.has(rawNotice as WebhookNotice)
        ? (rawNotice as WebhookNotice)
        : undefined;
    content = settingsPage(
      site,
      members,
      token,
      hidden,
      webhooks,
      webhook_deliveries,
      webhookNotice,
    );
  } else {
    const selected = url.searchParams.get("proposal") ?? proposals[0]?.id;
    if (selected && !proposals.some((proposal) => proposal.id === selected))
      fail(404, "proposal_not_found");
    let source = null;
    if (selected) {
      try {
        source = await workspace(env, site.id, selected);
      } catch (error) {
        if (editor || office) throw error;
        content = `<div class="heading-row"><div><h1>記事</h1><p>原稿を読み込んで編集できます。</p></div></div><section class="error-panel"><h2>原稿を読み込めませんでした</h2><p>しばらくしてから、もう一度お試しください。</p><a class="button secondary" href="/sites/${site.id}">もう一度読み込む</a></section>`;
        return page(
          env,
          site.title,
          shell(
            site,
            view,
            content,
            token,
            env.PUBLIC_ORIGIN,
            proposals.filter((p) => p.state === "submitted").length,
          ),
          browser,
        );
      }
    }
    const editable = can(site.role, "proposal.submit");
    const ibisOrigin = ibisOfficeOrigin(env);
    if (office) {
      if (!ibisOrigin) fail(404, "not_found");
      if (!editable) fail(403, "permission_denied");
      if (!source) fail(404, "proposal_not_found");
      const targetPath = url.searchParams.get("path");
      if (!targetPath) fail(404, "article_not_found");
      const targetExists = targetPath.endsWith(".md")
        ? source.articles.some((entry) => entry.path === targetPath)
        : Boolean(source.officeFiles?.some((entry) => entry.path === targetPath));
      if (!targetExists) fail(404, "article_not_found");
      const fresh = await requireSession(request, env, true);
      const blobToken = await createOfficeBlobTicket(env, fresh, {
        siteId: site.id,
        proposalId: source.proposalId,
        path: targetPath,
      });
      const blobUrl = `${env.RP_ORIGIN}/api/sites/${site.id}/office/blob?${new URLSearchParams({ token: blobToken })}`;
      extraCsp = `frame-src ${ibisOrigin}`;
      content = officeEditorPage(
        site,
        source,
        targetPath,
        ibisOrigin,
        blobUrl,
        token,
        crypto.randomUUID(),
        {
          handoffMode: ibisOfficeHandoffMode(env),
          expectedVersion: ibisOfficeExpectedVersion(env),
          expectedManifestSha384: soraneDocsExpectedManifestSha384(env),
          expectedWasmSha256: soraneDocsExpectedWasmSha256(env),
        },
      );
    } else {
      if (editor && !source) fail(404, "proposal_not_found");
      content = editor
        ? editorPage(
            site,
            source!,
            url.searchParams.get("path"),
            token,
            crypto.randomUUID(),
            editable,
          )
        : articleList(site, source, editable, !!ibisOrigin);
    }
  }
  return page(
    env,
    site.title,
    shell(
      site,
      view,
      content,
      token,
      env.PUBLIC_ORIGIN,
      proposals.filter((p) => p.state === "submitted").length,
    ),
    browser,
    200,
    extraCsp,
  );
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const handle = async (): Promise<Response> => {
      try {
        config(env);
        const url = new URL(request.url);
        if (url.origin !== env.RP_ORIGIN) fail(400, "invalid_host");
        await checkInstance(env);
        if (request.method === "GET" && url.pathname === "/health") return json(env, { ok: true });
        if (request.method === "GET" && url.pathname === "/admin.css") {
          const headers = baseHeaders(env);
          headers.set("Content-Type", "text/css; charset=utf-8");
          return new Response(CSS, { headers });
        }
        if (request.method === "GET" && url.pathname === "/admin.js") {
          const headers = baseHeaders(env);
          headers.set("Content-Type", "text/javascript; charset=utf-8");
          return new Response(SCRIPT, { headers });
        }
        if (request.method === "GET" && url.pathname === "/") return await home(request, env);
        if (request.method === "POST" && url.pathname === "/login") {
          await verifyFormCsrfConstantTime(request, env);
          return await login(request, env);
        }
        if (request.method === "GET" && url.pathname === "/callback")
          return await callback(request, env, url, "/");
        if (request.method === "POST" && url.pathname === "/backchannel")
          return await backchannel(request, env);
        if (request.method === "POST" && url.pathname === "/logout") {
          await verifyFormCsrfConstantTime(request, env);
          return await logout(request, env);
        }
        if (request.method === "GET" && url.pathname === "/api/session") {
          const session = await requireSession(request, env);
          return json(env, {
            sub: session.sub,
            issuer: env.ISSUER,
            csrf: await hash(cookie(request, BROWSER)),
            lease_until: session.lease_until,
          });
        }
        if (request.method === "POST" && url.pathname === "/session/check") {
          await body(request, env);
          const session = await requireSession(request, env, true);
          return json(env, { active: true, lease_until: session.lease_until });
        }
        const officeBlobMatch = /^\/api\/sites\/([^/]+)\/office\/blob$/.exec(url.pathname);
        if (
          officeBlobMatch &&
          SITE_ID.test(officeBlobMatch[1]) &&
          (request.method === "GET" || request.method === "OPTIONS")
        ) {
          if (String(env.ADMIN_MODE) === "inquiries") fail(404, "not_found");
          const ibisOrigin = ibisOfficeOrigin(env);
          if (!ibisOrigin) fail(404, "not_found");
          if (request.method === "OPTIONS") {
            const headers = baseHeaders(env);
            headers.set("Access-Control-Allow-Origin", ibisOrigin);
            headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
            headers.set("Access-Control-Expose-Headers", "X-Sorane-Blob-SHA384");
            headers.set("Vary", "Origin");
            return new Response(null, { status: 204, headers });
          }
          const tokenParam = url.searchParams.get("token") ?? "";
          const claims = await verifyOfficeBlobTicket(env, tokenParam, officeBlobMatch[1]);
          const headers = baseHeaders(env);
          headers.set("Access-Control-Allow-Origin", ibisOrigin);
          headers.set("Access-Control-Expose-Headers", "X-Sorane-Blob-SHA384");
          headers.set("Vary", "Origin");
          const fileName = claims.path
            .slice(claims.path.lastIndexOf("/") + 1)
            .replace(/["\\\r\n]/g, "_");
          headers.set("Content-Disposition", `inline; filename="${fileName}"`);
          if (claims.path.endsWith(".md")) {
            const ws = await workspace(env, claims.siteId, claims.proposalId);
            const md = ws.articles.find((entry) => entry.path === claims.path);
            if (!md) fail(404, "article_not_found");
            const mdBytes = UTF8_ENCODER.encode(md.text);
            headers.set("Content-Type", "text/markdown; charset=utf-8");
            headers.set("X-Sorane-Blob-SHA384", await sha384Sri(mdBytes));
            return new Response(mdBytes, { status: 200, headers });
          }
          const upstream = await fetchOfficeFile(
            env,
            claims.siteId,
            claims.proposalId,
            claims.path,
          );
          const blobBytes = new Uint8Array(await upstream.arrayBuffer());
          headers.set(
            "Content-Type",
            upstream.headers.get("Content-Type") ?? "application/octet-stream",
          );
          headers.set("X-Sorane-Blob-SHA384", await sha384Sri(blobBytes));
          return new Response(blobBytes, { status: 200, headers });
        }
        const session = await requireSession(request, env);
        if (request.method === "GET" && url.pathname === "/api/sites")
          return json(env, { sites: await listSites(env, session.sub) });
        const match = /^\/(api\/)?sites\/([^/]+)(.*)$/.exec(url.pathname);
        if (!match || !SITE_ID.test(match[2])) fail(404, "not_found");
        const [, api, siteId, tail] = match;
        if (
          String(env.ADMIN_MODE) === "inquiries" &&
          (api || tail) &&
          !/^\/inquiries(?:\/[0-9a-f-]+)?$/.test(tail)
        )
          fail(404, "not_found");
        if (
          !api &&
          (!tail || tail === "/editor" || tail === "/office" || tail === "/preview-compare") &&
          request.method === "GET"
        )
          return await sitePage(request, env, session, siteId);
        const site = await getSite(env, siteId, session.sub);
        if (api && !tail && request.method === "GET")
          return json(env, await siteDetails(env, site));
        if (api && tail === "/audit" && request.method === "GET") {
          if (site.role !== "owner") fail(403, "permission_denied");
          const audit = await env.DB.withSession("first-primary")
            .prepare(
              "SELECT * FROM admin_operation WHERE site_id=? ORDER BY created_at DESC,id LIMIT 100",
            )
            .bind(siteId)
            .all();
          return json(env, { operations: audit.results });
        }
        if (api && tail.startsWith("/cms/")) {
          const cmsTail = tail.slice(4);
          if (request.method === "GET") {
            if (cmsTail === "/policy")
              return json(env, { news_since: await cmsPolicy(env, site.id) });
            if (cmsTail === "/sources")
              return json(env, { sources: await cmsSources(env, site.id) });
            if (cmsTail === "/documents")
              return json(env, { documents: await cmsDocuments(env, site.id) });
            const documentHistory = /^\/documents\/([a-z0-9][a-z0-9_-]{0,99})\/history$/.exec(
              cmsTail,
            );
            if (documentHistory)
              return json(env, {
                revisions: await cmsDocumentHistory(env, site.id, documentHistory[1]),
              });
            if (cmsTail === "/publications")
              return json(env, { publications: await cmsPublications(env, site.id) });
            const pubHistory = /^\/publications\/([a-z0-9][a-z0-9_-]{0,79})\/history$/.exec(
              cmsTail,
            );
            if (pubHistory)
              return json(env, {
                revisions: await cmsPublicationHistory(env, site.id, pubHistory[1]),
              });
            if (cmsTail === "/resources")
              return json(env, {
                resources: await cmsResources(
                  env,
                  site.id,
                  url.searchParams.get("before") ?? undefined,
                ),
              });
            const resourceRoute = /^\/resources\/([a-f0-9]{64})$/.exec(cmsTail);
            if (resourceRoute) {
              const resource = await cmsResource(env, site.id, resourceRoute[1]);
              if (!resource) fail(404, "resource_not_found");
              return json(env, { resource });
            }
            if (cmsTail === "/news")
              return json(env, {
                items: await cmsItems(
                  env,
                  site.id,
                  undefined,
                  url.searchParams.get("before") ?? undefined,
                ),
              });
            const history = /^\/sources\/([0-9a-f-]+)\/runs$/.exec(cmsTail);
            if (history && UUID.test(history[1]))
              return json(env, { runs: await cmsRuns(env, site.id, history[1]) });
            const conflicts = /^\/sources\/([0-9a-f-]+)\/runs\/([0-9a-f-]+)\/conflicts$/.exec(
              cmsTail,
            );
            if (conflicts && UUID.test(conflicts[1]) && UUID.test(conflicts[2]))
              return json(env, {
                conflicts: await cmsConflicts(env, site.id, conflicts[1], conflicts[2]),
              });
            const detail = /^\/news\/([a-f0-9]{64})$/.exec(cmsTail);
            if (detail) {
              const [item] = await cmsItems(env, site.id, detail[1]);
              if (!item) fail(404, "news_not_found");
              return json(env, { item });
            }
          }
          if (request.method === "POST") {
            const form =
              request.headers.get("Content-Type")?.split(";")[0] ===
              "application/x-www-form-urlencoded";
            const value = await body(request, env, 65536);
            const fresh = await requireSession(request, env, true);
            const route = `/sites/${site.id}?view=cms`;
            const reply = (data: object, destination = route, status = 200) => {
              if (!form) return json(env, data, status);
              const headers = baseHeaders(env);
              headers.set("Location", destination);
              return new Response(null, { status: 303, headers });
            };
            if (cmsTail === "/policy") {
              await setNewsSince(env, site, fresh, value.since);
              return reply({}, route + "&tab=sources");
            }
            if (cmsTail === "/sources") {
              const id = await addSource(env, site, fresh, value);
              return reply({ id }, route + "&tab=sources", 201);
            }
            if (cmsTail === "/documents") {
              let documents = form ? [value] : value.documents;
              if (form && typeof value.catalog === "string") {
                try {
                  documents = JSON.parse(value.catalog)?.documents;
                } catch {
                  fail(400, "invalid_cms_document");
                }
              }
              await saveDocuments(env, site, fresh, documents);
              return reply({}, route + "&tab=documents");
            }
            if (cmsTail === "/publications") {
              let incoming: unknown = form ? value : (value.publications ?? value);
              if (form && typeof value.bundle === "string") {
                try {
                  const parsed = JSON.parse(value.bundle) as { publications?: unknown };
                  incoming = parsed.publications ?? parsed;
                } catch {
                  fail(400, "invalid_cms_publication");
                }
              }
              const saved = await savePublicationReleases(env, site, fresh, incoming);
              return reply({ publications: saved }, route + "&tab=publications", 201);
            }
            const pubSync = /^\/publications\/([a-z0-9][a-z0-9_-]{0,79})\/sync$/.exec(cmsTail);
            if (pubSync) {
              const operation = input(
                {
                  operationId: value.operationId,
                  revision: value.revision,
                  commit: "0".repeat(40),
                  message: "出版物同期",
                },
                "proposal.submit",
              );
              const synced = await syncPublicationToLandingDraft(env, site, fresh, pubSync[1]);
              const result = await mutate(env, fresh, site, "proposal.submit", {
                ...operation,
                ...synced,
              });
              ctx.waitUntil(
                enqueueBuilds(env).catch(() =>
                  console.error(JSON.stringify({ event: "build_outbox_send_failed" })),
                ),
              );
              return reply(
                { proposal_id: operation.operationId, replay: result.replay },
                `/sites/${site.id}?view=review`,
                result.replay ? 200 : 201,
              );
            }
            const sourceRoute = /^\/sources\/([0-9a-f-]+)\/(run|enabled)$/.exec(cmsTail);
            if (sourceRoute && UUID.test(sourceRoute[1])) {
              const [, id, action] = sourceRoute;
              if (action === "run") {
                const run = await manualCollection(env, site, fresh, id);
                return reply({ run }, route + "&tab=sources", 201);
              }
              if (![true, false, "true", "false"].includes(value.enabled as boolean | string))
                fail(400, "invalid_source_state");
              await setSourceEnabled(
                env,
                site,
                fresh,
                id,
                value.enabled === true || value.enabled === "true",
              );
              return reply({}, route + "&tab=sources");
            }
            const submitCms = async (selection?: { id: string; revision: number }) => {
              const operation = input(
                {
                  operationId: value.operationId,
                  revision: value.revision,
                  commit: "0".repeat(40),
                  message: "ニュース",
                },
                "proposal.submit",
              );
              const saved = await cmsDraft(env, site, selection);
              const result = await mutate(env, fresh, site, "proposal.submit", {
                ...operation,
                ...saved,
              });
              ctx.waitUntil(
                enqueueBuilds(env).catch(() =>
                  console.error(JSON.stringify({ event: "build_outbox_send_failed" })),
                ),
              );
              return reply(
                { proposal_id: operation.operationId, replay: result.replay },
                `/sites/${site.id}?view=review`,
                result.replay ? 200 : 201,
              );
            };
            if (cmsTail === "/build") return await submitCms();
            const newsRoute = /^\/news\/([a-f0-9]{64})(\/build)?$/.exec(cmsTail);
            if (newsRoute) {
              const [, id, build] = newsRoute;
              if (!build) {
                const revision = await saveNews(env, site, fresh, id, value);
                return reply({ revision }, route + "&item=" + id, 201);
              }
              const newsRevision = Number(value.newsRevision);
              if (!Number.isSafeInteger(newsRevision) || newsRevision < 1)
                fail(400, "invalid_news_revision");
              return await submitCms({ id, revision: newsRevision });
            }
          }
          fail(404, "not_found");
        }
        if (
          api &&
          request.method === "POST" &&
          (tail === "/editor" || tail === "/editor/rebuild" || tail === "/office")
        ) {
          const isOffice = tail === "/office";
          if (isOffice && !ibisOfficeOrigin(env)) fail(404, "not_found");
          const value = await body(
              request,
              env,
              isOffice ? MAX_OFFICE_DRAFT_REQUEST : MAX_DRAFT_REQUEST,
            ),
            rebuild = tail.endsWith("/rebuild");
          const allowed = [
            "operationId",
            "revision",
            "proposalId",
            ...(rebuild
              ? []
              : isOffice
                ? ["path", "base64", "outputSha384"]
                : ["path", "title", "body", "timestamp", "publication"]),
          ];
          if (Object.keys(value).some((key) => !allowed.includes(key))) fail(400, "unknown_field");
          const operation = input(
            {
              operationId: value.operationId,
              revision: value.revision,
              commit: "0".repeat(40),
              message: "原稿を更新",
            },
            "proposal.submit",
          );
          if (typeof value.proposalId !== "string" || !UUID.test(value.proposalId))
            fail(400, "invalid_operation");
          if (!can(site.role, "proposal.submit")) fail(403, "permission_denied");
          const fresh = await requireSession(request, env, true);
          const source = await workspace(env, site.id, value.proposalId);
          const saved = rebuild
            ? {
                draft: source.changes.length
                  ? contentDraft({
                      schema: 1,
                      repository: source.repositoryId,
                      changes: source.changes,
                    })
                  : undefined,
                message:
                  (await env.DB.withSession("first-primary")
                    .prepare("SELECT message FROM proposal WHERE id=? AND site_id=?")
                    .bind(value.proposalId, site.id)
                    .first<string>("message")) ?? "プレビューを作り直す",
              }
            : isOffice
              ? await officeDraft(source, value, { actor: `human:${fresh.sub}` })
              : await editorDraft(source, value, { actor: `human:${fresh.sub}` });
          const result = await mutate(env, fresh, site, "proposal.submit", {
            ...operation,
            commit: source.commit,
            ...saved,
          });
          ctx.waitUntil(
            enqueueBuilds(env).catch(() =>
              console.error(JSON.stringify({ event: "build_outbox_send_failed" })),
            ),
          );
          return json(
            env,
            {
              proposal_id: operation.operationId,
              site_revision: result.operation.site_revision + 1,
              replay: result.replay,
            },
            result.replay ? 200 : 201,
          );
        }
        const inquiryRoute = /^\/inquiries(?:\/([0-9a-f-]+))?$/.exec(tail);
        if (inquiryRoute) {
          const fresh = await requireSession(request, env, true);
          const id = inquiryRoute[1];
          if (request.method === "GET") {
            const browser = cookie(request, BROWSER) || random(),
              token = await hash(browser);
            const currentSite = await getSite(env, siteId, fresh.sub);
            const inquiryPage = (title: string, body: string) =>
              page(
                env,
                title,
                shell(
                  currentSite,
                  "inquiries",
                  `<div class="heading-row"><h1>${escape(title)}</h1></div>${body}`,
                  token,
                  env.PUBLIC_ORIGIN,
                  0,
                  String(env.ADMIN_MODE) === "inquiries",
                ),
                browser,
              );
            if (id) {
              const inquiry = await getInquiry(env, fresh, siteId, id);
              if (api) return json(env, { inquiry });
              const recipient = encodeURIComponent(inquiry.email).replaceAll("%40", "@");
              const replySubject = encodeURIComponent(
                `お問い合わせへの返信（受付番号 ${inquiry.id}）`,
              );
              return inquiryPage(
                "問い合わせの詳細",
                `
<p><a href="/sites/${siteId}/inquiries">受信箱へ戻る</a></p>
<section>
  <h2>${escape(inquiry.subject)}</h2>
  <p>受付番号：<code>${inquiry.id}</code></p>
  <p>受付日時：${new Date(inquiry.created_at * 1000).toISOString()}</p>
  <p>お名前：${escape(inquiry.name || "未入力")}</p>
  <p>返信先：${escape(inquiry.email)}</p>
  <pre>${escape(inquiry.body)}</pre>
  <p>保存期限：${new Date(inquiry.expires_at * 1000).toISOString()}</p>
  <p><a href="mailto:${recipient}?subject=${replySubject}">メールアプリで返信を作成</a>。送信後に対応状況を更新できます。</p>
  <form method="post" action="/api/sites/${siteId}/inquiries/${id}">
    ${formCsrf(token)}
    <input type="hidden" name="version" value="${inquiry.version}">
    <label>対応状況<select name="status" aria-label="対応状況">${Object.entries(INQUIRY_STATUSES)
      .map(
        ([value, label]) =>
          `<option value="${value}"${value === inquiry.status ? " selected" : ""}>${label}</option>`,
      )
      .join("")}</select></label>
    <button>対応状況を保存</button>
  </form>
</section>
<details>
  <summary>公開FAQに反映する</summary>
  <p>既存のFAQがあれば回答や検索用の言い回しを補います。質問を追加する場合は、誰にでも当てはまる形に書き直し、対象の製品・バージョンと根拠を確認してから公開用の原稿に反映します。</p>
  <p>氏名、メールアドレス、受付番号、固有の事情は公開原稿から除きます。</p>
  <label>公開用Markdownのひな形<textarea rows="5" readonly>## 質問文 {#question-id}

対象と回答。必要に応じて公開資料へのリンクを添える。</textarea></label>
</details>`,
              );
            }
            const inbox = await listInquiries(env, fresh, siteId, url);
            if (api) return json(env, inbox);
            const filter = url.searchParams.get("status");
            return inquiryPage(
              "問い合わせ受信箱",
              `<p><a href="/sites/${siteId}">サイト管理へ戻る</a></p><p>問い合わせは受付から30日後に削除します。</p><form method="get"><label>対応状況<select name="status" aria-label="対応状況"><option value="">すべて</option>${Object.entries(
                INQUIRY_STATUSES,
              )
                .map(
                  ([value, label]) =>
                    `<option value="${value}"${filter === value ? " selected" : ""}>${label}</option>`,
                )
                .join(
                  "",
                )}</select></label><button>絞り込む</button></form>${inbox.inquiries.length ? `<table><thead><tr><th>件名</th><th>返信先</th><th>対応状況</th></tr></thead><tbody>${inbox.inquiries.map((inquiry) => `<tr><td><a href="/sites/${siteId}/inquiries/${inquiry.id}">${escape(inquiry.subject)}</a></td><td>${escape(inquiry.email)}</td><td>${INQUIRY_STATUSES[inquiry.status]}</td></tr>`).join("")}</tbody></table>` : "<p>問い合わせはありません。</p>"}${inbox.next ? `<p><a href="?before=${encodeURIComponent(inbox.next)}${filter ? `&amp;status=${encodeURIComponent(filter)}` : ""}">次の25件</a></p>` : ""}`,
            );
          }
          if (api && id && request.method === "POST") {
            const value = await body(request, env);
            if (typeof value.version === "string" && /^\d+$/.test(value.version))
              value.version = Number(value.version);
            const result = await updateInquiry(env, fresh, siteId, id, value);
            if (
              request.headers.get("Content-Type")?.split(";")[0] ===
              "application/x-www-form-urlencoded"
            ) {
              const headers = baseHeaders(env);
              headers.set("Location", `/sites/${siteId}/inquiries/${id}`);
              return new Response(null, { status: 303, headers });
            }
            return json(env, result);
          }
          fail(404, "not_found");
        }
        const draftRoute = /^\/proposals\/([0-9a-f-]+)\/draft$/.exec(tail);
        if (draftRoute && UUID.test(draftRoute[1]) && request.method === "GET") {
          const row = await env.DB.withSession("first-primary")
            .prepare(`SELECT d.payload,d.digest,p.commit_id,p.expected_repository_id,p.draft_digest FROM proposal_draft d
          JOIN proposal p ON p.id=d.proposal_id WHERE p.id=? AND p.site_id=?`)
            .bind(draftRoute[1], site.id)
            .first<{
              payload: string;
              digest: string;
              commit_id: string;
              expected_repository_id: string;
              draft_digest: string;
            }>();
          if (!row) fail(404, "draft_not_found");
          const draft = contentDraft(JSON.parse(row.payload));
          if (
            (await draftDigest(draft)) !== row.digest ||
            row.digest !== row.draft_digest ||
            draft.repository !== row.expected_repository_id
          )
            fail(503, "draft_integrity_error");
          if (api) return json(env, { commit: row.commit_id, digest: row.digest, ...draft });
          return page(
            env,
            "原稿変更案",
            `<p>基準コミット：<code>${escape(row.commit_id)}</code></p><p>この変更案は基準コミットに重ねてビルドされます。プレビューを確認してから公開してください。</p>${draft.changes.map((change) => `<section><h2>${escape(change.path)}</h2><p>${change.before === null ? "新規作成" : (change.text === null && change.base64 === undefined) ? "削除" : "置換"}</p>${change.base64 !== undefined ? `<p>Office バイナリ文書（Base64 ${change.base64.length} 文字）</p>` : change.text === null ? "" : `<pre>${escape(change.text)}</pre>`}</section>`).join("")}<p><a href="/sites/${site.id}">管理画面に戻る</a></p>`,
          );
        }
        if (!api || request.method !== "POST") fail(404, "not_found");
        const redaction = /^\/proposals\/([0-9a-f-]+)\/redact$/.exec(tail);
        if (redaction && UUID.test(redaction[1])) {
          const value = await body(request, env);
          if (Object.keys(value).length !== 1 || value.confirmation !== redaction[1])
            fail(400, "invalid_confirmation");
          await redactProposal(env, await requireSession(request, env, true), site, redaction[1]);
          return json(env, { proposal_id: redaction[1], redacted: true });
        }
        const previewRoute = /^\/proposals\/([0-9a-f-]+)\/preview$/.exec(tail);
        if (previewRoute && UUID.test(previewRoute[1])) {
          if (Object.keys(await body(request, env)).length) fail(400, "unknown_field");
          const ticket = await preview(
            env,
            await requireSession(request, env, true),
            site,
            previewRoute[1],
          );
          if (
            request.headers.get("Content-Type")?.split(";")[0] ===
            "application/x-www-form-urlencoded"
          ) {
            // Cross-origin form redirects are blocked by the management page's
            // form-action policy. A normal link keeps that policy restricted.
            return page(
              env,
              "プレビューを開く",
              `<p><a href="${escape(ticket.url)}" rel="noreferrer">プレビューを表示</a></p><p>このリンクは60秒以内に失効します。失効した場合は管理画面から開き直してください。</p><p><a href="/sites/${siteId}">管理画面に戻る</a></p>`,
            );
          }
          return json(env, ticket, 201);
        }
        if (tail === "/webhooks/ping" || tail === "/webhooks/retry") {
          if (site.role !== "owner") fail(403, "permission_denied");
          const value = await body(request, env);
          const fresh = await requireSession(request, env, true);
          const freshSite = await getSite(env, siteId, fresh.sub);
          if (freshSite.role !== "owner") fail(403, "permission_denied");
          const isForm =
            request.headers.get("Content-Type")?.split(";")[0] ===
            "application/x-www-form-urlencoded";
          if (tail === "/webhooks/ping") {
            if (
              Object.keys(value).some((k) => k !== "policyId") ||
              typeof value.policyId !== "string" ||
              !UUID.test(value.policyId)
            ) {
              fail(400, "invalid_input");
            }
            const res = await sendTestWebhookPing(env, siteId, value.policyId);
            if (isForm) {
              const headers = baseHeaders(env);
              const notice: WebhookNotice = res.ok ? "ping_ok" : "ping_failed";
              headers.set("Location", `/sites/${siteId}?view=settings&webhook_notice=${notice}`);
              return new Response(null, { status: 303, headers });
            }
            return json(env, res, res.error_code === "webhook_not_found" ? 404 : 200);
          } else {
            if (
              Object.keys(value).some((k) => k !== "deliveryId") ||
              typeof value.deliveryId !== "string" ||
              value.deliveryId.length === 0 ||
              value.deliveryId.length > 128
            ) {
              fail(400, "invalid_input");
            }
            const res = await retryWebhookDelivery(env, siteId, value.deliveryId);
            if (isForm) {
              const headers = baseHeaders(env);
              const notice: WebhookNotice = res.retried
                ? (res.drain?.sent ?? 0) > 0
                  ? "retry_ok"
                  : "retry_queued"
                : "retry_none";
              headers.set("Location", `/sites/${siteId}?view=settings&webhook_notice=${notice}`);
              return new Response(null, { status: 303, headers });
            }
            return json(env, res, 200);
          }
        }
        const approve = /^\/proposals\/([0-9a-f-]+)\/approve$/.exec(tail);
        const action: Action =
          tail === "/members"
            ? "member.set"
            : tail === "/members/remove"
              ? "member.remove"
              : tail === "/webhooks"
                ? "webhook.set"
                : tail === "/webhooks/remove"
                  ? "webhook.remove"
                  : tail === "/proposals" || tail === "/drafts"
                    ? "proposal.submit"
                    : approve && UUID.test(approve[1])
                      ? "proposal.approve"
                      : fail(404, "not_found");
        const value =
          tail === "/drafts"
            ? await draftInput(
                await body(request, env, MAX_DRAFT_REQUEST),
                request.headers.get("Content-Type")?.split(";")[0] ===
                  "application/x-www-form-urlencoded",
              )
            : input(await body(request, env), action, approve?.[1], env.WEBHOOK_ALLOWED_ORIGINS);
        // A fresh managed Mikaki status check is required for every new or retried
        // privileged operation. Cookie/JWT validation alone never grants site rights.
        const fresh = await requireSession(request, env, true);
        const result = await mutate(env, fresh, site, action, value);
        if (action === "proposal.submit")
          ctx.waitUntil(
            enqueueBuilds(env).catch(() => {
              console.error(JSON.stringify({ event: "build_outbox_send_failed" }));
            }),
          );
        if (action === "proposal.approve" && !result.replay) {
          ctx.waitUntil(
            drainPublishWebhooks(env, { siteId }).catch(() => {
              console.error(JSON.stringify({ event: "publish_webhook_drain_failed" }));
            }),
          );
        }
        const activeApproval =
          action === "proposal.approve"
            ? await env.DB.withSession("first-primary")
                .prepare("SELECT approval_id FROM site_publication WHERE site_id=?")
                .bind(siteId)
                .first<string>("approval_id")
            : null;
        if (
          request.headers.get("Content-Type")?.split(";")[0] === "application/x-www-form-urlencoded"
        ) {
          const headers = baseHeaders(env);
          headers.set(
            "Location",
            `/sites/${siteId}?view=${action.startsWith("member.") || action.startsWith("webhook.") ? "settings" : "review"}`,
          );
          return new Response(null, { status: 303, headers });
        }
        return json(
          env,
          {
            operation_id: result.operation.id,
            replay: result.replay,
            site_revision: result.operation.site_revision + 1,
            ...(action === "proposal.submit"
              ? {
                  proposal_id: value.operationId,
                  state: "submitted",
                  ...(value.draft ? { draft_digest: await draftDigest(value.draft) } : {}),
                }
              : action === "proposal.approve"
                ? {
                    proposal_id: value.proposalId,
                    state: "approved",
                    deployed: activeApproval === result.operation.id,
                    publication_url: `${env.PUBLIC_ORIGIN}/${siteId}/`,
                  }
                : {}),
          },
          result.replay ? 200 : 201,
        );
      } catch (error) {
        const status =
          error instanceof HttpError ? error.status : error instanceof errors.JOSEError ? 401 : 503;
        const reason =
          error instanceof HttpError
            ? error.message
            : status === 401
              ? "invalid_identity_token"
              : "service_unavailable";
        if (status >= 500)
          console.error(
            JSON.stringify({
              event: "admin_request_failed",
              request_id: crypto.randomUUID(),
              status,
            }),
          );
        if (request.method === "GET" && request.headers.get("Accept")?.includes("text/html"))
          return page(
            env,
            status === 401
              ? "サインインしてください"
              : status === 404
                ? "ページが見つかりません"
                : "ページを開けませんでした",
            `<section><p>${status === 401 ? "サインインしてから、もう一度開いてください。" : status === 404 ? "ページが移動したか、アクセスできない可能性があります。" : "時間をおいて、もう一度お試しください。"}</p><a class="button" href="/">サイト一覧へ戻る</a></section>`,
            undefined,
            status,
          );
        if (
          status === 401 &&
          request.headers.get("Accept")?.includes("text/html") &&
          request.headers.get("Content-Type")?.split(";")[0] === "application/x-www-form-urlencoded"
        )
          return page(
            env,
            "再度サインインしてください",
            `<p>サインインを確認できませんでした。もう一度サインインしてから操作をやり直してください。</p><p><a href="/">管理画面に戻ってサインイン</a></p>`,
            undefined,
            401,
          );
        return json(env, { error: reason }, status);
      }
    };
    return applySecurityHeaders(env, await handle());
  },
  async scheduled(_event, env): Promise<void> {
    config(env);
    await checkInstance(env);
    await cleanup(env);
    await cleanupInquiries(env);
    const ts = Math.floor(Date.now() / 1000);
    await env.DB.prepare("DELETE FROM preview_ticket WHERE expires_at<=?").bind(ts).run();
    await env.DB.prepare("DELETE FROM office_blob_ticket WHERE expires_at<=?").bind(ts).run();
    if (String(env.ADMIN_MODE) !== "inquiries") {
      await enqueueBuilds(env);
      await collectDueSources(env);
      await drainPublishWebhooks(env);
    }
  },
} satisfies ExportedHandler<SoraneAdminEnv>;
