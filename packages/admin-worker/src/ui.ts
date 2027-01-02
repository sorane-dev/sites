import { escape, formCsrf } from "../vendor/mikaki/oidc.ts";
import type { Role, Site } from "./store.ts";
export { CSS, SCRIPT } from "./ui-assets.ts";

export const roleLabels: Record<Role, string> = {
  owner: "管理者",
  editor: "編集者",
  publisher: "公開担当",
  viewer: "閲覧者",
};

const ICONS: Record<string, string> = {
  articles: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>',
  review: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/>',
  settings:
    '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor" stroke="none"/><circle cx="15" cy="17" r="3" fill="currentColor" stroke="none"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M10 4H4v16h16v-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="m14 6-6 6 6 6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 6 9 7 9-7"/>',
  cms: '<path d="M3 5h18M3 10h18M3 15h12M3 20h9"/>',
};

export const icon = (name: string): string =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ""}</svg>`;

export function shell(
  site: Site,
  view: string,
  body: string,
  token: string,
  publicOrigin: string,
  pending = 0,
  inquiriesOnly = false,
): string {
  const route = `/sites/${site.id}`;
  const links = inquiriesOnly
    ? []
    : [
        ["articles", "記事"],
        ["cms", "ニュース・情報源"],
        ["review", "確認・公開"],
        ...(site.role === "owner" ? [["settings", "設定"]] : []),
      ];
  const publicationUrl = inquiriesOnly ? `${publicOrigin}/` : `${publicOrigin}/${site.id}/`;
  const navLinks = links
    .map(
      ([id, label]) =>
        `<a href="${route}${id === "articles" ? "" : `?view=${id}`}"${view === id ? ' aria-current="page"' : ""}>${icon(id!)}<span>${label}</span>${id === "review" && pending ? `<span class="nav-count">${pending}</span>` : ""}</a>`,
    )
    .join("");
  const inquiryLink =
    site.role === "owner"
      ? `<a href="${route}/inquiries"${view === "inquiries" ? ' aria-current="page"' : ""}>${icon("mail")}<span>問い合わせ</span></a>`
      : "";
  return (
    `<div class="app-shell"><aside class="sidebar">` +
    `<a class="brand" href="/" aria-label="sorane サイト一覧"><span class="brand-mark">s</span>sorane<span class="brand-dot">.</span></a>` +
    `<a class="site-switch" href="/"><span class="site-avatar">${escape(site.title.slice(0, 1))}</span><span>${escape(site.title)}<small>サイトを切り替え</small></span><span class="chevron">⌄</span></a>` +
    `<nav aria-label="サイト管理">${navLinks}${inquiryLink}</nav>` +
    `<div class="sidebar-foot"><span class="user-avatar">${roleLabels[site.role].slice(0, 1)}</span><span>${roleLabels[site.role]}<small>Mikakiで認証</small></span><form method="post" action="/logout">${formCsrf(token)}<button class="logout" aria-label="ログアウト" title="ログアウト">↪</button></form></div>` +
    `</aside><div class="workspace"><header class="topbar"><span>${escape(site.title)}</span><a class="public-link" href="${escape(publicationUrl)}" target="_blank" rel="noopener noreferrer">サイトを見る ${icon("external")}</a></header>` +
    `<main id="main-content">${body}</main><footer class="workspace-foot">sorane <span>あなたの言葉を、ウェブへ。</span></footer></div></div>`
  );
}
