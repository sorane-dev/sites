import type { SoraneConfig } from "./config.ts";
import { configuredContactPage, externalContactUrl } from "../opendata/findability.ts";
import { escapeHtml } from "../render/render.ts";
import { isSafeUrl } from "../security/safe-url.ts";

export interface SiteFooterConfig {
  /** 公開する運営案内ページの dist 相対パス。 */
  readonly about_page?: string;
  /** 設定済みのサイト発行主体を運営者として表示する。 */
  readonly show_organization?: boolean;
  /** 設定済みの問い合わせ先をリンクする。 */
  readonly show_contact?: boolean;
}

function pageHref(path: string | undefined, rootPrefix: string): string | undefined {
  const href = path?.trim();
  if (!href || !isSafeUrl(href)) return undefined;
  return /^https?:\/\//i.test(href) ? href : rootPrefix + href.replace(/^(?:\.\/|\/)/, "");
}

function link(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}

export function renderSiteFooterInfo(
  site: SoraneConfig["site"],
  rootPrefix: string,
  lang: string,
): string {
  const footer = site.footer;
  if (!footer) return "";
  const japanese = lang.startsWith("ja");
  const org = footer.show_organization === true ? site.organization : undefined;
  const orgUrl =
    org?.url && /^https?:\/\//i.test(org.url) && isSafeUrl(org.url) ? org.url : undefined;
  const about = pageHref(footer.about_page, rootPrefix);
  const contact =
    footer.show_contact === true
      ? (pageHref(configuredContactPage(site.contact), rootPrefix) ??
        externalContactUrl(site.contact))
      : undefined;
  const operator = org?.name?.trim()
    ? `<p class="site-operator">${japanese ? "運営" : "Operated by"} ${orgUrl ? link(orgUrl, org.name) : escapeHtml(org.name)}</p>`
    : "";
  const links = [
    about ? link(about, japanese ? "このサイトについて" : "About this site") : "",
    contact ? link(contact, japanese ? "お問い合わせ" : "Contact") : "",
  ].filter(Boolean);
  if (!operator && links.length === 0) return "";
  const nav = links.length
    ? `<nav aria-label="${japanese ? "サイト情報" : "Site information"}">${links.join(" ")}</nav>`
    : "";
  return `<div class="site-footer-info">${operator}${nav}</div>\n`;
}
