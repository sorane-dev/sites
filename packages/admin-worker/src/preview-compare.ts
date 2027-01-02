import { escape } from "../vendor/mikaki/oidc.ts";
import {
  ARTIFACT_KIND_LABELS,
  type PublicationBundleArtifact,
  type PublicationRelease,
} from "./cms-publications.ts";
import type { Site } from "./store.ts";
import { icon } from "./ui.ts";

export interface ComparePreviewItem {
  readonly label: string;
  readonly kind: string;
  readonly format?: string;
  readonly url: string;
  readonly sha256?: string;
  readonly verified?: boolean;
  readonly pane: "web" | "companion";
}

/**
 * Resolve an artifact or landing href strictly against `baseOriginUrl` (either `PUBLIC_ORIGIN/<site>/`
 * or a ready candidate preview URL `PUBLIC_ORIGIN/preview/<proposal>/<token>/`).
 * Rejects any cross-origin URL so `frame-src ${env.PUBLIC_ORIGIN}` is never bypassed.
 */
export function resolveConstrainedPreviewUrl(
  publicOrigin: string,
  baseUrl: string,
  rawHref: string,
): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.includes("..") || /[\x00-\x1f\x7f]/.test(trimmed)) return null;
  try {
    const allowedOrigin = new URL(publicOrigin).origin;
    const base = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
    let resolved: URL;
    if (/^https?:\/\//i.test(trimmed)) {
      resolved = new URL(trimmed);
    } else if (trimmed.startsWith("/")) {
      resolved = new URL(trimmed.slice(1), base);
    } else {
      resolved = new URL(trimmed, base);
    }
    if (resolved.origin !== allowedOrigin || resolved.protocol !== "https:") return null;
    return resolved.href;
  } catch {
    return null;
  }
}

export function buildCompareItemsFromRelease(
  publicOrigin: string,
  baseUrl: string,
  release: PublicationRelease,
): ComparePreviewItem[] {
  const items: ComparePreviewItem[] = [];
  if (release.landing_path) {
    const landingRel = release.landing_path.replace(/^content\//, "").replace(/\.md$/, ".html");
    const url = resolveConstrainedPreviewUrl(publicOrigin, baseUrl, landingRel);
    if (url) {
      items.push({
        label: "ランディングページ (Web)",
        kind: "landing",
        format: "HTML",
        url,
        pane: "web",
      });
    }
  }
  for (const art of release.artifacts) {
    const url = resolveConstrainedPreviewUrl(publicOrigin, baseUrl, art.href);
    if (!url) continue;
    const isWeb = art.kind === "webpub";
    items.push({
      label: art.label,
      kind: ARTIFACT_KIND_LABELS[art.kind] ?? art.kind,
      format: art.format,
      url,
      sha256: art.sha256,
      verified: art.verified,
      pane: isWeb ? "web" : "companion",
    });
  }
  return items;
}

export function buildCompareItemsFromFrontmatter(
  publicOrigin: string,
  baseUrl: string,
  articlePath: string,
  pub: Record<string, unknown>,
): ComparePreviewItem[] {
  const items: ComparePreviewItem[] = [];
  const landingRel = articlePath.replace(/^content\//, "").replace(/\.md$/, ".html");
  const landingUrl = resolveConstrainedPreviewUrl(publicOrigin, baseUrl, landingRel);
  if (landingUrl) {
    items.push({
      label: "概要ランディング (Web)",
      kind: "HTML",
      format: "Web",
      url: landingUrl,
      pane: "web",
    });
  }
  const seen = new Set<string>(landingUrl ? [landingUrl] : []);
  const addLink = (
    label: string,
    href: string,
    format: string | undefined,
    pane: "web" | "companion",
  ) => {
    const url = resolveConstrainedPreviewUrl(publicOrigin, baseUrl, href);
    if (!url || seen.has(url)) return;
    seen.add(url);
    items.push({
      label,
      kind: format ?? (pane === "web" ? "WebPub" : "Edition"),
      format,
      url,
      pane,
    });
  };

  if (pub.primary_cta && typeof pub.primary_cta === "object" && !Array.isArray(pub.primary_cta)) {
    const cta = pub.primary_cta as Record<string, unknown>;
    if (typeof cta.label === "string" && typeof cta.href === "string") {
      addLink(cta.label, cta.href, typeof cta.format === "string" ? cta.format : "WebPub", "web");
    }
  }
  if (Array.isArray(pub.editions)) {
    for (const raw of pub.editions) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const ed = raw as Record<string, unknown>;
      if (typeof ed.title !== "string" || typeof ed.href !== "string") continue;
      const fmt = typeof ed.format === "string" ? ed.format : undefined;
      const isWeb =
        /webpub/i.test(fmt ?? "") || (/\.html?$/i.test(ed.href) && !/slides/i.test(ed.href));
      addLink(ed.title, ed.href, fmt, isWeb ? "web" : "companion");
    }
  }
  if (Array.isArray(pub.artifacts)) {
    for (const raw of pub.artifacts) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const a = raw as Record<string, unknown>;
      if (typeof a.label !== "string" || typeof a.href !== "string") continue;
      addLink(a.label, a.href, typeof a.format === "string" ? a.format : "Artifact", "companion");
    }
  }
  return items;
}

export function previewComparePage(opts: {
  readonly site: Site;
  readonly title: string;
  readonly subtitle?: string;
  readonly code?: string;
  readonly version?: string;
  readonly status?: string;
  readonly tlp?: string;
  readonly bundleDigest?: string;
  readonly isCandidatePreview: boolean;
  readonly backHref: string;
  readonly backLabel: string;
  readonly items: readonly ComparePreviewItem[];
}): string {
  const webItems = opts.items.filter((i) => i.pane === "web");
  const companionItems = opts.items.filter((i) => i.pane === "companion");
  const defaultWeb = webItems[0] ?? opts.items[0];
  const defaultCompanion = companionItems[0] ?? webItems[1] ?? opts.items[0];

  const badges: string[] = [];
  if (opts.code) badges.push(`<span class="pill">${escape(opts.code)}</span>`);
  if (opts.version) badges.push(`<span class="pill neutral">v${escape(opts.version)}</span>`);
  if (opts.status)
    badges.push(`<span class="pill pending">${escape(opts.status.toUpperCase())}</span>`);
  if (opts.tlp) badges.push(`<span class="pill neutral">TLP:${escape(opts.tlp)}</span>`);
  if (opts.isCandidatePreview) badges.push(`<span class="pill">変更案プレビュー</span>`);

  const renderSelectOptions = (list: readonly ComparePreviewItem[], selectedUrl?: string) =>
    list
      .map(
        (item) =>
          `<option value="${escape(item.url)}" data-sha="${escape(item.sha256 ?? "")}"${
            item.url === selectedUrl ? " selected" : ""
          }>${escape(item.label)}${item.format ? ` (${escape(item.format)})` : ""}</option>`,
      )
      .join("");

  const emptyState =
    `<section class="surface empty"><h2>プレビュー対象のエディションがありません</h2>` +
    `<p>出版物バンドルに WebPub / PDF / スライドの URL を登録するか、記事の <code>publication:</code> メタデータにエディションを設定してください。</p></section>`;

  const panesHtml =
    opts.items.length === 0
      ? emptyState
      : `<div class="compare-toolbar">` +
        `<div class="compare-viewport" role="group" aria-label="Web プレビュー幅">` +
        `<button type="button" class="secondary" data-viewport="desktop" aria-pressed="true">Desktop</button>` +
        `<button type="button" class="secondary" data-viewport="tablet" aria-pressed="false">Tablet (820px)</button>` +
        `<button type="button" class="secondary" data-viewport="mobile" aria-pressed="false">Mobile (390px)</button>` +
        `</div>` +
        (opts.bundleDigest
          ? `<div class="compare-digest">Bundle SHA-256: <code>${escape(opts.bundleDigest.slice(0, 16))}…</code></div>`
          : "") +
        `</div>` +
        `<div class="compare-grid">` +
        `<section class="compare-pane" data-compare-pane="web">` +
        `<div class="compare-pane-head">` +
        `<label class="compare-picker">左ペイン（Web 版）<select data-compare-select="web">${renderSelectOptions(
          webItems.length > 0 ? webItems : opts.items,
          defaultWeb?.url,
        )}</select></label>` +
        (defaultWeb
          ? `<a class="button secondary" data-compare-open="web" href="${escape(defaultWeb.url)}" target="_blank" rel="noopener noreferrer">別タブ ${icon("external")}</a>`
          : "") +
        `</div>` +
        `<div class="compare-frame-wrap" data-viewport-stage="desktop">` +
        `<iframe class="compare-frame" data-compare-frame="web" title="Web 版プレビュー" src="${escape(defaultWeb?.url ?? "about:blank")}" referrerpolicy="no-referrer"></iframe>` +
        `</div>` +
        `</section>` +
        `<section class="compare-pane" data-compare-pane="companion">` +
        `<div class="compare-pane-head">` +
        `<label class="compare-picker">右ペイン（PDF / スライド / 機械可読）<select data-compare-select="companion">${renderSelectOptions(
          companionItems.length > 0 ? companionItems : opts.items,
          defaultCompanion?.url,
        )}</select></label>` +
        (defaultCompanion
          ? `<a class="button secondary" data-compare-open="companion" href="${escape(defaultCompanion.url)}" target="_blank" rel="noopener noreferrer">別タブ ${icon("external")}</a>`
          : "") +
        `</div>` +
        `<div class="compare-frame-wrap">` +
        `<iframe class="compare-frame" data-compare-frame="companion" title="PDF・スライド並置プレビュー" src="${escape(defaultCompanion?.url ?? "about:blank")}" referrerpolicy="no-referrer"></iframe>` +
        `</div>` +
        `</section>` +
        `</div>` +
        `<section class="surface compare-matrix"><div class="surface-head"><h2>含まれるエディション・成果物一覧 <small>${opts.items.length}件</small></h2></div>` +
        `<table><thead><tr><th>名称</th><th>種別</th><th>SHA-256 検証</th><th>リンク</th></tr></thead><tbody>` +
        opts.items
          .map(
            (item) =>
              `<tr><td>${escape(item.label)}</td><td><code>${escape(item.format ?? item.kind)}</code></td>` +
              `<td>${item.sha256 ? `<code>${escape(item.sha256.slice(0, 16))}…</code>` : '<span class="muted">未登録</span>'}</td>` +
              `<td><a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">開く ${icon("external")}</a></td></tr>`,
          )
          .join("") +
        `</tbody></table></section>`;

  return (
    `<div class="compare-shell" data-compare-root>` +
    `<a class="back-link" href="${escape(opts.backHref)}">${icon("arrow")}${escape(opts.backLabel)}</a>` +
    `<div class="heading-row"><div><p class="eyebrow">MULTI-FORMAT PREVIEW</p><h1>${escape(opts.title)}</h1>` +
    `<p>${escape(opts.subtitle ?? "Web 版と PDF / スライド / 機械可読成果物を並置してレイアウト・整合性を確認できます。")}</p></div>` +
    `<div class="heading-actions">${badges.join("")}</div></div>` +
    `${panesHtml}` +
    `</div>`
  );
}

export function summarizeReleaseArtifacts(artifacts: readonly PublicationBundleArtifact[]): string {
  return artifacts
    .map(
      (a) => `<span class="pill neutral">${escape(ARTIFACT_KIND_LABELS[a.kind] ?? a.kind)}</span>`,
    )
    .join(" ");
}
