import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SoraneConfig } from "../config/config.ts";
import { configuredContactPage, type ContactFormTransport } from "../opendata/findability.ts";
import type { LoadedSiteSendBundle, SoraneSendRelayEndpoint } from "./sorane-send.ts";
import { escapeHtml as escape } from "../security/html-escape.ts";

import { CONTACT_LIMITS, CONTACT_RETENTION_SECONDS } from "./contact-limits.ts";
export { CONTACT_LIMITS, CONTACT_RETENTION_SECONDS };
export const CONTACT_SEND_DEFAULT_NOTICE =
  "入力内容はブラウザ内で耐量子暗号 (X-Wing / ML-DSA-65) により暗号化され、運営組織の soraneSend 窓口へ直接送信されます。Web サイト側のサーバーに平文は保存されません。";
export const CONTACT_SEND_MAX_ATTACHMENT_KIB = 512;
const CONTACT_SEND_ACCEPT_ATTR = ".xml,.xtx,.xbrl,.zip,.pdf,.md,.txt,.csv,.json";

export interface ResolvedNativeContact {
  readonly transport: "native";
  readonly page: string;
  readonly endpoint: string;
  readonly notice: string;
}

export interface ResolvedSoraneSendContactTarget {
  readonly domain: string;
  readonly keyHash: string;
  readonly did: string;
  readonly relayUrl: string;
  readonly relayOrigin: string;
  readonly relayOrigins: readonly string[];
  readonly department?: string;
  readonly departmentDisplayName?: string;
  readonly allowAttachments: boolean;
}

export interface ResolvedSoraneSendContact {
  readonly transport: "sorane-send";
  readonly page: string;
  readonly endpoint: string;
  readonly notice: string;
  readonly send: ResolvedSoraneSendContactTarget;
}

export type ResolvedContact = ResolvedNativeContact | ResolvedSoraneSendContact;

function selectRelaysForContact(
  relays: readonly SoraneSendRelayEndpoint[] | undefined,
  allowLocalHttp: boolean,
): { primaryUrl: string; primaryOrigin: string; origins: string[] } {
  if (!relays || relays.length === 0) {
    throw new Error("contact_send_missing_relay");
  }
  const sorted = [...relays].sort((a, b) => a.priority - b.priority);
  const origins: string[] = [];
  const seen = new Set<string>();
  let primaryUrl = "";
  let primaryOrigin = "";
  for (const r of sorted) {
    let parsed: URL;
    try {
      parsed = new URL(r.url);
    } catch {
      throw new Error("contact_send_invalid_relay_url");
    }
    const isLocalHttp =
      allowLocalHttp &&
      parsed.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.username || parsed.password || (parsed.protocol !== "https:" && !isLocalHttp)) {
      throw new Error("contact_send_invalid_relay_url");
    }
    if (!primaryUrl) {
      primaryUrl = parsed.href;
      primaryOrigin = parsed.origin;
    }
    if (!seen.has(parsed.origin)) {
      seen.add(parsed.origin);
      origins.push(parsed.origin);
    }
  }
  return { primaryUrl, primaryOrigin, origins };
}

export function resolveContact(
  config: Pick<SoraneConfig, "site">,
  siteSend?: LoadedSiteSendBundle,
): ResolvedContact | undefined {
  const form = config.site.contact?.form;
  if (form?.enabled !== true) return undefined;
  const rawTransport = form.transport ?? "native";
  if (rawTransport !== "native" && rawTransport !== "sorane-send") {
    throw new Error(`invalid_contact_transport: ${String(rawTransport)}`);
  }
  const transport: ContactFormTransport = rawTransport;
  const page = configuredContactPage(config.site.contact);
  if (!page || !/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.html$/.test(page))
    throw new Error("invalid_contact_page");
  let base: URL;
  try {
    base = new URL(config.site.base_url);
  } catch {
    throw new Error("invalid_contact_base_url");
  }
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname)))
  )
    throw new Error("invalid_contact_base_url");
  base.pathname = base.pathname.replace(/\/?$/, "/");
  const defaultNotice =
    transport === "sorane-send"
      ? CONTACT_SEND_DEFAULT_NOTICE
      : "入力内容は問い合わせへの対応に使用し、受付から30日後に削除します。メール通知は行いません。";
  const notice = form.privacy_notice ?? defaultNotice;
  if (typeof notice !== "string" || !notice.trim() || notice.length > 2000)
    throw new Error("invalid_contact_privacy_notice");

  if (transport === "native") {
    return { transport: "native", page, endpoint: new URL("_contact", base).pathname, notice };
  }

  if (!siteSend?.enabled || !siteSend.descriptor) {
    throw new Error("contact_send_requires_site_send");
  }
  const descriptor = siteSend.descriptor;
  let targetKeyHash = descriptor.key_hash;
  let targetDid = descriptor.did;
  let targetRelays = descriptor.relays;
  let department: string | undefined;
  let departmentDisplayName: string | undefined;

  if (form.department !== undefined) {
    if (typeof form.department !== "string" || !form.department.trim()) {
      throw new Error("invalid_contact_send_department");
    }
    const requestedDept = form.department.trim();
    const match = descriptor.departments?.find((d) => d.department === requestedDept);
    if (!match) {
      throw new Error(`contact_send_unknown_department: ${requestedDept}`);
    }
    department = match.department;
    departmentDisplayName = match.display_name;
    targetKeyHash = match.key_hash;
    targetDid = match.did ?? descriptor.did;
    targetRelays = match.relays && match.relays.length > 0 ? match.relays : descriptor.relays;
  }

  const allowLocalHttp =
    base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname);
  const { primaryUrl, primaryOrigin, origins } = selectRelaysForContact(
    targetRelays,
    allowLocalHttp,
  );

  return {
    transport: "sorane-send",
    page,
    endpoint: primaryUrl,
    notice,
    send: {
      domain: base.hostname,
      keyHash: targetKeyHash,
      did: targetDid,
      relayUrl: primaryUrl,
      relayOrigin: primaryOrigin,
      relayOrigins: origins,
      ...(department ? { department } : {}),
      ...(departmentDisplayName ? { departmentDisplayName } : {}),
      allowAttachments: form.allow_attachments === true,
    },
  };
}

let cachedContactSendBundle: { script: string; fileName: string } | undefined;

/**
 * Lazily load the prebuilt CSP-strict `soraneSend` browser contact bundle from
 * `packages/core/assets/sorane-send-contact/contact-send.mjs` and compute its content hash.
 */
export function loadContactSendScript(): { script: string; fileName: string } {
  if (cachedContactSendBundle) return cachedContactSendBundle;
  const bundlePath = fileURLToPath(
    new URL("../../assets/sorane-send-contact/contact-send.mjs", import.meta.url).href,
  );
  if (!existsSync(bundlePath)) {
    throw new Error(`contact_send_bundle_not_found: ${bundlePath}`);
  }
  const script = readFileSync(bundlePath, "utf8");
  const hash = createHash("sha256").update(script, "utf8").digest("hex").slice(0, 16);
  cachedContactSendBundle = { script, fileName: `contact-send-${hash}.mjs` };
  return cachedContactSendBundle;
}

// Keep the retry key in this document only. No personal information is persisted
// to localStorage, placed in URLs, or sent by WebMCP's draft preparation tool.
export const CONTACT_SCRIPT = `
for (const form of document.querySelectorAll('form[data-sorane-contact]')) {
  const key = form.elements.namedItem('request_id');
  key.value = crypto.randomUUID();
  const status = form.querySelector('[data-sorane-contact-status]');
  const button = form.querySelector('button[type="submit"]');
  if (location.pathname.startsWith('/preview/')) {
    button.disabled = true; status.textContent = 'プレビューでは問い合わせを送信できません。';
    form.addEventListener('submit', (event) => event.preventDefault());
    continue;
  }
  let pending = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    pending = true; button.disabled = true;
    status.textContent = '送信しています…';
    try {
      const response = await fetch(form.action, { method: 'POST', credentials: 'omit',
        headers: { 'Accept': 'application/json' }, body: new URLSearchParams(new FormData(form)) });
      const result = await response.json();
      if (!response.ok) {
        status.textContent = response.status === 429 ? '送信回数の上限に達しました。時間をおいて再度お試しください。' :
          response.status === 409 ? '送信内容が変わっています。新しい問い合わせとしてもう一度送信してください。' :
          response.status === 400 ? '入力内容と同意を確認してください。' : '受付できませんでした。入力内容は残っています。もう一度お試しください。';
        if (response.status === 409) key.value = crypto.randomUUID();
        return;
      }
      form.reset(); key.value = crypto.randomUUID();
      const draftStatus = form.querySelector('[data-webmcp-contact-status]');
      if (draftStatus) draftStatus.textContent = '';
      status.textContent = '問い合わせを受け付けました。受付番号：' + result.receipt;
    } catch {
      status.textContent = '通信を確認できませんでした。入力内容は残っています。もう一度送信すると同じ受付番号で確認できます。';
    } finally { pending = false; button.disabled = false; }
  });
}
`;
export const CONTACT_SCRIPT_FILE = `contact-${createHash("sha256").update(CONTACT_SCRIPT).digest("hex").slice(0, 16)}.js`;
export const CONTACT_CSS = `
.sorane-contact input:not([type="checkbox"]):not([type="hidden"]),.sorane-contact textarea {
  box-sizing:border-box;display:block;width:100%;max-width:100%;padding:.65rem;
  border:1px solid var(--border,#d8d8db);border-radius:.25rem;font:inherit;
}
.sorane-contact input[type="file"]{padding:.45rem}
.sorane-contact textarea{min-height:10rem;resize:vertical}
.sorane-contact button{min-height:44px;padding:.65rem 1rem;border:1px solid var(--link,#0017c1);
  border-radius:.25rem;color:white;background:var(--link,#0017c1);font:inherit;cursor:pointer}
.sorane-contact button:disabled{opacity:.65;cursor:default}
.sorane-contact :is(input,textarea,button):focus-visible{outline:2px solid var(--focus-ring,#0017c1);outline-offset:2px}
.sorane-contact [data-sorane-contact-status]{overflow-wrap:anywhere}
.sorane-contact [data-sorane-contact-receipt]{margin-top:.75rem}
`;
export const CONTACT_CSS_FILE = `contact-${createHash("sha256").update(CONTACT_CSS).digest("hex").slice(0, 16)}.css`;
export function contactStyleHead(rootPrefix: string) {
  return `<link rel="stylesheet" href="${escape(rootPrefix)}assets/${CONTACT_CSS_FILE}">`;
}

export function renderContactForm(
  contact: ResolvedContact,
  rootPrefix: string,
  opts?: { readonly verifierHref?: string },
): string {
  if (contact.transport === "sorane-send") {
    const { fileName } = loadContactSendScript();
    const target = contact.send;
    const deptAttr = target.department
      ? ` data-send-department="${escape(target.department)}"`
      : "";
    const recipientNote = target.department
      ? `送信先窓口：${escape(target.departmentDisplayName ?? target.department)}（<code>${escape(target.department)}</code> / soraneSend 耐量子 E2EE）`
      : "送信先：組織代表窓口（soraneSend 耐量子 E2EE）";
    const attachmentField = target.allowAttachments
      ? `\n<p><label>添付ファイル（任意・最大 ${CONTACT_SEND_MAX_ATTACHMENT_KIB} KiB・ブラウザ内で暗号化）<br><input name="attachment" type="file" accept="${CONTACT_SEND_ACCEPT_ATTR}"></label></p>`
      : "";
    const verifierHint = opts?.verifierHref
      ? `\n<p>取得した L1 受付証明 JSON は <a href="${escape(opts.verifierHref)}">受領証オフライン検証ページ</a> で署名検証・送達証明書出力ができます。</p>`
      : "";
    return `<section class="sorane-contact"><h2>問い合わせ</h2>
<p>${recipientNote}</p>
<form data-sorane-contact data-sorane-contact-transport="sorane-send" data-webmcp-contact data-send-domain="${escape(target.domain)}" data-send-key-hash="${escape(target.keyHash)}" data-send-did="${escape(target.did)}" data-send-relay="${escape(target.relayUrl)}"${deptAttr} method="post" action="#" accept-charset="UTF-8">
<p><label>お名前（任意）<br><input name="name" autocomplete="name" maxlength="${CONTACT_LIMITS.name}"></label></p>
<p><label>返信先メールアドレス<br><input name="email" type="email" autocomplete="email" required maxlength="${CONTACT_LIMITS.email}"></label></p>
<p><label>件名<br><input name="subject" required maxlength="${CONTACT_LIMITS.subject}"></label></p>
<p><label>お問い合わせ内容<br><textarea name="body" rows="8" cols="40" required maxlength="${CONTACT_LIMITS.body}"></textarea></label></p>${attachmentField}
<p>${escape(contact.notice)}</p>
<p><label><input type="checkbox" name="consent" value="yes" required>上記の個人情報の取り扱いに同意します</label></p>
<div hidden aria-hidden="true"><label>この欄は空欄にしてください<input name="website" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="request_id" value="">
<button type="submit">暗号化して問い合わせを送信</button>
<p data-sorane-contact-status role="status" aria-live="polite" aria-atomic="true"></p>
<div data-sorane-contact-receipt></div>${verifierHint}
</form><script type="module" src="${escape(rootPrefix)}assets/${fileName}"></script></section>`;
  }

  return `<section class="sorane-contact"><h2>問い合わせ</h2>
<form data-sorane-contact data-webmcp-contact method="post" action="${escape(contact.endpoint)}" accept-charset="UTF-8">
<p><label>お名前（任意）<br><input name="name" autocomplete="name" maxlength="${CONTACT_LIMITS.name}"></label></p>
<p><label>返信先メールアドレス<br><input name="email" type="email" autocomplete="email" required maxlength="${CONTACT_LIMITS.email}"></label></p>
<p><label>件名<br><input name="subject" required maxlength="${CONTACT_LIMITS.subject}"></label></p>
<p><label>お問い合わせ内容<br><textarea name="body" rows="8" cols="40" required maxlength="${CONTACT_LIMITS.body}"></textarea></label></p>
<p>${escape(contact.notice)}</p>
<p><label><input type="checkbox" name="consent" value="yes" required>上記の個人情報の取り扱いに同意します</label></p>
<div hidden aria-hidden="true"><label>この欄は空欄にしてください<input name="website" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="request_id" value="">
<button type="submit">問い合わせを送信</button>
<p data-sorane-contact-status role="status" aria-live="polite" aria-atomic="true"></p>
</form><script src="${escape(rootPrefix)}assets/${CONTACT_SCRIPT_FILE}" defer></script></section>`;
}
