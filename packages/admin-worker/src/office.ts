import { extract } from "@sorane/okf/frontmatter";
import { patchFrontmatterActorEvent } from "@sorane/okf/frontmatter";
import { fail, escape, formCsrf, hash, now, random, type Session } from "../vendor/mikaki/oidc.ts";
import {
  assertSafeOfficeArchive,
  contentDraft,
  decodeOfficeBase64,
  OFFICE_EXT,
  type ContentChange,
} from "@sorane/ssg-worker/draft-input";
import type { ContentWorkspace } from "@sorane/ssg-worker/content-workspace";
import { icon } from "./ui.ts";
import type { Site } from "./store.ts";

type OfficeEnv = SoraneAdminEnv & {
  SORANE_DOCS_ORIGIN?: string;
  SORANE_DOCS_EXPECTED_VERSION?: string;
  SORANE_DOCS_HANDOFF_MODE?: string;
  SORANE_DOCS_EXPECTED_MANIFEST_SHA384?: string;
  SORANE_DOCS_EXPECTED_WASM_SHA256?: string;
  IBIS_OFFICE_ORIGIN?: string;
  IBIS_OFFICE_EXPECTED_VERSION?: string;
  IBIS_OFFICE_HANDOFF_MODE?: string;
  IBIS_OFFICE_EXPECTED_MANIFEST_SHA384?: string;
  IBIS_OFFICE_EXPECTED_WASM_SHA256?: string;
};

const TICKET_TTL_SECONDS = 60;
const TICKET_TOKEN = /^[0-9a-f-]{72}$/;
const SHA384_SRI = /^sha384-[A-Za-z0-9+/]{64}$/;
const SHA256_HEX = /^[0-9a-fA-F]{64}$/;
const SAFE_VERSION = /^[A-Za-z0-9._+-]{1,64}$/;

export function ibisOfficeOrigin(env: SoraneAdminEnv): string | null {
  const officeEnv = env as OfficeEnv;
  const raw = officeEnv.SORANE_DOCS_ORIGIN || officeEnv.IBIS_OFFICE_ORIGIN;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.origin !== raw || url.username || url.password) return null;
    if (url.origin === env.RP_ORIGIN) return null;
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

export const soraneDocsOrigin = ibisOfficeOrigin;

export function ibisOfficeExpectedVersion(env: SoraneAdminEnv): string | null {
  const officeEnv = env as OfficeEnv;
  const raw = (
    officeEnv.SORANE_DOCS_EXPECTED_VERSION ?? officeEnv.IBIS_OFFICE_EXPECTED_VERSION
  )?.trim();
  if (!raw || !SAFE_VERSION.test(raw)) return null;
  return raw;
}

export const soraneDocsExpectedVersion = ibisOfficeExpectedVersion;

export function ibisOfficeHandoffMode(env: SoraneAdminEnv): "url" | "channel" {
  const officeEnv = env as OfficeEnv;
  const raw = (officeEnv.SORANE_DOCS_HANDOFF_MODE ?? officeEnv.IBIS_OFFICE_HANDOFF_MODE)?.trim();
  return raw === "channel" ? "channel" : "url";
}

export const soraneDocsHandoffMode = ibisOfficeHandoffMode;

export function soraneDocsExpectedManifestSha384(env: SoraneAdminEnv): string | null {
  const officeEnv = env as OfficeEnv;
  const raw = (
    officeEnv.SORANE_DOCS_EXPECTED_MANIFEST_SHA384 ?? officeEnv.IBIS_OFFICE_EXPECTED_MANIFEST_SHA384
  )?.trim();
  if (!raw || !SHA384_SRI.test(raw)) return null;
  return raw;
}

export function soraneDocsExpectedWasmSha256(env: SoraneAdminEnv): string | null {
  const officeEnv = env as OfficeEnv;
  const raw = (
    officeEnv.SORANE_DOCS_EXPECTED_WASM_SHA256 ?? officeEnv.IBIS_OFFICE_EXPECTED_WASM_SHA256
  )?.trim();
  if (!raw || !SHA256_HEX.test(raw)) return null;
  return raw.toLowerCase();
}

export async function sha384Sri(data: BufferSource): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-384", data));
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return `sha384-${btoa(bin)}`;
}

export async function createOfficeBlobTicket(
  env: SoraneAdminEnv,
  session: Session,
  claims: { siteId: string; proposalId: string; path: string },
): Promise<string> {
  const token = random();
  const timestamp = now();
  const expiry = Math.min(
    timestamp + TICKET_TTL_SECONDS,
    session.lease_until,
    session.idle_expires_at,
    session.parent_expires_at,
  );
  if (expiry <= timestamp) fail(401, "session_expired");
  const inserted = await env.DB.withSession("first-primary")
    .prepare(
      `INSERT INTO office_blob_ticket(token_hash,session_hash,site_id,proposal_id,path,actor_sub,expires_at)
       SELECT ?,rs.token_hash,p.site_id,p.id,?,m.sub,? FROM proposal p
       JOIN site_member m ON m.site_id=p.site_id AND m.role IN ('owner','editor')
       JOIN rp_session rs ON rs.sub=m.sub
       WHERE p.id=? AND p.site_id=? AND m.sub=? AND rs.token_hash=?
       AND NOT EXISTS(SELECT 1 FROM proposal_redaction r WHERE r.proposal_id=p.id)
       AND rs.lease_until>? AND rs.idle_expires_at>? AND rs.parent_expires_at>?`,
    )
    .bind(
      await hash(token),
      claims.path,
      expiry,
      claims.proposalId,
      claims.siteId,
      session.sub,
      session.token_hash,
      timestamp,
      timestamp,
      timestamp,
    )
    .run();
  if (inserted.meta.changes !== 1) fail(403, "permission_denied");
  return token;
}

export async function verifyOfficeBlobTicket(
  env: SoraneAdminEnv,
  token: string,
  expectedSiteId: string,
): Promise<{ siteId: string; proposalId: string; path: string }> {
  if (!TICKET_TOKEN.test(token)) fail(403, "invalid_office_token");
  const timestamp = now();
  const row = await env.DB.withSession("first-primary")
    .prepare(
      `SELECT t.site_id,t.proposal_id,t.path FROM office_blob_ticket t
       JOIN rp_session rs ON rs.token_hash=t.session_hash AND rs.sub=t.actor_sub
       JOIN site_member m ON m.site_id=t.site_id AND m.sub=t.actor_sub AND m.role IN ('owner','editor')
       WHERE t.token_hash=? AND t.site_id=? AND t.expires_at>?
       AND rs.lease_until>? AND rs.idle_expires_at>? AND rs.parent_expires_at>?`,
    )
    .bind(await hash(token), expectedSiteId, timestamp, timestamp, timestamp, timestamp)
    .first<{ site_id: string; proposal_id: string; path: string }>();
  if (!row) fail(403, "invalid_office_token");
  return { siteId: row.site_id, proposalId: row.proposal_id, path: row.path };
}

export async function fetchOfficeFile(
  env: SoraneAdminEnv,
  siteId: string,
  proposalId: string,
  path: string,
): Promise<Response> {
  if (!env.CONTENT_SOURCE) fail(503, "source_unavailable");
  const response = await env.CONTENT_SOURCE.fetch(
    `https://content.internal/?${new URLSearchParams({ site: siteId, proposal: proposalId, file: path })}`,
  );
  if (response.status === 404) fail(404, "article_not_found");
  if (!response.ok) fail(503, "source_unavailable");
  return response;
}

function decodeMarkdownBase64(base64: string): { text: string; bytes: Uint8Array } {
  if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error("invalid_editor_content");
  }
  const bin = atob(base64);
  if (bin.length > 65536) throw new Error("invalid_editor_content");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  if (text.includes("\0")) throw new Error("invalid_editor_content");
  return { text, bytes };
}

async function sha256Hex(data: BufferSource): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function finalizeOfficeDraft(
  source: ContentWorkspace,
  path: string,
  name: string,
  before: string | null,
  digest: string,
  change: ContentChange,
) {
  const changes = new Map<string, ContentChange>(source.changes.map((c) => [c.path, c]));
  if (digest === before) changes.delete(path);
  else changes.set(path, change);
  if (!changes.size) fail(400, "no_content_changes");
  try {
    return {
      draft: contentDraft({
        schema: 1,
        repository: source.repositoryId,
        changes: [...changes.values()],
      }),
      message: `${name}を更新`,
    };
  } catch {
    fail(400, "invalid_editor_content");
  }
}

async function verifyOptionalOutputSha384(rawBytes: Uint8Array, claimed: unknown): Promise<void> {
  if (claimed === undefined || claimed === null || claimed === "") return;
  if (typeof claimed !== "string" || !SHA384_SRI.test(claimed)) {
    fail(400, "invalid_editor_content");
  }
  const actual = await sha384Sri(rawBytes as BufferSource);
  if (actual !== claimed) {
    fail(400, "invalid_editor_content");
  }
}

export async function officeDraft(
  source: ContentWorkspace,
  value: Record<string, unknown>,
  opts?: { actor?: string },
) {
  const isMd = typeof value.path === "string" && value.path.endsWith(".md");
  const isOffice = typeof value.path === "string" && OFFICE_EXT.test(value.path);
  if (
    typeof value.path !== "string" ||
    (!isOffice && !isMd) ||
    typeof value.base64 !== "string" ||
    typeof value.operationId !== "string"
  ) {
    fail(400, "invalid_editor_content");
  }
  const name = value.path.slice(value.path.lastIndexOf("/") + 1);
  if (isMd) {
    const existing = source.articles.find((file) => file.path === value.path);
    if (!existing) fail(404, "article_not_found");
    let text: string;
    let rawBytes: Uint8Array;
    try {
      const decodedMd = decodeMarkdownBase64(value.base64);
      text = decodedMd.text;
      rawBytes = decodedMd.bytes;
    } catch {
      fail(400, "invalid_editor_content");
    }
    await verifyOptionalOutputSha384(rawBytes, value.outputSha384);
    if (opts?.actor) {
      const parts = extract(text);
      if (parts.frontmatter !== null) {
        const patched = patchFrontmatterActorEvent(parts.frontmatter, "generated", {
          by: opts.actor,
          at: new Date().toISOString(),
        });
        if (patched !== null) {
          text = `---\n${patched.trimEnd()}\n---\n${parts.body}`;
        }
      }
    }
    const digest = await sha256Hex(new TextEncoder().encode(text));
    return finalizeOfficeDraft(source, value.path, name, existing.before, digest, {
      path: value.path,
      before: existing.before,
      text,
    });
  }
  const existing = source.officeFiles?.find((file) => file.path === value.path);
  if (!existing) fail(404, "article_not_found");
  let decoded: Uint8Array;
  try {
    decoded = decodeOfficeBase64(value.base64);
    await assertSafeOfficeArchive(decoded);
  } catch {
    fail(400, "invalid_editor_content");
  }
  await verifyOptionalOutputSha384(decoded, value.outputSha384);
  const digest = await sha256Hex(decoded as BufferSource);
  return finalizeOfficeDraft(source, value.path, name, existing.before, digest, {
    path: value.path,
    before: existing.before,
    text: null,
    base64: value.base64,
  });
}

export function officeEditorPage(
  site: Site,
  source: ContentWorkspace,
  path: string,
  ibisOrigin: string,
  blobUrl: string,
  token: string,
  operationId: string,
  opts?: {
    readonly handoffMode?: "url" | "channel";
    readonly expectedVersion?: string | null;
    readonly expectedManifestSha384?: string | null;
    readonly expectedWasmSha256?: string | null;
  },
): string {
  const isMd = path.endsWith(".md");
  const file = isMd
    ? source.articles.find((entry) => entry.path === path)
    : source.officeFiles?.find((entry) => entry.path === path);
  if (!file) fail(404, "article_not_found");
  const route = `/sites/${site.id}`;
  const fileName = file.path.slice(file.path.lastIndexOf("/") + 1);
  const handoffMode = opts?.handoffMode ?? "url";
  const expectedVersion = opts?.expectedVersion ?? null;
  const expectedManifestSha384 = opts?.expectedManifestSha384 ?? null;
  const expectedWasmSha256 = opts?.expectedWasmSha256 ?? null;
  const iframeSrc =
    handoffMode === "channel"
      ? `${ibisOrigin}/editor.html?${new URLSearchParams({
          host: "1",
          download: "1",
          close: "1",
          origin: new URL(blobUrl).origin,
        })}`
      : `${ibisOrigin}/editor.html?${new URLSearchParams({
          download: "1",
          close: "1",
          origin: new URL(blobUrl).origin,
          open: blobUrl,
        })}`;
  return `<a class="back-link" href="${route}">${icon("arrow")}記事・文書一覧に戻る</a>
<div class="heading-row"><div><h1>${escape(fileName)}</h1><p>soraneDocs / ibisOffice で編集し、右上の保存（ダウンロード）ボタンから変更案に保存できます。</p></div><span class="pill neutral">${isMd ? "Markdown" : "Office"}</span></div>
<div class="steps"><span><b>1</b>文書を編集</span><i></i><span><b>2</b>プレビューで確認</span><i></i><span><b>3</b>公開する</span></div>
<div class="office-shell" data-office-editor data-ibis-origin="${escape(ibisOrigin)}" data-handoff-mode="${handoffMode}"${handoffMode === "channel" ? ` data-blob-url="${escape(blobUrl)}"` : ""}${expectedVersion ? ` data-ibis-expected-version="${escape(expectedVersion)}"` : ""}${expectedManifestSha384 ? ` data-expected-manifest-sha384="${escape(expectedManifestSha384)}"` : ""}${expectedWasmSha256 ? ` data-expected-wasm-sha256="${escape(expectedWasmSha256)}"` : ""} data-action="/api/sites/${site.id}/office" data-review="${route}?view=review" data-back="${route}" data-operation-id="${escape(operationId)}" data-revision="${site.revision}" data-proposal-id="${escape(source.proposalId)}" data-path="${escape(file.path)}" data-file-name="${escape(fileName)}">
  ${formCsrf(token)}
  <p class="status-message" data-office-status role="status" aria-live="polite"></p>
  <iframe class="office-frame" title="${escape(fileName)} — soraneDocs / ibisOffice" src="${escape(iframeSrc)}" sandbox="allow-scripts allow-same-origin allow-downloads" allow="clipboard-write"></iframe>
</div>`;
}
