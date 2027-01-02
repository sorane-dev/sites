import { escape, fail, formCsrf } from "../vendor/mikaki/oidc.ts";
import { cmsConflicts, cmsRuns, cmsSources } from "./cms-collect.ts";
import {
  cmsDocumentHistory,
  cmsDocuments,
  cmsPolicy,
  documentKinds,
  documentStates,
} from "./cms-documents.ts";
import { japanDate } from "./cms-feed.ts";
import { cmsItems } from "./cms-news.ts";
import {
  ARTIFACT_KIND_LABELS,
  cmsPublicationHistory,
  cmsPublications,
  PUBLICATION_STATUSES,
  PUBLICATION_TLPS,
  renderBuildPublicationsYaml,
} from "./cms-publications.ts";
import { cmsResource, cmsResources } from "./cms-resources.ts";
import { summarizeReleaseArtifacts } from "./preview-compare.ts";
import { can, type Site } from "./store.ts";

function date(seconds: number | null) {
  return seconds
    ? new Date(seconds * 1000).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })
    : "未取得";
}

const outcomes: Record<string, string> = {
  changed: "差分あり",
  unchanged: "変更なし",
  failed: "取得失敗",
  running: "取得中",
};
const buildState: Record<string, string> = {
  queued: "ビルド待ち",
  building: "ビルド中",
  ready: "確認・公開へ",
  failed: "ビルド失敗",
};

export async function cmsPage(
  env: SoraneAdminEnv,
  site: Site,
  token: string,
  params: URLSearchParams,
) {
  const cms = `/api/sites/${site.id}/cms`;
  const view = `/sites/${site.id}?view=cms`;
  const owner = site.role === "owner";
  const editable = can(site.role, "proposal.submit");
  const rights = formCsrf(token);
  const buildDirectory = editable
    ? `<form method="post" action="${cms}/build">${rights}
    <input type="hidden" name="operationId" value="${crypto.randomUUID()}">
    <input type="hidden" name="revision" value="${site.revision}">
    <button class="secondary">情報源と重要文書のプレビューを作る</button>
  </form>`
    : "";
  const since = await cmsPolicy(env, site.id);
  const navigation = `<p><a href="${view}">ニュース候補</a> · <a href="${view}&amp;tab=sources">情報源</a> · <a href="${view}&amp;tab=resources">原典</a> · <a href="${view}&amp;tab=documents">重要文書</a> · <a href="${view}&amp;tab=publications">出版物バンドル</a></p>`;

  if (params.get("tab") === "publications") {
    const list = await cmsPublications(env, site.id);
    const selected = list.find((pub) => pub.id === params.get("publication"));
    const history = selected ? await cmsPublicationHistory(env, site.id, selected.id) : [];
    const yamlSnippet = renderBuildPublicationsYaml(list);
    const artifactHref = (kind: string) =>
      selected?.artifacts.find((a) => a.kind === kind)?.href ?? "";
    const artifactSha = (kind: string) =>
      selected?.artifacts.find((a) => a.kind === kind)?.sha256 ?? "";
    return `<div class="heading-row"><div><p class="eyebrow">PUBLICATIONS</p><h1>出版物バンドル管理</h1><p>WebPub・PDF/A-3b・EPUB 3.3・スライド・spec-ir.json・SARIF を不可分なリリース単位で管理します。</p></div></div>${navigation}
      <section class="surface"><div class="surface-head"><h2>登録済みの出版物リリース <small>${list.length}件</small></h2></div>
      ${
        list.length
          ? `<table><thead><tr><th>出版物</th><th>版・分類</th><th>含まれるエディション</th><th>検証ダイジェスト・操作</th></tr></thead><tbody>
        ${list
          .map(
            (pub) => `<tr>
          <td><strong>${escape(pub.title)}</strong>${pub.code ? ` <span class="pill">${escape(pub.code)}</span>` : ""}
            <br><small>ID: <code>${escape(pub.id)}</code>${pub.mount_path ? ` · /${escape(pub.mount_path)}/` : ""}${pub.landing_path ? ` · <code>${escape(pub.landing_path)}</code>` : ""}</small>
            <br><a href="${view}&amp;tab=publications&amp;publication=${encodeURIComponent(pub.id)}">${editable ? "編集・改訂履歴" : "改訂履歴"}</a>
            · <a href="/sites/${site.id}/preview-compare?publication=${encodeURIComponent(pub.id)}">Web / PDF / スライド並置プレビュー</a></td>
          <td>v${escape(pub.version)}<br><span class="pill pending">${escape(pub.status.toUpperCase())}</span> <span class="pill neutral">TLP:${escape(pub.tlp)}</span></td>
          <td>${summarizeReleaseArtifacts(pub.artifacts)}</td>
          <td><code>${escape(pub.bundle_digest.slice(0, 16))}…</code><br><small>更新 ${date(pub.updated_at)}</small>
            ${
              editable && pub.landing_path
                ? `<form method="post" action="${cms}/publications/${encodeURIComponent(pub.id)}/sync" style="margin-top:8px">${rights}
              <input type="hidden" name="operationId" value="${crypto.randomUUID()}">
              <input type="hidden" name="revision" value="${site.revision}">
              <button class="secondary">ランディング原稿へ同期</button></form>`
                : ""
            }</td>
        </tr>`,
          )
          .join("")}</tbody></table>`
          : `<div class="empty"><h2>出版物バンドルはまだ登録されていません</h2><p>下のフォームから WebPub / PDF / EPUB / スライド一式を登録すると、改訂履歴・SHA-256 ダイジェスト検証・並置プレビューが利用できます。</p></div>`
      }
      </section>
      ${
        selected
          ? `<section class="surface"><div class="surface-head"><h2>${escape(selected.title)} のエディション構成と改訂履歴</h2>
        <a class="button secondary" href="/sites/${site.id}/preview-compare?publication=${encodeURIComponent(selected.id)}">Web / PDF / スライド並置プレビュー</a></div>
        <table><thead><tr><th>種別</th><th>名称</th><th>URL</th><th>SHA-256</th></tr></thead><tbody>
          ${selected.artifacts.map((a) => `<tr><td><code>${escape(ARTIFACT_KIND_LABELS[a.kind] ?? a.kind)}</code></td><td>${escape(a.label)}</td><td><code>${escape(a.href)}</code></td><td>${a.sha256 ? `<code>${escape(a.sha256.slice(0, 16))}…</code>` : '<span class="muted">未登録</span>'}</td></tr>`).join("")}
        </tbody></table>
        <div style="padding:18px 22px"><h3>改訂スナップショット（${history.length}件）</h3>
        ${history.length ? `<ol>${history.map((entry) => `<li>Rev.${entry.revision} · v${escape(entry.snapshot.version)} · ${escape(entry.snapshot.status.toUpperCase())} · SHA-256 <code>${escape(entry.bundle_digest.slice(0, 16))}…</code> · ${date(entry.recorded_at)}</li>`).join("")}</ol>` : '<p class="muted">履歴はありません。</p>'}
        </div></section>`
          : ""
      }
      ${yamlSnippet ? `<section class="surface" style="padding:20px 24px"><details><summary><code>sorane.yaml</code> 用 <code>build.publications</code> 設定スニペット</summary><pre>${escape(yamlSnippet)}</pre></details></section>` : ""}
      ${
        editable
          ? `<section class="surface" style="padding:24px"><h2>${selected ? `出版物「${escape(selected.id)}」を更新` : "出版物リリースバンドルを登録"}</h2>
        <form method="post" action="${cms}/publications" class="pub-bundle-form">${rights}
          <div class="pub-meta-grid">
            <label>出版物 ID<input name="id" value="${escape(selected?.id ?? "")}" pattern="[a-z0-9][a-z0-9_\\-]*" placeholder="security" required${selected ? " readonly" : ""}></label>
            <label>文書コード<input name="code" value="${escape(selected?.code ?? "")}" placeholder="SORANE-SEC-GL" maxlength="64"></label>
            <label class="pub-span-2">タイトル<input name="title" value="${escape(selected?.title ?? "")}" required maxlength="300"></label>
            <label>バージョン<input name="version" value="${escape(selected?.version ?? "")}" placeholder="0.1.0-draft" required maxlength="80"></label>
            <label>ステータス<select name="status">${PUBLICATION_STATUSES.map((s) => `<option value="${s}"${s === (selected?.status ?? "draft") ? " selected" : ""}>${s}</option>`).join("")}</select></label>
            <label>TLP 分類<select name="tlp">${PUBLICATION_TLPS.map((t) => `<option value="${t}"${t === (selected?.tlp ?? "CLEAR") ? " selected" : ""}>TLP:${t}</option>`).join("")}</select></label>
            <label>言語<input name="lang" value="${escape(selected?.lang ?? "en")}" placeholder="en / ja" maxlength="32"></label>
            <label class="pub-span-2">適用範囲（scope）<input name="scope" value="${escape(selected?.scope ?? "")}" placeholder="Internal Normative · External Informative" maxlength="160"></label>
            <label>ランディング原稿パス<input name="landing_path" value="${escape(selected?.landing_path ?? "")}" placeholder="content/security.md" maxlength="200"></label>
            <label>WebPub マウントパス<input name="mount_path" value="${escape(selected?.mount_path ?? "")}" placeholder="security" maxlength="120"></label>
            <label>環境変数（source_env）<input name="source_env" value="${escape(selected?.source_env ?? "")}" placeholder="SORANE_SECURITY_DIR" maxlength="64"></label>
            <label>サブディレクトリ（source_subdir）<input name="source_subdir" value="${escape(selected?.source_subdir ?? "")}" placeholder="ja" maxlength="64"></label>
          </div>
          <h3 style="margin-top:20px">エディション・成果物 URL と SHA-256（任意）</h3>
          <div class="pub-meta-grid">
            <label>WebPub HTML URL<input name="webpub_href" value="${escape(artifactHref("webpub"))}" placeholder="/security/toc.html" maxlength="512"></label>
            <label>WebPub SHA-256<input name="webpub_sha256" value="${escape(artifactSha("webpub"))}" pattern="[a-f0-9]{64}" maxlength="64"></label>
            <label>PDF/A-3b URL<input name="pdf_href" value="${escape(artifactHref("pdf"))}" placeholder="/security/sorane-security-standard.pdf" maxlength="512"></label>
            <label>PDF SHA-256<input name="pdf_sha256" value="${escape(artifactSha("pdf"))}" pattern="[a-f0-9]{64}" maxlength="64"></label>
            <label>EPUB 3.3 URL<input name="epub_href" value="${escape(artifactHref("epub"))}" placeholder="/security/sorane-security-standard.epub" maxlength="512"></label>
            <label>EPUB SHA-256<input name="epub_sha256" value="${escape(artifactSha("epub"))}" pattern="[a-f0-9]{64}" maxlength="64"></label>
            <label>Web スライド URL<input name="slides_href" value="${escape(artifactHref("slides_web"))}" placeholder="/security/slides/" maxlength="512"></label>
            <label>Web スライド SHA-256<input name="slides_sha256" value="${escape(artifactSha("slides_web"))}" pattern="[a-f0-9]{64}" maxlength="64"></label>
            <label>PDF スライド URL<input name="slides_pdf_href" value="${escape(artifactHref("slides_pdf"))}" placeholder="/security/slides/sorane-security-slides.pdf" maxlength="512"></label>
            <label>PDF スライド SHA-256<input name="slides_pdf_sha256" value="${escape(artifactSha("slides_pdf"))}" pattern="[a-f0-9]{64}" maxlength="64"></label>
            <label>spec-ir.json URL<input name="spec_ir_href" value="${escape(artifactHref("spec_ir"))}" placeholder="/security/spec-ir.json" maxlength="512"></label>
            <label>spec-ir.json SHA-256<input name="spec_ir_sha256" value="${escape(artifactSha("spec_ir"))}" pattern="[a-f0-9]{64}" maxlength="64"></label>
            <label>SARIF URL<input name="sarif_href" value="${escape(artifactHref("sarif"))}" placeholder="/security/conformance.sarif" maxlength="512"></label>
            <label>SARIF SHA-256<input name="sarif_sha256" value="${escape(artifactSha("sarif"))}" pattern="[a-f0-9]{64}" maxlength="64"></label>
          </div>
          <details class="technical"><summary>高度な設定：成果物配列を JSON で直接指定（上記入力より優先）</summary>
            <label>artifacts_json<textarea name="artifacts_json" rows="6" maxlength="32000" placeholder='[{"kind":"webpub","label":"Online HTML","href":"/security/toc.html"}]'></textarea></label>
          </details>
          <p style="margin-top:16px"><button>バンドルを検証して保存</button></p>
        </form>
      </section>
      <section class="surface" style="padding:24px"><details><summary>CI リリースマニフェスト（JSON）を一括取り込み</summary>
        <form method="post" action="${cms}/publications">${rights}
          <label>マニフェスト JSON（<code>{"publications":[...]}</code>）<textarea name="bundle" rows="8" maxlength="60000" required></textarea></label>
          <button style="margin-top:12px">一括取り込み</button>
        </form>
      </details></section>`
          : ""
      }`;
  }

  if (params.get("tab") === "sources") {
    const list = await cmsSources(env, site.id);
    const selected = list.find((source) => source.id === params.get("source"));
    const runs = selected ? await cmsRuns(env, site.id, selected.id) : [];
    const chosenRun = runs.find((run) => run.id === params.get("run") && run.conflict_count);
    const conflicts =
      selected && chosenRun ? await cmsConflicts(env, site.id, selected.id, chosenRun.id) : [];
    return `<div class="heading-row"><h1>情報源</h1></div>${navigation}
      <section class="surface"><h2>収集する期間</h2>
      ${
        owner
          ? `<form method="post" action="${cms}/policy">${rights}
        <label>ニュースの起点日（日本時間）<input type="date" name="since" value="${escape(since ?? "")}"></label>
        <button>起点日を保存</button></form>`
          : `<p>${escape(since ?? "指定なし")}</p>`
      }
      </section>
      <section class="surface"><h2>登録済みの情報源</h2>
      ${
        list.length
          ? `<table><thead><tr><th>情報源</th><th>直近の取得</th><th>状態</th></tr></thead><tbody>
      ${list
        .map(
          (
            source,
          ) => `<tr><td><a href="${escape(source.homepage)}" rel="noreferrer">${escape(source.title)}</a>
        <br><small>配信元 ${escape(source.provider_title)}</small><br><a href="${escape(source.feed_url)}" rel="noreferrer">購読フィード</a> · <a href="${view}&amp;tab=sources&amp;source=${source.id}">取得履歴</a></td>
        <td>${source.outcome ? outcomes[source.outcome] : "未取得"}
        ${source.changed_count ? `（${source.changed_count}件）` : ""}
        ${source.conflict_count ? `<br>URLの照合待ち ${source.conflict_count}件` : ""}${source.error ? ` <code>${escape(source.error)}</code>` : ""}
        <br><small>最終成功 ${date(source.last_success)}</small></td>
        <td>${source.enabled ? "日次収集" : "停止中"}${
          owner
            ? `
          ${source.enabled ? `<form method="post" action="${cms}/sources/${source.id}/run">${rights}<button class="secondary">今すぐ取得</button></form>` : ""}
          <form method="post" action="${cms}/sources/${source.id}/enabled">${rights}
            <input type="hidden" name="enabled" value="${source.enabled ? "false" : "true"}">
            <button class="secondary">${source.enabled ? "停止" : "再開"}</button></form>`
            : ""
        }</td></tr>`,
        )
        .join("")}
      </tbody></table>`
          : "<p>情報源はまだ登録されていません。</p>"
      }${list.length ? buildDirectory : ""}</section>
      ${
        selected
          ? `<section class="surface"><h2>${escape(selected.title)}の取得履歴</h2>
        ${
          runs.length
            ? `<ul>${runs
                .map(
                  (
                    run,
                  ) => `<li>${date(run.started_at)} · ${outcomes[run.outcome]} · ${run.changed_count}件
          ${run.conflict_count ? ` · <a href="${view}&amp;tab=sources&amp;source=${selected.id}&amp;run=${run.id}">URLの照合待ち ${run.conflict_count}件</a>` : ""}
          ${run.error ? ` <code>${escape(run.error)}</code>` : ""}</li>`,
                )
                .join("")}</ul>`
            : "<p>取得履歴はまだありません。</p>"
        }
      </section>`
          : ""
      }
      ${
        conflicts.length
          ? `<section class="surface"><h2>照合待ちのURL</h2><ul>
        ${conflicts
          .map(
            (row) => `<li>${escape(row.url)}
          · <a href="${view}&amp;tab=resources&amp;resource=${row.existing_resource_id}">従来の原典</a>
          · <a href="${view}&amp;tab=resources&amp;resource=${row.conflicting_resource_id}">URLが登録済みの原典</a></li>`,
          )
          .join("")}</ul></section>`
          : ""
      }
      ${
        owner
          ? `<section class="surface"><h2>情報源を登録</h2>
        <form method="post" action="${cms}/sources">${rights}
          <label>フィード名<input name="title" required maxlength="180"></label>
          <label>配信元名（省略するとフィード名）<input name="providerTitle" maxlength="180"></label>
          <label>公式ページ<input type="url" name="homepage" required></label>
          <label>公開RSSまたはAtomのURL<input type="url" name="feed" required></label>
          <button>登録する</button>
        </form></section>`
          : ""
      }`;
  }

  if (params.get("tab") === "documents") {
    const list = await cmsDocuments(env, site.id);
    const selected = list.find((doc) => doc.id === params.get("document"));
    const history = selected ? await cmsDocumentHistory(env, site.id, selected.id) : [];
    return `<div class="heading-row"><h1>重要文書</h1></div>${navigation}
      <section class="surface">
      ${
        list.length
          ? `<table><thead><tr><th>文書</th><th>版・状態</th><th>確認日</th></tr></thead><tbody>
        ${list
          .map(
            (
              doc,
            ) => `<tr><td><a href="${escape(doc.url)}" rel="noreferrer">${escape(doc.title)}</a><br>${escape(doc.publisher)}
        <br><a href="${view}&amp;tab=documents&amp;document=${doc.id}">${owner ? "編集・履歴" : "改訂履歴"}</a> ·
        <a href="${view}&amp;tab=resources&amp;resource=${doc.resource_id}">原典の記録</a></td>
        <td>${escape(doc.version)}<br>${doc.state}</td><td>${doc.checked_on}</td></tr>`,
          )
          .join("")}</tbody></table>`
          : "<p>重要文書はまだ登録されていません。</p>"
      }${list.length ? buildDirectory : ""}</section>
      ${
        selected
          ? `<section class="surface"><h2>${escape(selected.title)}の改訂履歴</h2>
        <ol>${history
          .map(
            (
              entry,
            ) => `<li>版 ${entry.revision} · ${escape(entry.snapshot.version)} · ${escape(entry.snapshot.state)}
          · 確認日 ${entry.snapshot.checked_on}
          <a href="${escape(entry.snapshot.url)}" rel="noreferrer">当時の原典</a></li>`,
          )
          .join("")}</ol></section>`
          : ""
      }
      ${
        owner
          ? `<section class="surface"><h2>${selected ? "文書情報を編集" : "重要文書を登録"}</h2>
        <form method="post" action="${cms}/documents">${rights}
          <label>文書の識別子<input name="id" value="${escape(selected?.id ?? "")}" pattern="[a-z0-9][a-z0-9_\\-]*" required${selected ? " readonly" : ""}></label>
          <label>文書名<input name="title" value="${escape(selected?.title ?? "")}" required maxlength="300"></label>
          <label>発行元<input name="publisher" value="${escape(selected?.publisher ?? "")}" required maxlength="180"></label>
          <label>原典URL<input type="url" name="url" value="${escape(selected?.url ?? "")}" required></label>
          <label>版・文書番号<input name="version" value="${escape(selected?.version ?? "")}" required maxlength="120"></label>
          <label>種類<select name="kind">${documentKinds.map((kind) => `<option${kind === selected?.kind ? " selected" : ""}>${kind}</option>`).join("")}</select></label>
          <label>状態<select name="state">${documentStates.map((state) => `<option${state === selected?.state ? " selected" : ""}>${state}</option>`).join("")}</select></label>
          <label>公開日<input type="date" name="document_date" value="${selected?.document_date ?? ""}"></label>
          <label>確認日<input type="date" name="checked_on" value="${selected?.checked_on ?? japanDate(new Date().toISOString())}" required></label>
          <label>概要<input name="description" value="${escape(selected?.description ?? "")}" required maxlength="600"></label>
          <button>保存する</button>
        </form></section><section class="surface"><details><summary>文書台帳のJSONを取り込む</summary>
        <form method="post" action="${cms}/documents">${rights}
          <label>文書台帳の内容<textarea name="catalog" rows="8" maxlength="60000" required></textarea></label>
          <button>取り込む</button>
        </form></details></section>`
          : ""
      }`;
  }

  if (params.get("tab") === "resources") {
    const resourceId = params.get("resource");
    if (resourceId) {
      if (!/^[a-f0-9]{64}$/.test(resourceId)) fail(404, "resource_not_found");
      const resource = await cmsResource(env, site.id, resourceId);
      if (!resource) fail(404, "resource_not_found");
      const title = resource.documents[0]?.title ?? resource.observations[0]?.title ?? "原典の記録";
      return `${navigation}<div class="heading-row"><h1>${escape(title)}</h1></div>
        <p>初回記録 ${date(resource.first_seen_at)}
        ${resource.primary_item_id ? ` · <a href="${view}&amp;item=${resource.primary_item_id}">ニュース候補</a>` : ""}</p>
        <section class="surface"><h2>原典URL</h2>
          <ul>${resource.urls.map((url) => `<li><a href="${escape(url)}" rel="noreferrer">${escape(url)}</a></li>`).join("")}</ul>
        </section>
        ${
          resource.documents.length
            ? `<section class="surface"><h2>重要文書台帳</h2>
          <ul>${resource.documents
            .map(
              (
                doc,
              ) => `<li><a href="${view}&amp;tab=documents&amp;document=${escape(doc.id)}">${escape(doc.title)}</a>
          · ${escape(doc.publisher)} · ${escape(doc.version)}</li>`,
            )
            .join("")}</ul></section>`
            : ""
        }
        <section class="surface"><h2>フィードの取得記録</h2>
        ${
          resource.observations.length
            ? `<table><thead><tr><th>取得時の原典</th><th>配信元とフィード</th><th>取得日時</th></tr></thead><tbody>
          ${resource.observations
            .map(
              (
                row,
              ) => `<tr><td><a href="${escape(row.url)}" rel="noreferrer">${escape(row.title)}</a>
            ${row.current ? "<br><small>フィード上の最新記録</small>" : ""}</td>
            <td>${escape(row.provider_title)}<br><a href="${view}&amp;tab=sources&amp;source=${row.source_id}">${escape(row.source_title)}</a></td>
            <td>${date(row.observed_at)}</td></tr>`,
            )
            .join("")}</tbody></table>`
            : "<p>フィードからの取得記録はありません。</p>"
        }
        </section>`;
    }
    const resources = await cmsResources(env, site.id, params.get("before") ?? undefined);
    return `${navigation}<div class="heading-row"><h1>原典</h1></div>
      <section class="surface">${
        resources.length
          ? `<table><thead><tr><th>原典</th><th>配信フィード数</th><th>重要文書の登録数</th></tr></thead>
        <tbody>${resources
          .slice(0, 40)
          .map(
            (resource) => `<tr><td><a href="${view}&amp;tab=resources&amp;resource=${resource.id}">
          ${escape(resource.title ?? resource.canonical_url)}</a></td><td>${resource.source_count}</td><td>${resource.document_count}</td></tr>`,
          )
          .join("")}</tbody></table>
        ${resources.length > 40 ? `<p><a href="${view}&amp;tab=resources&amp;before=${resources[39].id}">次の40件</a></p>` : ""}`
          : "<p>フィードから取得した原典や、重要文書に登録した原典が表示されます。</p>"
      }</section>`;
  }

  const itemId = params.get("item");
  if (itemId) {
    if (!/^[a-f0-9]{64}$/.test(itemId)) fail(404, "news_not_found");
    const [item] = await cmsItems(env, site.id, itemId);
    if (!item) fail(404, "news_not_found");
    const secondary = item.primary_item_id !== item.id && !item.revision;
    const edit = can(site.role, "proposal.submit") && !secondary;
    const eventDate = item.event_date ?? (item.source_at ? japanDate(item.source_at) : "");
    return `${navigation}<div class="heading-row"><h1>${escape(item.news_title ?? item.title)}</h1></div>
      <p>原典 <a href="${escape(item.url)}" rel="noreferrer">${escape(item.title)}</a> · ${escape(item.source_title)}
        · <a href="${view}&amp;tab=resources&amp;resource=${item.resource_id}">関連するフィードと文書</a></p>
      ${secondary ? `<p><a href="${view}&amp;item=${item.primary_item_id}">この原典のニュース候補を開く</a></p>` : ""}
      ${item.revision && item.source_revision !== item.current_revision ? "<p>前回保存したあとに原典が変わりました。差分を確認してから保存してください。</p>" : ""}
      <section class="surface">
        ${
          edit
            ? `<form method="post" action="${cms}/news/${item.id}">${rights}
          <input type="hidden" name="sourceRevision" value="${item.current_revision}">
          <input type="hidden" name="newsRevision" value="${item.revision ?? 0}">
          <label>タイトル<input name="title" value="${escape(item.news_title ?? item.title)}" maxlength="300" required></label>
          <label>変更が公表された日（日本時間）<input name="eventDate" type="date" value="${eventDate}"${since ? ` min="${since}"` : ""} required></label>
          <label>本文（Markdown）<textarea name="body" rows="12" maxlength="12000" required>
${escape(item.body ?? "")}</textarea></label>
          <button>ニュースを保存</button></form>`
            : `<pre>${escape(item.body ?? "原稿はまだありません。")}</pre>`
        }
      </section>
      ${
        edit && item.revision
          ? `<form method="post" action="${cms}/news/${item.id}/build">${rights}
        <input type="hidden" name="newsRevision" value="${item.revision}">
        <input type="hidden" name="operationId" value="${crypto.randomUUID()}">
        <input type="hidden" name="revision" value="${site.revision}">
        <button>保存済みの版でプレビューを作る</button></form>`
          : ""
      }
      ${item.build_status ? `<p>前回のビルド <a href="/sites/${site.id}?view=review">${buildState[item.build_status] ?? "確認・公開"}</a></p>` : ""}`;
  }

  const list = await cmsItems(env, site.id, undefined, params.get("before") ?? undefined);
  return `<div class="heading-row"><h1>ニュース候補</h1></div>${navigation}
    ${since ? `<p>収集起点 ${since}（日本時間）</p>` : ""}
    <section class="surface">${
      list.length
        ? `<table><thead><tr><th>原典</th><th>情報源</th><th>編集状態</th></tr></thead><tbody>
    ${list
      .slice(0, 40)
      .map(
        (
          item,
        ) => `<tr><td><a href="${view}&amp;item=${item.id}">${escape(item.news_title ?? item.title)}</a>
      <small>${item.source_at ? japanDate(item.source_at) : "日付未確認"}</small></td><td>${escape(item.source_title)}</td>
      <td>${!item.revision ? "未編集" : item.source_revision === item.current_revision ? `原稿 v${item.revision}` : "原典の再確認が必要"}</td></tr>`,
      )
      .join("")}
    </tbody></table>${list.length > 40 ? `<p><a href="${view}&amp;before=${list[39].id}">次の40件</a></p>` : ""}`
        : "<p>情報源を取得すると、ここにニュース候補が表示されます。</p>"
    }</section>`;
}
