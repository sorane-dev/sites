import { extract } from "@sorane/okf/frontmatter";
import {
  patchFrontmatterActorEvent,
  patchFrontmatterBlock,
  patchFrontmatterScalar,
} from "@sorane/okf/frontmatter";
import { parseYaml, dumpYaml } from "@sorane/okf/frontmatter";
import { isSafeUrl } from "@sorane/core/workers";
import { fail, escape, formCsrf } from "../vendor/mikaki/oidc.ts";
import { contentDraft, type ContentChange } from "@sorane/ssg-worker/draft-input";
import type { ContentWorkspace } from "@sorane/ssg-worker/content-workspace";
import { icon } from "./ui.ts";
import type { Site } from "./store.ts";

const PUB_CTRL_RE = /[\x00-\x1f\x7f]/;
const PUB_STATUS_LIST = ["draft", "review", "stable", "living", "deprecated"] as const;
const PUB_TLP_LIST = ["CLEAR", "GREEN", "AMBER", "AMBER+STRICT", "RED"] as const;

function sanitizePubScalar(val: unknown, max: number, allowNewlines = false): string | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val !== "string" || val.length > max) fail(400, "invalid_editor_content");
  const ctrlRe = allowNewlines ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/ : PUB_CTRL_RE;
  if (ctrlRe.test(val)) fail(400, "invalid_editor_content");
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizePubUrl(val: unknown): string | undefined {
  const href = sanitizePubScalar(val, 512);
  if (!href) return undefined;
  if (href.includes("..") || !isSafeUrl(href)) fail(400, "invalid_editor_content");
  return href;
}

function sanitizePubObjectArray(
  val: unknown,
  requiredFields: readonly string[],
  optionalFields: readonly string[],
  urlFields: readonly string[],
  maxItems = 40,
): Array<Record<string, unknown>> | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  let arr: unknown = val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    try {
      arr = JSON.parse(trimmed);
    } catch {
      fail(400, "invalid_editor_content");
    }
  }
  if (!Array.isArray(arr) || arr.length > maxItems) fail(400, "invalid_editor_content");
  if (arr.length === 0) return undefined;
  const out: Array<Record<string, unknown>> = [];
  for (const item of arr) {
    if (!item || typeof item !== "object" || Array.isArray(item))
      fail(400, "invalid_editor_content");
    const rec = item as Record<string, unknown>;
    const clean: Record<string, unknown> = {};
    for (const k of requiredFields) {
      const v = urlFields.includes(k) ? sanitizePubUrl(rec[k]) : sanitizePubScalar(rec[k], 300);
      if (!v) fail(400, "invalid_editor_content");
      clean[k] = v;
    }
    for (const k of optionalFields) {
      if (rec[k] === undefined || rec[k] === null || rec[k] === "") continue;
      if (k === "secondary_links" && Array.isArray(rec[k])) {
        const sub = sanitizePubObjectArray(rec[k], ["label", "href"], [], ["href"], 8);
        if (sub) clean[k] = sub;
        continue;
      }
      const v = urlFields.includes(k) ? sanitizePubUrl(rec[k]) : sanitizePubScalar(rec[k], 600);
      if (v) clean[k] = v;
    }
    out.push(clean);
  }
  return out;
}

export function sanitizePublicationInput(raw: unknown): Record<string, unknown> | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return undefined;
  let obj: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      fail(400, "invalid_editor_content");
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) fail(400, "invalid_editor_content");
  const rec = obj as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  const code = sanitizePubScalar(rec.code, 64);
  if (code) out.code = code;
  const version = sanitizePubScalar(rec.version, 80);
  if (version) out.version = version;
  const status = sanitizePubScalar(rec.status, 32);
  if (status) {
    if (!PUB_STATUS_LIST.includes(status as (typeof PUB_STATUS_LIST)[number]))
      fail(400, "invalid_editor_content");
    out.status = status;
  }
  const tlpRaw = sanitizePubScalar(rec.tlp, 32);
  if (tlpRaw) {
    const tlp = tlpRaw.toUpperCase().replace(/^TLP:/, "");
    if (!PUB_TLP_LIST.includes(tlp as (typeof PUB_TLP_LIST)[number]))
      fail(400, "invalid_editor_content");
    out.tlp = tlp;
  }
  const scope = sanitizePubScalar(rec.scope, 160);
  if (scope) out.scope = scope;
  const subtitle = sanitizePubScalar(rec.subtitle, 240);
  if (subtitle) out.subtitle = subtitle;
  const subtitleLang = sanitizePubScalar(rec.subtitle_lang, 24);
  if (subtitleLang) out.subtitle_lang = subtitleLang;
  const summary = sanitizePubScalar(rec.summary, 1600, true);
  if (summary) out.summary = summary;
  const notice = sanitizePubScalar(rec.notice, 800, true);
  if (notice) out.notice = notice;

  if (rec.primary_cta && typeof rec.primary_cta === "object" && !Array.isArray(rec.primary_cta)) {
    const cta = rec.primary_cta as Record<string, unknown>;
    const label = sanitizePubScalar(cta.label, 120);
    const href = sanitizePubUrl(cta.href);
    const format = sanitizePubScalar(cta.format, 64);
    if (label || href) {
      if (!label || !href) fail(400, "invalid_editor_content");
      out.primary_cta = { label, href, ...(format ? { format } : {}) };
    }
  }

  const secondaryCtas = sanitizePubObjectArray(
    rec.secondary_ctas,
    ["label", "href"],
    ["format"],
    ["href"],
    12,
  );
  if (secondaryCtas) out.secondary_ctas = secondaryCtas;
  const editions = sanitizePubObjectArray(
    rec.editions,
    ["title", "href"],
    ["group", "format", "badge", "description"],
    ["href"],
    32,
  );
  if (editions) out.editions = editions;
  const chapters = sanitizePubObjectArray(
    rec.chapters,
    ["title", "href"],
    ["number", "part", "summary", "secondary_links"],
    ["href"],
    80,
  );
  if (chapters) out.chapters = chapters;
  const artifacts = sanitizePubObjectArray(
    rec.artifacts,
    ["label", "href"],
    ["format", "description"],
    ["href"],
    32,
  );
  if (artifacts) out.artifacts = artifacts;

  return Object.keys(out).length > 0 ? out : undefined;
}

function stableJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export async function workspace(
  env: SoraneAdminEnv,
  siteId: string,
  proposalId: string,
): Promise<ContentWorkspace> {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(proposalId))
    fail(404, "proposal_not_found");
  if (!env.CONTENT_SOURCE) fail(503, "source_unavailable");
  const response = await env.CONTENT_SOURCE.fetch(
    `https://content.internal/?${new URLSearchParams({ site: siteId, proposal: proposalId })}`,
  );
  if (response.status === 404) fail(404, "proposal_not_found");
  if (!response.ok) fail(503, "source_unavailable");
  // The private producer independently enforces the source's 4 MiB bound.
  return (await response.json()) as ContentWorkspace;
}
export function article(text: string) {
  const parts = extract(text);
  let metadata: unknown;
  try {
    metadata = parts.frontmatter === null ? {} : parseYaml(parts.frontmatter);
  } catch {
    fail(422, "invalid_editor_content");
  }
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    fail(422, "invalid_editor_content");
  const values = metadata as Record<string, unknown>;
  const pub =
    values.publication &&
    typeof values.publication === "object" &&
    !Array.isArray(values.publication)
      ? (values.publication as Record<string, unknown>)
      : undefined;
  return {
    metadata: values,
    publication: pub,
    body: parts.body.replace(/^\r?\n/, ""),
    title: typeof values.title === "string" ? values.title : "無題の原稿",
    type: values.type === "index" ? "トップページ" : pub ? "出版物" : "記事",
  };
}
/** Detach only the redundant leading title. Keep its exact separators for saving. */
export function articleBody(body: string, title: string) {
  const heading = body.match(/^((?:[ \t]*\r?\n)*)#([ \t]+)([^\r\n]+)(\r?\n|$)([ \t]*\r?\n)?/);
  if (!heading || heading[3].trim() !== title.trim()) return { body, heading: null };
  return {
    body: body.slice(heading[0].length),
    heading: {
      prefix: heading[1] + "#" + heading[2],
      suffix: heading[3].match(/[ \t]*$/)![0] + heading[4] + (heading[5] ?? ""),
    },
  };
}
export async function editorDraft(
  source: ContentWorkspace,
  value: Record<string, unknown>,
  opts?: { actor?: string },
) {
  if (
    typeof value.path !== "string" ||
    typeof value.title !== "string" ||
    !value.title.trim() ||
    value.title.length > 300 ||
    typeof value.body !== "string" ||
    /[\x00-\x1f\x7f]/.test(value.title) ||
    typeof value.operationId !== "string"
  )
    fail(400, "invalid_editor_content");
  if (
    value.timestamp !== undefined &&
    (typeof value.timestamp !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.timestamp) ||
      !Number.isFinite(Date.parse(value.timestamp)))
  )
    fail(400, "invalid_editor_content");
  const existing = source.articles.find((file) => file.path === value.path);
  if (value.path && !existing) fail(404, "article_not_found");
  const path = existing?.path ?? `${source.contentDir}/article-${value.operationId.slice(0, 8)}.md`;
  const title = value.title.trim();
  const editTimestamp =
    typeof value.timestamp === "string"
      ? value.timestamp
      : new Date(source.createdAt * 1000).toISOString();
  const generatedEvent = opts?.actor ? { by: opts.actor, at: editTimestamp } : undefined;
  const hasPubField = Object.prototype.hasOwnProperty.call(value, "publication");
  const nextPublication = hasPubField ? sanitizePublicationInput(value.publication) : undefined;
  const existingArticle = existing ? article(existing.text) : null;
  const pubChanged = hasPubField
    ? stableJson(existingArticle?.publication) !== stableJson(nextPublication)
    : false;

  const metadata = existingArticle
    ? existingArticle.metadata
    : {
        type: "article",
        timestamp: editTimestamp,
        profile: "sorane-okf/0.3",
        ...(generatedEvent ? { generated: generatedEvent } : {}),
      };
  // OKF v0.3 §4: preserve untouched frontmatter keys, comments, and formatting on edits.
  let frontmatterBlock: string;
  if (existing && existingArticle) {
    const rawFm = extract(existing.text).frontmatter;
    let nextFm: string | null = rawFm;
    if (nextFm !== null && existingArticle.title !== title) {
      nextFm = patchFrontmatterScalar(nextFm, "title", title);
    }
    if (nextFm !== null && pubChanged) {
      nextFm = patchFrontmatterBlock(nextFm, "publication", nextPublication);
    }
    if (nextFm !== null && generatedEvent) {
      nextFm = patchFrontmatterActorEvent(nextFm, "generated", generatedEvent);
    }
    const fallback: Record<string, unknown> = {
      ...metadata,
      title,
      ...(generatedEvent ? { generated: generatedEvent } : {}),
    };
    if (pubChanged) {
      if (nextPublication) fallback.publication = nextPublication;
      else delete fallback.publication;
    }
    frontmatterBlock = (nextFm ?? dumpYaml(fallback)).trimEnd();
  } else {
    const newMeta: Record<string, unknown> = { ...metadata, title };
    if (nextPublication) newMeta.publication = nextPublication;
    frontmatterBlock = dumpYaml(newMeta).trimEnd();
  }
  const text = `---\n${frontmatterBlock}\n---\n\n${value.body}`;
  const digest = [
    ...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
  ]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const changes = new Map<string, ContentChange>(
    source.changes.map((change) => [change.path, change]),
  );
  if (
    existing &&
    existingArticle &&
    existingArticle.title === title &&
    existingArticle.body === value.body &&
    !pubChanged
  )
    fail(400, "no_content_changes");
  if (digest === existing?.before) changes.delete(path);
  else changes.set(path, { path, before: existing?.before ?? null, text });
  if (!changes.size) fail(400, "no_content_changes");
  try {
    return {
      draft: contentDraft({
        schema: 1,
        repository: source.repositoryId,
        changes: [...changes.values()],
      }),
      message: `${title}を${existing ? "更新" : "作成"}`,
    };
  } catch {
    fail(400, "invalid_editor_content");
  }
}
export function articleList(
  site: Site,
  source: ContentWorkspace | null,
  editable: boolean,
  hasIbisOffice = false,
) {
  const route = `/sites/${site.id}`;
  const query = source ? new URLSearchParams({ proposal: source.proposalId }) : null;
  const officeFiles = source?.officeFiles ?? [];
  const officeSection = officeFiles.length
    ? `<div class="surface" style="margin-top:24px"><div class="surface-head"><h2>Office 文書 <small>${officeFiles.length}</small></h2></div><table><thead><tr><th>ファイル</th><th>サイズ</th><th>状態</th><th>操作</th></tr></thead><tbody>${officeFiles
        .map((file) => {
          const changed = source?.changes.some((change) => change.path === file.path);
          const href = `${route}/office?${new URLSearchParams({ proposal: source!.proposalId, path: file.path })}`;
          return `<tr><td><code>${escape(file.path)}</code></td><td>${(file.size / 1024).toFixed(1)} KB</td><td><span class="pill ${changed ? "pending" : "neutral"}">${changed ? "変更あり" : "保存済み"}</span></td><td>${editable && hasIbisOffice ? `<a class="button secondary" href="${href}">ibisOffice で編集</a>` : '<span class="muted">閲覧専用</span>'}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : "";
  return `<div class="heading-row"><div><p class="eyebrow">CONTENT</p><h1>記事</h1><p>言葉を整えて、サイトを育てましょう。</p></div>${editable && source ? `<a class="button" href="${route}/editor?${query}">${icon("plus")}新しい記事</a>` : ""}</div>${source?.changes.length ? `<div class="info-strip">${icon("articles")}<span>保存した原稿の変更を表示しています。</span><a href="${route}?view=review">確認・公開へ →</a></div>` : ""}<div class="surface"><div class="surface-head"><h2>すべての原稿 <small>${source?.articles.length ?? 0}</small></h2><label class="search-box"><span class="sr-only">記事を検索</span>${icon("search")}<input type="search" placeholder="記事を検索…" data-search></label></div>${
    source?.articles.length
      ? `<table><thead><tr><th>タイトル</th><th class="type-label">種類</th><th>原稿の状態</th>${editable && hasIbisOffice ? "<th>操作</th>" : ""}</tr></thead><tbody>${source.articles
          .map((file) => {
            const item = article(file.text),
              changed = source.changes.some((change) => change.path === file.path);
            const href = `${route}/editor?${new URLSearchParams({ proposal: source.proposalId, path: file.path })}`;
            const ibisHref = `${route}/office?${new URLSearchParams({ proposal: source.proposalId, path: file.path })}`;
            const pubCode = typeof item.publication?.code === "string" ? item.publication.code : "";
            const pubVer =
              typeof item.publication?.version === "string" ? item.publication.version : "";
            const typeCell = item.publication
              ? `<span class="pill">${escape(pubCode || "出版物")}${pubVer ? ` v${escape(pubVer)}` : ""}</span>`
              : item.type;
            return `<tr class="article-row" data-article="${escape(item.title)} ${escape(pubCode)}"><td><a class="article-title" href="${href}"><span class="article-icon">${icon("articles")}</span><span>${escape(item.title)}<span class="article-excerpt">${escape(
              articleBody(item.body, item.title)
                .body.replace(/[#*\[\]`]/g, "")
                .replace(/\s+/g, " ")
                .slice(0, 110),
            )}</span></span></a></td><td class="type-label">${typeCell}</td><td><span class="pill ${changed ? "pending" : "neutral"}">${changed ? "変更あり" : "保存済み"}</span></td>${editable && hasIbisOffice ? `<td><a class="button secondary" href="${ibisHref}">ibisOffice で編集</a></td>` : ""}</tr>`;
          })
          .join(
            "",
          )}</tbody></table><div class="empty" data-no-results hidden>該当する原稿がありません。</div>`
      : `<div class="empty"><h2>原稿がまだありません</h2><p>${source ? "最初の記事を書いてみましょう。" : "原稿の取り込み後、ここから編集できます。"}</p></div>`
  }</div>${officeSection}<p class="muted">${editable ? "記事を選ぶと、タイトルと本文を編集できます。" : "記事を選ぶと、保存された原稿を読めます。"}</p>`;
}

function renderPublicationPanel(
  pub: Record<string, unknown> | undefined,
  editable: boolean,
): string {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const cta =
    pub?.primary_cta && typeof pub.primary_cta === "object" && !Array.isArray(pub.primary_cta)
      ? (pub.primary_cta as Record<string, unknown>)
      : {};
  const jsonText = (v: unknown) =>
    Array.isArray(v) && v.length > 0 ? JSON.stringify(v, null, 2) : "";
  const ro = editable ? "" : " readonly";
  const dis = editable ? "" : " disabled";
  const currentStatus = str(pub?.status);
  const currentTlp = str(pub?.tlp).toUpperCase().replace(/^TLP:/, "");
  const hasPub = Boolean(pub && Object.keys(pub).length > 0);
  const initialJson = hasPub ? JSON.stringify(pub) : "";

  return (
    `<details class="pub-meta-panel"${hasPub ? " open" : ""} data-pub-panel data-pub-initial="${escape(initialJson)}">` +
    `<summary>出版物メタデータ（<code>publication:</code> フロントマター）${hasPub && str(pub?.code) ? ` · <span class="pill">${escape(str(pub?.code))}</span>` : ""}</summary>` +
    `<div class="pub-meta-grid">` +
    `<label>文書コード<input data-pub-field="code" value="${escape(str(pub?.code))}" placeholder="SORANE-SEC-GL" maxlength="64"${ro}></label>` +
    `<label>バージョン<input data-pub-field="version" value="${escape(str(pub?.version))}" placeholder="0.1.0-draft" maxlength="80"${ro}></label>` +
    `<label>ステータス<select data-pub-field="status"${dis}><option value="">未指定</option>${PUB_STATUS_LIST.map((s) => `<option value="${s}"${currentStatus === s ? " selected" : ""}>${s}</option>`).join("")}</select></label>` +
    `<label>TLP 分類<select data-pub-field="tlp"${dis}><option value="">未指定</option>${PUB_TLP_LIST.map((t) => `<option value="${t}"${currentTlp === t ? " selected" : ""}>TLP:${t}</option>`).join("")}</select></label>` +
    `<label class="pub-span-2">適用範囲（scope）<input data-pub-field="scope" value="${escape(str(pub?.scope))}" placeholder="Internal Normative · External Informative" maxlength="160"${ro}></label>` +
    `<label>サブタイトル<input data-pub-field="subtitle" value="${escape(str(pub?.subtitle))}" maxlength="240"${ro}></label>` +
    `<label>サブタイトル言語<input data-pub-field="subtitle_lang" value="${escape(str(pub?.subtitle_lang))}" placeholder="ja" maxlength="24"${ro}></label>` +
    `<label class="pub-span-2">概要（summary）<textarea data-pub-field="summary" rows="3" maxlength="1600"${ro}>${escape(str(pub?.summary))}</textarea></label>` +
    `<label class="pub-span-2">注意書き（notice）<textarea data-pub-field="notice" rows="2" maxlength="800"${ro}>${escape(str(pub?.notice))}</textarea></label>` +
    `<label>メイン CTA ラベル<input data-pub-field="primary_cta.label" value="${escape(str(cta.label))}" placeholder="Read Online (HTML)" maxlength="120"${ro}></label>` +
    `<label>メイン CTA URL<input data-pub-field="primary_cta.href" value="${escape(str(cta.href))}" placeholder="/security/toc.html" maxlength="512"${ro}></label>` +
    `<label>メイン CTA 形式<input data-pub-field="primary_cta.format" value="${escape(str(cta.format))}" placeholder="WebPub" maxlength="64"${ro}></label>` +
    `<div class="pub-span-2"><details class="technical"><summary>エディション・章・機械可読成果物（JSON 配列）</summary>` +
    `<label>副次 CTA（secondary_ctas）<textarea data-pub-json="secondary_ctas" rows="4" maxlength="16000"${ro}>${escape(jsonText(pub?.secondary_ctas))}</textarea></label>` +
    `<label>エディション一覧（editions）<textarea data-pub-json="editions" rows="5" maxlength="32000"${ro}>${escape(jsonText(pub?.editions))}</textarea></label>` +
    `<label>章一覧（chapters）<textarea data-pub-json="chapters" rows="5" maxlength="48000"${ro}>${escape(jsonText(pub?.chapters))}</textarea></label>` +
    `<label>機械可読成果物（artifacts）<textarea data-pub-json="artifacts" rows="4" maxlength="16000"${ro}>${escape(jsonText(pub?.artifacts))}</textarea></label>` +
    `</details></div>` +
    `</div></details>`
  );
}

export function editorPage(
  site: Site,
  source: ContentWorkspace,
  path: string | null,
  token: string,
  operationId: string,
  editable: boolean,
) {
  const file = path ? source.articles.find((file) => file.path === path) : null;
  if (path && !file) fail(404, "article_not_found");
  const item = file
    ? article(file.text)
    : { title: "", body: "", type: "記事", publication: undefined };
  if (!editable && !file) fail(403, "permission_denied");
  const route = `/sites/${site.id}`;
  const content = articleBody(item.body, item.title);
  const pubPanel = renderPublicationPanel(item.publication, editable);
  const compareLink = item.publication
    ? `<a class="button secondary" href="${route}/preview-compare?${new URLSearchParams({ proposal: source.proposalId, path: file?.path ?? "" })}">Web / PDF / スライド並置プレビュー</a>`
    : "";
  return `<a class="back-link" href="${route}">${icon("arrow")}記事一覧に戻る</a><div class="heading-row"><div><h1>${editable ? (file ? "原稿を編集" : "新しい記事") : "原稿を読む"}</h1><p>${editable ? "書いた内容は、プレビューで確認してから公開できます。" : "保存されたタイトルと本文を表示しています。"}</p></div><div class="heading-actions">${compareLink}<span class="pill neutral">${item.type}</span></div></div><div class="steps"><span><b>1</b>原稿を書く</span><i></i><span><b>2</b>プレビューで確認</span><i></i><span><b>3</b>公開する</span></div><form method="post" action="/api/sites/${site.id}/editor" data-editor data-review="${route}?view=review">${formCsrf(token)}<input type="hidden" name="timestamp" value="${new Date().toISOString()}"><input type="hidden" name="operationId" value="${operationId}"><input type="hidden" name="revision" value="${site.revision}"><input type="hidden" name="proposalId" value="${source.proposalId}"><input type="hidden" name="path" value="${escape(file?.path ?? "")}"><div class="editor-layout"><div class="editor-paper"><label class="editor-title-label">タイトル<input class="editor-title" name="title" aria-label="タイトル" placeholder="記事のタイトル" value="${escape(item.title)}" required maxlength="300"${editable ? "" : " readonly"}></label>${pubPanel}<div class="editor-toolbar" role="toolbar" aria-label="本文の書式">${editable ? `<button type="button" data-insert="heading" title="見出しを挿入" aria-label="見出しを挿入">H2</button><button type="button" data-insert="bold" title="太字を挿入" aria-label="太字を挿入"><b>B</b></button><button type="button" data-insert="list" title="箇条書きを挿入" aria-label="箇条書きを挿入">☷</button><button type="button" data-insert="link" title="リンクを挿入" aria-label="リンクを挿入">↗</button>` : ""}<small>Markdownで書けます</small></div><label class="editor-body-label" for="article-body">本文</label><textarea class="editor-body" id="article-body" name="body"${content.heading ? ` data-title-heading="${escape(JSON.stringify(content.heading))}"` : ""} aria-label="本文" placeholder="ここから、あなたの言葉で。" maxlength="65000"${editable ? "" : " readonly"}>\n${escape(content.body)}</textarea><div class="editor-bottom"><span data-save-state role="status" aria-live="polite">${editable ? (file ? "保存済み" : "まだ保存していません") : "閲覧のみ"}</span><span data-counter></span></div></div><aside class="editor-aside"><h2>公開までの流れ</h2><p>まずは原稿を保存。<br>できあがりをプレビューで確認したら、公開を選びます。</p><div class="rule"></div><div class="save-group">${editable ? `<button class="editor-submit" type="submit" disabled>保存して確認へ</button><small class="save-shortcut">⌘S / Ctrl+S で保存</small><p class="muted">保存した内容は「確認・公開」に追加されます。</p>` : "<p>編集には編集者の権限が必要です。</p>"}<p class="status-message" data-editor-status role="status" aria-live="polite"></p><noscript><p>原稿の保存にはJavaScriptを有効にしてください。</p></noscript></div></aside></div></form>`;
}
