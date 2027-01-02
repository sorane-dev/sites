/** Identify a document across anchors while preserving its path, scheme and query. */
export function resourceUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  return url.href;
}

export async function cmsDigest(text: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, "0")).join("");
}

export async function identifyResource(siteId: string, url: string) {
  const canonical = resourceUrl(url);
  return { canonical, resourceId: await cmsDigest(JSON.stringify([siteId, canonical])) };
}

/** Called inside the same D1 batch as the authorized collector or catalogue write. */
export function ensureResourceUrls(
  db: D1DatabaseSession,
  siteId: string,
  payload: string,
  now: number,
  guard: { sql: string; parameters: readonly (string | number | null)[] },
) {
  return [
    db
      .prepare(`
      INSERT INTO cms_resource(id,site_id,canonical_url,first_seen_at)
      SELECT e.value->>'resourceId',?,e.value->>'canonical',? FROM json_each(?) e
      WHERE ${guard.sql} AND NOT EXISTS (
        SELECT 1 FROM cms_resource_url u WHERE u.site_id=? AND u.url=e.value->>'canonical'
      )
      ON CONFLICT(site_id,canonical_url) DO NOTHING
    `)
      .bind(siteId, now, payload, ...guard.parameters, siteId),
    db
      .prepare(`
      INSERT INTO cms_resource_url(site_id,url,resource_id)
      SELECT r.site_id,r.canonical_url,r.id FROM json_each(?) e
      JOIN cms_resource r ON r.site_id=? AND r.canonical_url=e.value->>'canonical'
      WHERE ${guard.sql} ON CONFLICT(site_id,url) DO NOTHING
    `)
      .bind(payload, siteId, ...guard.parameters),
  ];
}

interface Resource {
  id: string;
  canonical_url: string;
  first_seen_at: number;
  primary_item_id: string | null;
  title: string | null;
  source_count: number;
  document_count: number;
}

export async function cmsResources(env: SoraneAdminEnv, siteId: string, before?: string) {
  const cursor = before && /^[a-f0-9]{64}$/.test(before) ? before : null;
  const db = env.DB.withSession("first-primary");
  return (
    await db
      .prepare(`
    SELECT r.id,r.canonical_url,r.first_seen_at,r.primary_item_id,
      coalesce((
        SELECT d.title FROM cms_resource_document rd JOIN cms_document d
        ON d.site_id=rd.site_id AND d.id=rd.document_id WHERE rd.resource_id=r.id
        ORDER BY d.checked_on DESC,d.id LIMIT 1
      ),v.title) AS title,
      (SELECT count(DISTINCT i.source_id) FROM cms_resource_item m JOIN cms_item i
       ON i.id=m.item_id WHERE m.resource_id=r.id) AS source_count,
      (SELECT count(*) FROM cms_resource_document m WHERE m.resource_id=r.id) AS document_count
    FROM cms_resource r
    LEFT JOIN cms_item i ON i.id=r.primary_item_id
    LEFT JOIN cms_item_revision v ON v.item_id=i.id AND v.digest=i.current_revision
    WHERE r.site_id=? AND (? IS NULL OR (r.first_seen_at,r.id)<
      (SELECT first_seen_at,id FROM cms_resource WHERE site_id=r.site_id AND id=?))
    ORDER BY r.first_seen_at DESC,r.id DESC LIMIT 41
  `)
      .bind(siteId, cursor, cursor)
      .all<Resource>()
  ).results;
}

export async function cmsResource(env: SoraneAdminEnv, siteId: string, id: string) {
  const db = env.DB.withSession("first-primary");
  const resource = await db
    .prepare(`
    SELECT id,canonical_url,first_seen_at,primary_item_id FROM cms_resource WHERE site_id=? AND id=?
  `)
    .bind(siteId, id)
    .first<Omit<Resource, "title" | "source_count" | "document_count">>();
  if (!resource) return null;
  const [aliases, observations, documents] = await Promise.all([
    db
      .prepare(
        `SELECT url FROM cms_resource_url WHERE site_id=? AND resource_id=? ORDER BY url LIMIT 40`,
      )
      .bind(siteId, id)
      .all<{ url: string }>(),
    db
      .prepare(`
      SELECT s.id AS source_id,s.title AS source_title,p.title AS provider_title,i.id AS item_id,i.external_id,
        v.digest,v.title,v.url,v.source_at,v.observed_at,v.run_id,i.current_revision=v.digest AS current
      FROM cms_resource_item m JOIN cms_item i ON i.id=m.item_id
      JOIN cms_source s ON s.id=i.source_id
      JOIN cms_source_provider sp ON sp.source_id=s.id JOIN cms_provider p ON p.id=sp.provider_id
      JOIN cms_item_revision v ON v.item_id=i.id
      WHERE m.site_id=? AND m.resource_id=?
      ORDER BY v.observed_at DESC,i.changed_at DESC,v.rowid DESC LIMIT 60
    `)
      .bind(siteId, id)
      .all<{
        source_id: string;
        source_title: string;
        provider_title: string;
        item_id: string;
        external_id: string;
        digest: string;
        title: string;
        url: string;
        source_at: string | null;
        observed_at: number;
        run_id: string | null;
        current: number;
      }>(),
    db
      .prepare(`
      SELECT d.id,d.title,d.publisher,d.url,d.version,d.state,d.checked_on FROM cms_resource_document m
      JOIN cms_document d ON d.site_id=m.site_id AND d.id=m.document_id
      WHERE m.site_id=? AND m.resource_id=? ORDER BY d.checked_on DESC,d.id
    `)
      .bind(siteId, id)
      .all<{
        id: string;
        title: string;
        publisher: string;
        url: string;
        version: string;
        state: string;
        checked_on: string;
      }>(),
  ]);
  return {
    ...resource,
    urls: aliases.results.map((alias) => alias.url),
    observations: observations.results,
    documents: documents.results,
  };
}
