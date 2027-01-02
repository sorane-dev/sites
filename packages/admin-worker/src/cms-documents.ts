import { fail, now, type Session } from "../vendor/mikaki/oidc.ts";
import { cmsActor, cmsAuthority } from "./cms-collect.ts";
import { calendarDate, webUrl } from "./cms-feed.ts";
import { ensureResourceUrls, identifyResource } from "./cms-resources.ts";
import type { Site } from "./store.ts";

export const documentKinds = ["標準", "移行ガイド", "実装資料", "方針"] as const;
export const documentStates = ["現行", "公開草案", "後継版あり"] as const;

interface Document {
  id: string;
  title: string;
  publisher: string;
  url: string;
  version: string;
  kind: (typeof documentKinds)[number];
  state: (typeof documentStates)[number];
  document_date: string | null;
  checked_on: string;
  description: string;
  resource_id?: string;
}

export async function cmsPolicy(env: SoraneAdminEnv, siteId: string) {
  return await env.DB.withSession("first-primary")
    .prepare("SELECT news_since FROM cms_policy WHERE site_id=?")
    .bind(siteId)
    .first<string>("news_since");
}

export async function setNewsSince(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  since: unknown,
) {
  if (site.role !== "owner") fail(403, "permission_denied");
  if (since !== "" && !calendarDate(since)) fail(400, "invalid_news_date");
  const db = env.DB.withSession("first-primary");
  const value = since || null;
  const guard = `(SELECT news_since FROM cms_policy WHERE site_id=?) IS NOT ? AND ${cmsAuthority}`;
  const predicate = [site.id, value, ...cmsActor(site, session, "owner")];
  const [, , result] = await db.batch([
    db
      .prepare(`UPDATE cms_run SET outcome='failed',finished_at=?,error='policy_changed'
      WHERE outcome='running' AND source_id IN (SELECT id FROM cms_source WHERE site_id=?) AND ${guard}`)
      .bind(now(), site.id, ...predicate),
    db
      .prepare(`UPDATE cms_source SET next_at=0,etag=NULL,last_modified=NULL,lease_id=NULL,lease_until=0
      WHERE site_id=? AND ${guard}`)
      .bind(site.id, ...predicate),
    db
      .prepare(`
      INSERT INTO cms_policy(site_id,news_since) SELECT ?,? WHERE ${cmsAuthority}
      ON CONFLICT(site_id) DO UPDATE SET news_since=excluded.news_since
    `)
      .bind(site.id, value, ...cmsActor(site, session, "owner")),
  ]);
  if (result.meta.changes !== 1) fail(409, "site_or_authority_changed");
}

export async function cmsDocuments(env: SoraneAdminEnv, siteId: string) {
  return (
    await env.DB.withSession("first-primary")
      .prepare(`
    SELECT d.id,d.title,d.publisher,d.url,d.version,d.kind,d.state,d.document_date,d.checked_on,d.description,m.resource_id
    FROM cms_document d JOIN cms_resource_document m ON m.site_id=d.site_id AND m.document_id=d.id
    WHERE d.site_id=? ORDER BY d.publisher,d.title,d.id
  `)
      .bind(siteId)
      .all<Document>()
  ).results;
}

function stringField(value: unknown, max: number): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    /[\x00-\x1f\x7f]/.test(value)
  )
    fail(400, "invalid_cms_document");
  return value.trim();
}

export async function saveDocuments(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  values: unknown,
) {
  if (site.role !== "owner") fail(403, "permission_denied");
  if (!Array.isArray(values) || !values.length || values.length > 40)
    fail(400, "invalid_cms_document");
  const documents: Document[] = values.map((value) => {
    if (!value || typeof value !== "object") fail(400, "invalid_cms_document");
    const id = stringField(value.id, 100),
      title = stringField(value.title, 300),
      publisher = stringField(value.publisher, 180);
    const url = webUrl(stringField(value.url, 2048)),
      version = stringField(value.version, 120);
    const { kind, state, checked_on, document_date } = value;
    if (
      !/^[a-z0-9][a-z0-9_-]*$/.test(id) ||
      !url ||
      !documentKinds.includes(kind) ||
      !documentStates.includes(state) ||
      !calendarDate(checked_on) ||
      (document_date && !calendarDate(document_date))
    )
      fail(400, "invalid_cms_document");
    return {
      id,
      title,
      publisher,
      url: url.href,
      version,
      kind,
      state,
      checked_on,
      document_date: document_date || null,
      description: stringField(value.description, 600),
    };
  });
  if (
    new Set(documents.map((doc) => doc.id)).size !== documents.length ||
    new Set(documents.map((doc) => doc.url)).size !== documents.length
  )
    fail(400, "invalid_cms_document");
  const rows = await Promise.all(
    documents.map(async (doc) => ({ ...doc, ...(await identifyResource(site.id, doc.url)) })),
  );
  const payload = JSON.stringify(rows);
  const db = env.DB.withSession("first-primary");
  const authority = cmsActor(site, session, "owner");
  const capacity = `(SELECT count(*) FROM cms_document WHERE site_id=?) +
      (SELECT count(*) FROM json_each(?) i WHERE NOT EXISTS(
        SELECT 1 FROM cms_document WHERE site_id=? AND id=i.value->>'id'
      )) <= 150`;
  const guard = `${cmsAuthority} AND ${capacity}`;
  const permit = [...authority, site.id, payload, site.id];
  const siteDocs = `FROM json_each(?) e JOIN cms_document d ON d.site_id=? AND d.id=e.value->>'id'`;
  const ts = now();
  let result: D1Result;
  try {
    [result] = await db.batch([
      db
        .prepare(`
        INSERT INTO cms_document(id,site_id,title,publisher,url,version,kind,state,document_date,checked_on,description,edited_by)
        SELECT value->>'id',?,value->>'title',value->>'publisher',value->>'url',value->>'version',value->>'kind',value->>'state',
          value->>'document_date',value->>'checked_on',value->>'description',?
        FROM json_each(?) WHERE ${guard}
        ON CONFLICT(site_id,id) DO UPDATE SET title=excluded.title,publisher=excluded.publisher,url=excluded.url,
          version=excluded.version,kind=excluded.kind,state=excluded.state,document_date=excluded.document_date,
          checked_on=excluded.checked_on,description=excluded.description,edited_by=excluded.edited_by
      `)
        .bind(site.id, session.sub, payload, ...permit),
      ...ensureResourceUrls(db, site.id, payload, ts, { sql: guard, parameters: permit }),
      db
        .prepare(`
        INSERT INTO cms_resource_document(site_id,document_id,resource_id)
        SELECT d.site_id,d.id,u.resource_id ${siteDocs}
        JOIN cms_resource_url u ON u.site_id=d.site_id AND u.url=e.value->>'canonical'
        WHERE ${guard} ON CONFLICT(site_id,document_id) DO UPDATE SET resource_id=excluded.resource_id
      `)
        .bind(payload, site.id, ...permit),
      db
        .prepare(`
        WITH incoming AS (
          SELECT d.site_id,d.id,m.resource_id,d.edited_by,
            json_object('id',d.id,'title',d.title,'publisher',d.publisher,'url',d.url,'version',d.version,
              'kind',d.kind,'state',d.state,'document_date',d.document_date,'checked_on',d.checked_on,'description',d.description) AS snapshot
          ${siteDocs} JOIN cms_resource_document m ON m.site_id=d.site_id AND m.document_id=d.id
          WHERE ${guard}
        )
        INSERT INTO cms_document_revision(site_id,document_id,revision,resource_id,actor,recorded_at,snapshot)
        SELECT i.site_id,i.id,coalesce(h.revision,0)+1,i.resource_id,i.edited_by,?,i.snapshot FROM incoming i
        LEFT JOIN cms_document_revision h ON h.site_id=i.site_id AND h.document_id=i.id AND h.revision=(
          SELECT max(revision) FROM cms_document_revision WHERE site_id=i.site_id AND document_id=i.id
        )
        WHERE h.snapshot IS NOT i.snapshot OR h.resource_id IS NOT i.resource_id
      `)
        .bind(payload, site.id, ...permit, ts),
    ]);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("UNIQUE constraint failed: cms_document.site_id, cms_document.url")
    ) {
      fail(409, "document_url_already_registered");
    }
    throw error;
  }
  if (result.meta.changes !== documents.length) fail(409, "site_or_document_limit_changed");
}

export async function cmsDocumentHistory(env: SoraneAdminEnv, siteId: string, id: string) {
  const { results } = await env.DB.withSession("first-primary")
    .prepare(`
    SELECT revision,resource_id,recorded_at,snapshot FROM cms_document_revision
    WHERE site_id=? AND document_id=? ORDER BY revision DESC LIMIT 30
  `)
    .bind(siteId, id)
    .all<{ revision: number; resource_id: string; recorded_at: number; snapshot: string }>();
  return results.map((row) => ({ ...row, snapshot: JSON.parse(row.snapshot) as Document }));
}

export function documentLink(label: string, href: string) {
  const safe = label.replace(/[\\[\]`*_<>]/g, "\\$&");
  const url = new URL(href).href.replace(/[<>\\()]/g, (ch) => encodeURIComponent(ch));
  return `[${safe}](<${url}>)`;
}
