import { escape, formCsrf } from "../vendor/mikaki/oidc.ts";
import {
  can,
  ROLES,
  type Proposal,
  type Role,
  type Site,
  type WebhookDeliverySummary,
  type WebhookPolicySummary,
} from "./store.ts";
import { icon, roleLabels } from "./ui.ts";

const date = (seconds: number) =>
  new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(seconds * 1000));
export function validationFeedback(value: string | null): string {
  if (!value) return "";
  try {
    const report = JSON.parse(value) as {
      files: { file: string; findings: { severity: string; message: string }[] }[];
    };
    const findings = report.files
      .flatMap((file) => file.findings.map((finding) => ({ file: file.file, ...finding })))
      .slice(0, 20);
    return findings.length
      ? `<details class="validation"><summary>原稿のチェック結果を確認</summary><ul>${findings.map((finding) => `<li>${escape(finding.file)}：${escape(finding.message)}</li>`).join("")}</ul></details>`
      : "";
  } catch {
    return "";
  }
}

interface ParsedFaqCuration {
  totalFiles?: number;
  totalEntries?: number;
  aiGeneratedCount?: number;
  unverifiedCount?: number;
  warningCount?: number;
  changedFiles?: string[];
  evalPassed?: boolean;
  top1Rate?: number;
  outOfScopeRate?: number;
}

interface ParsedPublicationBundle {
  mountPath: string;
  fileCount?: number;
  hasWebPub?: boolean;
  hasPdf?: boolean;
  hasEpub?: boolean;
  hasSlides?: boolean;
  hasSpecIr?: boolean;
  hasSarif?: boolean;
}

interface ParsedGovernance {
  usagePolicy: {
    tdmReservation: number | null;
    contentSignal: string | null;
    odrlPath: string | null;
    pathPolicyCount: number;
  } | null;
  mcpEnabled: boolean;
  outputs: {
    dcatJsonld: boolean;
    dcatTurtle: boolean;
    datapackage: boolean;
    odrl: boolean;
    tdmrep: boolean;
    faqData?: boolean;
    okfc?: boolean;
    portalPointer?: boolean;
  };
  publications?: ParsedPublicationBundle[];
  faqCuration?: ParsedFaqCuration | null;
}

function parseGovernance(raw: string | null | undefined): ParsedGovernance | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ParsedGovernance;
  } catch {
    return null;
  }
}

export function publicationsSummaryHtml(currentRaw: string | null): string {
  const g = parseGovernance(currentRaw);
  const pubs = Array.isArray(g?.publications) ? g.publications : [];
  if (pubs.length === 0) return "";
  const rows = pubs
    .map((p) => {
      const fmts: string[] = [];
      if (p.hasWebPub) fmts.push("WebPub");
      if (p.hasPdf) fmts.push("PDF/A-3b");
      if (p.hasEpub) fmts.push("EPUB 3.3");
      if (p.hasSlides) fmts.push("Slides");
      if (p.hasSpecIr) fmts.push("spec-ir.json");
      if (p.hasSarif) fmts.push("SARIF");
      return `<code>/${escape(p.mountPath)}/</code> (${escape(fmts.join(" · ") || "WebPub")})`;
    })
    .join(" / ");
  return `<div class="publication-bundle-summary"><p class="muted"><strong>出版物バンドル：</strong>${rows}</p></div>`;
}

export function governanceSummaryHtml(
  currentRaw: string | null,
  publishedRaw: string | null,
  isSubmitted: boolean,
): string {
  const g = parseGovernance(currentRaw);
  if (!g) return "";
  const badges: string[] = [];
  if (g.usagePolicy) {
    if (g.usagePolicy.tdmReservation !== null) {
      badges.push(`TDM-Reservation: ${g.usagePolicy.tdmReservation}`);
    }
    if (g.usagePolicy.contentSignal) {
      badges.push(`Content-Signal: ${g.usagePolicy.contentSignal}`);
    }
    if (g.usagePolicy.pathPolicyCount > 0) {
      badges.push(`パス別ルール: ${g.usagePolicy.pathPolicyCount}件`);
    }
  }
  if (g.outputs.odrl) badges.push("ODRL 2.2");
  if (g.outputs.tdmrep) badges.push("TDMRep");
  if (g.outputs.dcatJsonld || g.outputs.dcatTurtle) {
    badges.push(g.outputs.dcatTurtle ? "DCAT-AP (JSON-LD/Turtle)" : "DCAT-AP (JSON-LD)");
  }
  if (g.outputs.datapackage) badges.push("Data Package");
  if (g.outputs.faqData) badges.push("FAQ JSON");
  if (g.outputs.okfc) badges.push("OKFC");
  if (g.outputs.portalPointer) badges.push("Portal Pointer");
  if (g.mcpEnabled) badges.push("Remote MCP");
  if (badges.length === 0) return "";

  let diffHtml = "";
  if (isSubmitted && publishedRaw) {
    const pub = parseGovernance(publishedRaw);
    if (pub) {
      const diffs: string[] = [];
      if ((pub.usagePolicy?.tdmReservation ?? null) !== (g.usagePolicy?.tdmReservation ?? null)) {
        diffs.push(
          `TDM-Reservation (${pub.usagePolicy?.tdmReservation ?? "未設定"} → ${g.usagePolicy?.tdmReservation ?? "未設定"})`,
        );
      }
      if ((pub.usagePolicy?.contentSignal ?? null) !== (g.usagePolicy?.contentSignal ?? null)) {
        diffs.push(
          `Content-Signal (${pub.usagePolicy?.contentSignal ?? "未設定"} → ${g.usagePolicy?.contentSignal ?? "未設定"})`,
        );
      }
      if (pub.mcpEnabled !== g.mcpEnabled) {
        diffs.push(
          `Remote MCP (${pub.mcpEnabled ? "有効" : "無効"} → ${g.mcpEnabled ? "有効" : "無効"})`,
        );
      }
      if (
        pub.outputs.dcatTurtle !== g.outputs.dcatTurtle ||
        pub.outputs.odrl !== g.outputs.odrl ||
        Boolean(pub.outputs.faqData) !== Boolean(g.outputs.faqData) ||
        Boolean(pub.outputs.okfc) !== Boolean(g.outputs.okfc) ||
        Boolean(pub.outputs.portalPointer) !== Boolean(g.outputs.portalPointer)
      ) {
        diffs.push("公開プロトコル構成が変更されています");
      }
      if (diffs.length > 0) {
        diffHtml = `<p class="governance-diff"><strong>公開中とのポリシー差分：</strong>${escape(diffs.join(" · "))}</p>`;
      }
    }
  }
  return `<div class="governance-summary"><p class="muted">データ連携・ポリシー：${badges.map((b) => `<code>${escape(b)}</code>`).join(" ")}</p>${diffHtml}</div>`;
}

export function faqCurationSummaryHtml(
  currentRaw: string | null,
  publishedRaw: string | null,
  isSubmitted: boolean,
): string {
  const g = parseGovernance(currentRaw);
  const c = g?.faqCuration;
  if (!c) return "";

  const parts: string[] = [];
  if (typeof c.totalEntries === "number") {
    parts.push(`項目: ${c.totalEntries}件`);
  } else if (typeof c.totalFiles === "number") {
    parts.push(`FAQファイル: ${c.totalFiles}件`);
  }
  if (typeof c.aiGeneratedCount === "number") parts.push(`AI生成: ${c.aiGeneratedCount}件`);
  if (typeof c.unverifiedCount === "number") parts.push(`未承認: ${c.unverifiedCount}件`);
  if (typeof c.warningCount === "number" && c.warningCount > 0) {
    parts.push(`警告: ${c.warningCount}件`);
  }
  if (typeof c.evalPassed === "boolean") {
    const metrics: string[] = [];
    if (typeof c.top1Rate === "number") metrics.push(`Top-1 ${(c.top1Rate * 100).toFixed(1)}%`);
    if (typeof c.outOfScopeRate === "number")
      metrics.push(`OOS ${(c.outOfScopeRate * 100).toFixed(1)}%`);
    parts.push(
      `Eval: ${c.evalPassed ? "合格" : "基準未達"}${metrics.length ? ` (${metrics.join(" / ")})` : ""}`,
    );
  }

  let diffHtml = "";
  if (isSubmitted && publishedRaw) {
    const pub = parseGovernance(publishedRaw)?.faqCuration;
    if (pub) {
      const prevCount = typeof pub.totalEntries === "number" ? pub.totalEntries : pub.totalFiles;
      const nextCount = typeof c.totalEntries === "number" ? c.totalEntries : c.totalFiles;
      if (
        typeof prevCount === "number" &&
        typeof nextCount === "number" &&
        prevCount !== nextCount
      ) {
        diffHtml = `<p class="governance-diff"><strong>公開中との FAQ 差分：</strong>${escape(`${prevCount}件 → ${nextCount}件`)}</p>`;
      }
    }
  }

  const warnings: string[] = [];
  if ((c.unverifiedCount ?? 0) > 0) {
    warnings.push(
      '<p class="status-message">未承認（verified 未設定）の AI FAQ ドラフトが含まれています。出典と内容を確認の上で承認してください。</p>',
    );
  }
  if (c.evalPassed === false) {
    warnings.push(
      '<p class="status-message">FAQ 検索評価（faq_eval）が基準未達です。承認前に確認してください。</p>',
    );
  }

  const changedFiles = Array.isArray(c.changedFiles) ? c.changedFiles.slice(0, 20) : [];
  const filesHtml = changedFiles.length
    ? `<details class="technical"><summary>対象 FAQ ファイル（${changedFiles.length}件）</summary><ul>${changedFiles.map((f) => `<li><code>${escape(f)}</code></li>`).join("")}</ul></details>`
    : "";

  return `<div class="faq-curation-review"><p class="muted"><strong>AI FAQ 調製レビュー</strong>${parts.length ? `：${escape(parts.join(" · "))}` : ""}</p>${diffHtml}${warnings.join("")}${filesHtml}</div>`;
}

export function reviewPage(
  env: SoraneAdminEnv,
  site: Site,
  proposals: Proposal[],
  publication: Record<string, unknown> | null,
  token: string,
  hidden: () => string,
) {
  const route = `/api/sites/${site.id}`,
    submitted = proposals.filter((proposal) => proposal.state === "submitted");
  const publishedProposal = publication
    ? proposals.find((p) => p.id === publication.proposal_id)
    : undefined;
  const card = (proposal: Proposal) => {
    const published = publication?.proposal_id === proposal.id,
      old = proposal.engine_id !== env.EXPECTED_ENGINE;
    const labels = {
      queued: "プレビューを準備中",
      building: "プレビューを準備中",
      ready: "確認できます",
      failed: "原稿の確認が必要です",
    };
    const ready = proposal.build_status === "ready";
    return `<section class="review-card" id="proposal-${proposal.id}"><div class="review-top"><div><h3>${escape(proposal.source === "artifacts" ? "原稿が更新されました" : proposal.message)}</h3><p class="review-meta"><span>${date(proposal.created_at)}</span><span>${proposal.source === "artifacts" ? "Artifactsのpushで自動作成" : "原稿の変更"}</span></p></div><span class="pill ${published ? "" : proposal.build_status === "failed" ? "failed" : ready ? "" : "pending"}">${published ? "公開中" : labels[proposal.build_status ?? "queued"]}</span></div>${proposal.build_error ? `<p class="status-message">${proposal.build_error === "validation_failed" ? "原稿のチェックで問題が見つかりました。下の結果を確認して、原稿を修正してください。" : "プレビューを作成できませんでした。時間をおいて作り直してください。"}</p>` : ""}${governanceSummaryHtml(proposal.governance_summary, publishedProposal?.governance_summary ?? null, proposal.state === "submitted")}${publicationsSummaryHtml(proposal.governance_summary)}${faqCurationSummaryHtml(proposal.governance_summary, publishedProposal?.governance_summary ?? null, proposal.state === "submitted")}${validationFeedback(proposal.validation_report)}<div class="review-actions">${can(site.role, "proposal.submit") ? `<a class="edit-link" href="/sites/${site.id}?proposal=${proposal.id}">原稿を開く →</a>` : ""}${ready ? `<button class="secondary" type="button" data-preview="${route}/proposals/${proposal.id}/preview" data-csrf="${token}">${icon("external")}プレビューを見る</button><a class="button secondary" href="/sites/${site.id}/preview-compare?proposal=${proposal.id}">Web / PDF / スライド並置</a><noscript><form method="post" action="${route}/proposals/${proposal.id}/preview" target="_blank" rel="noopener">${formCsrf(token)}<button>プレビューを見る</button></form></noscript>` : ""}${proposal.state === "submitted" && ready && !old && can(site.role, "proposal.approve") ? `<form method="post" action="${route}/proposals/${proposal.id}/approve">${hidden()}<input type="hidden" name="commit" value="${proposal.commit_id}"><input type="hidden" name="candidate" value="${proposal.candidate_digest}"><button>${icon("review")}公開する</button></form>` : proposal.state === "submitted" && ((old && ready) || proposal.build_status === "failed") && can(site.role, "proposal.submit") ? `<button type="button" data-rebuild="${route}/editor/rebuild" data-proposal="${proposal.id}" data-revision="${site.revision}" data-csrf="${token}">プレビューを作り直す</button>` : ""}</div>${proposal.state === "submitted" && ready && old ? '<p class="muted">公開するには、現在の環境でプレビューを作り直してください。</p>' : ""}<p class="status-message" data-status role="status" aria-live="polite"></p><details class="technical"><summary>技術的な詳細</summary><p>コミット：<code>${proposal.commit_id}</code></p>${proposal.candidate_digest ? `<p>成果物：<code>${proposal.candidate_digest}</code></p><p>${proposal.file_count}ファイル · ${proposal.total_bytes} bytes</p>` : ""}${proposal.build_error ? `<p>エラー：<code>${escape(proposal.build_error)}</code></p>` : ""}${proposal.draft_digest ? `<a href="/sites/${site.id}/proposals/${proposal.id}/draft">原稿の変更内容を見る</a>` : ""}</details></section>`;
  };
  const building = proposals.some((proposal) =>
    ["queued", "building"].includes(proposal.build_status ?? ""),
  );
  return `<div class="heading-row"><div><p class="eyebrow">PUBLISH</p><h1>確認・公開</h1><p>できあがりを確認して、公開しましょう。</p></div>${publication ? `<a class="button secondary" href="${escape(env.PUBLIC_ORIGIN)}/${site.id}/" target="_blank" rel="noopener noreferrer">公開サイトを見る ${icon("external")}</a>` : ""}</div><div class="steps"><span><b>1</b>原稿を書く</span><i></i><span><b>2</b>プレビューで確認</span><i></i><span><b>3</b>公開する</span></div><p class="section-label">公開前の変更 <small>${submitted.length}件</small></p>${submitted.length ? submitted.map(card).join("") : '<div class="surface empty"><h2>確認待ちの変更はありません</h2><p>記事を編集して保存すると、ここにプレビューが届きます。</p></div>'}${
    proposals.some((proposal) => proposal.state === "approved")
      ? `<p class="section-label">公開履歴</p>${proposals
          .filter((proposal) => proposal.state === "approved")
          .map(card)
          .join("")}`
      : ""
  }${building ? `<div data-building="${escape(proposals.map((proposal) => proposal.id + ":" + proposal.build_status).join(","))}" data-poll="${route}"></div>` : ""}`;
}
export type WebhookNotice = "ping_ok" | "ping_failed" | "retry_ok" | "retry_queued" | "retry_none";

const WEBHOOK_NOTICE_MESSAGES: Record<WebhookNotice, string> = {
  ping_ok: "テスト通知を送信しました（2xx 応答）。",
  ping_failed: "テスト通知の送信に失敗しました。送信先 URL や応答コードを確認してください。",
  retry_ok: "失敗した通知を再送しました（2xx 応答）。",
  retry_queued: "通知を再キューイングしました。",
  retry_none: "再送可能な失敗通知は見つかりませんでした。",
};

export function settingsPage(
  site: Site,
  members: { sub: string; role: Role }[],
  token: string,
  hidden: () => string,
  webhooks: WebhookPolicySummary[] = [],
  deliveries: WebhookDeliverySummary[] = [],
  webhookNotice?: WebhookNotice,
) {
  const route = `/api/sites/${site.id}`;
  const newPolicyId = crypto.randomUUID();
  const noticeMsg =
    webhookNotice && Object.hasOwn(WEBHOOK_NOTICE_MESSAGES, webhookNotice)
      ? WEBHOOK_NOTICE_MESSAGES[webhookNotice]
      : "";
  const webhookSection = `<section class="settings-section"><h2>公開通知（Webhook / WebSub）</h2><p>公開が承認されたとき、外部のデータカタログやハーベスターへ HTTPS で通知します。</p>${noticeMsg ? `<p class="status-message" role="status">${escape(noticeMsg)}</p>` : ""}${
    webhooks.length
      ? `<table class="settings-table"><thead><tr><th>送信先 URL</th><th>形式</th><th>状態</th><th>HMAC</th><th></th></tr></thead><tbody>${webhooks
          .map(
            (w) =>
              `<tr><td><code>${escape(w.endpoint_url)}</code></td><td><code>${escape(w.format)}</code></td><td>${w.enabled ? "有効" : "停止"}</td><td>${w.has_secret ? "設定済み" : "なし"}</td><td><form method="post" action="${route}/webhooks/ping">${formCsrf(token)}<input type="hidden" name="policyId" value="${escape(w.policy_id)}"><button class="secondary">テスト送信</button></form> <form method="post" action="${route}/webhooks/remove">${hidden()}<input type="hidden" name="policyId" value="${escape(w.policy_id)}"><button class="danger">削除</button></form></td></tr>`,
          )
          .join("")}</tbody></table>`
      : '<p class="muted">登録されている通知先はありません。</p>'
  }<h3>通知先を追加</h3><form class="settings-form" method="post" action="${route}/webhooks">${hidden()}<input type="hidden" name="policyId" value="${newPolicyId}"><input type="hidden" name="enabled" value="1"><label>送信先 URL（https://）<input name="endpointUrl" type="url" required placeholder="https://harvester.example/webhook"></label><label>形式<select name="format"><option value="webhook">Webhook (JSON + HMAC)</option><option value="websub">WebSub Hub (feed.xml)</option></select></label><label>HMAC シークレット（任意）<input name="secretHmac" type="password" autocomplete="new-password" maxlength="256"></label><button>保存</button></form>${
    deliveries.length
      ? `<details class="technical"><summary>最近の配信履歴（${deliveries.length}件）</summary><ul>${deliveries
          .map(
            (d) =>
              `<li><code>${escape(d.state)}</code> (${d.attempts}回) · ${escape(d.policy_id.slice(0, 8))}${d.error_code ? ` · <code>${escape(d.error_code)}</code>` : ""}${d.state === "failed" ? ` <form method="post" action="${route}/webhooks/retry">${formCsrf(token)}<input type="hidden" name="deliveryId" value="${escape(d.id)}"><button class="secondary">再送</button></form>` : ""}</li>`,
          )
          .join("")}</ul></details>`
      : ""
  }</section>`;
  return `<div class="heading-row"><div><p class="eyebrow">SETTINGS</p><h1>設定</h1><p>サイトへのアクセスと、接続情報を管理します。</p></div></div><section class="settings-section"><h2>メンバーと権限</h2><p>編集者は原稿を作成・編集でき、公開担当は確認した内容を公開できます。</p><table class="settings-table"><thead><tr><th>メンバー識別子</th><th>役割</th><th></th></tr></thead><tbody>${members.map((member) => `<tr><td><code>${escape(member.sub)}</code></td><td>${roleLabels[member.role]}</td><td><form method="post" action="${route}/members/remove">${hidden()}<input type="hidden" name="sub" value="${escape(member.sub)}"><button class="danger">削除</button></form></td></tr>`).join("")}</tbody></table><h3>メンバーを追加・変更</h3><form class="settings-form" method="post" action="${route}/members">${hidden()}<label>メンバー識別子<input name="sub" required maxlength="255" placeholder="Mikakiの識別子"></label><label>役割<select name="role">${ROLES.map((role) => `<option value="${role}">${roleLabels[role]}</option>`).join("")}</select></label><button>保存</button></form></section>${webhookSection}<section class="settings-section"><h2>原稿の接続先</h2><p>Artifacts上の原稿を読み込み、変更ごとにプレビューを作成します。</p><p><code>${escape(site.artifact_namespace)}/${escape(site.artifact_repository)}</code></p><details class="technical"><summary>コミットを指定して取り込む</summary><form class="settings-form" method="post" action="${route}/proposals">${hidden()}<label>対象コミット<input name="commit" required pattern="[0-9a-f]{40}" placeholder="40桁のコミットID"></label><label>変更内容<input name="message" required maxlength="1000"></label><button>取り込む</button></form></details></section>`;
}
