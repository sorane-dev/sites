import { fail, now, type Session } from "../vendor/mikaki/oidc.ts";
import { boundedFeed, feedUrl, japanDate, parseFeed, webUrl } from "./cms-feed.ts";
import { cmsDigest, identifyResource, ensureResourceUrls, resourceUrl } from "./cms-resources.ts";
import type { Site } from "./store.ts";

const DAY = 86400;
const claimSize = 4;
interface Source {
  id: string;
  site_id: string;
  title: string;
  homepage: string;
  feed_url: string;
  enabled: number;
  next_at: number;
  last_success: number | null;
  failures: number;
  etag: string | null;
  last_modified: string | null;
}

export const cmsAuthority = `EXISTS (
  SELECT 1 FROM site_member m JOIN rp_session r ON r.sub=m.sub
  WHERE m.site_id=? AND m.sub=? AND r.token_hash=? AND m.role IN ('owner',?)
  AND min(r.lease_until,r.idle_expires_at,r.parent_expires_at)>?
)`;

export function cmsActor(site: Site, session: Session, role: "owner" | "editor") {
  return [site.id, session.sub, session.token_hash, role, now()] as const;
}

export async function cmsSources(env: SoraneAdminEnv, siteId: string) {
  return (
    await env.DB.withSession("first-primary")
      .prepare(`
    SELECT s.id,s.title,p.homepage,s.feed_url,s.enabled,s.next_at,s.last_success,
           p.id AS provider_id,p.title AS provider_title,
           r.outcome,r.error,r.changed_count,r.conflict_count,r.started_at
    FROM cms_source s JOIN cms_source_provider m ON m.source_id=s.id
    JOIN cms_provider p ON p.id=m.provider_id LEFT JOIN cms_run r ON r.id=(
      SELECT id FROM cms_run WHERE source_id=s.id ORDER BY started_at DESC,rowid DESC LIMIT 1
    ) WHERE s.site_id=? ORDER BY s.title,s.id
  `)
      .bind(siteId)
      .all<
        Pick<
          Source,
          "id" | "title" | "homepage" | "feed_url" | "enabled" | "next_at" | "last_success"
        > & {
          provider_id: string;
          provider_title: string;
          outcome: string | null;
          error: string | null;
          changed_count: number | null;
          conflict_count: number | null;
          started_at: number | null;
        }
      >()
  ).results;
}

export async function cmsRuns(env: SoraneAdminEnv, siteId: string, sourceId: string) {
  return (
    await env.DB.withSession("first-primary")
      .prepare(`
    SELECT r.id,r.started_at,r.finished_at,r.outcome,r.changed_count,r.conflict_count,r.error
    FROM cms_run r JOIN cms_source s ON s.id=r.source_id
    WHERE s.site_id=? AND s.id=? ORDER BY r.started_at DESC,r.rowid DESC LIMIT 20
  `)
      .bind(siteId, sourceId)
      .all<{
        id: string;
        started_at: number;
        finished_at: number | null;
        outcome: string;
        changed_count: number;
        conflict_count: number;
        error: string | null;
      }>()
  ).results;
}

export async function cmsConflicts(
  env: SoraneAdminEnv,
  siteId: string,
  sourceId: string,
  runId: string,
) {
  return (
    await env.DB.withSession("first-primary")
      .prepare(`
    SELECT c.external_id,c.url,c.existing_resource_id,c.conflicting_resource_id
    FROM cms_crawl_conflict c JOIN cms_run r ON r.id=c.run_id
    WHERE c.site_id=? AND r.source_id=? AND r.id=? ORDER BY c.external_id
  `)
      .bind(siteId, sourceId, runId)
      .all<{
        external_id: string;
        url: string;
        existing_resource_id: string;
        conflicting_resource_id: string;
      }>()
  ).results;
}

export async function addSource(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  input: Record<string, unknown>,
) {
  if (site.role !== "owner") fail(403, "permission_denied");
  const { title, homepage, feed, providerTitle } = input;
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 180 ||
    /[\x00-\x1f\x7f]/.test(title) ||
    typeof homepage !== "string" ||
    typeof feed !== "string" ||
    (providerTitle !== undefined &&
      (typeof providerTitle !== "string" ||
        providerTitle.length > 180 ||
        /[\x00-\x1f\x7f]/.test(providerTitle)))
  )
    fail(400, "invalid_feed_source");
  const url = feedUrl(feed, env.SOURCE_FEED_ORIGINS ?? ""),
    publicUrl = webUrl(homepage);
  if (!url || !publicUrl) fail(400, "invalid_feed_source");
  const db = env.DB.withSession("first-primary");
  const id = crypto.randomUUID();
  const home = resourceUrl(publicUrl.href);
  const [result] = await db.batch([
    db
      .prepare(`
      INSERT INTO cms_source(id,site_id,title,homepage,feed_url,created_by)
      SELECT ?,?,?,?,?,? WHERE ${cmsAuthority}
      AND (SELECT count(*) FROM cms_source WHERE site_id=?)<40
      ON CONFLICT(site_id,feed_url) DO NOTHING
    `)
      .bind(
        id,
        site.id,
        title.trim(),
        home,
        url.href,
        session.sub,
        ...cmsActor(site, session, "owner"),
        site.id,
      ),
    db
      .prepare(`
      INSERT INTO cms_provider(id,site_id,title,homepage)
      SELECT id,site_id,?,homepage FROM cms_source WHERE id=?
      ON CONFLICT(site_id,homepage) DO NOTHING
    `)
      .bind(providerTitle?.trim() || title.trim(), id),
    db
      .prepare(`
      INSERT INTO cms_source_provider(site_id,source_id,provider_id)
      SELECT s.site_id,s.id,p.id FROM cms_source s JOIN cms_provider p
      ON p.site_id=s.site_id AND p.homepage=s.homepage WHERE s.id=?
    `)
      .bind(id),
  ]);
  if (result.meta.changes !== 1) fail(409, "source_exists_or_site_changed");
  return id;
}

export async function setSourceEnabled(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  id: string,
  enabled: boolean,
) {
  if (site.role !== "owner") fail(403, "permission_denied");
  const result = await env.DB.prepare(`
    UPDATE cms_source SET enabled=?,next_at=0 WHERE site_id=? AND id=? AND ${cmsAuthority}
  `)
    .bind(Number(enabled), site.id, id, ...cmsActor(site, session, "owner"))
    .run();
  if (result.meta.changes !== 1) fail(409, "source_or_site_changed");
}

const lease = "EXISTS (SELECT 1 FROM cms_source WHERE id=? AND lease_id=?)";

function sanitizeCacheHeader(value: string | null, max: number): string | null {
  if (!value) return null;
  const cleaned = value
    .replace(/[\r\n\x00-\x1f\x7f]/g, "")
    .trim()
    .slice(0, max);
  return cleaned || null;
}

async function collect(env: SoraneAdminEnv, db: D1DatabaseSession, source: Source, run: string) {
  const headers = new Headers({
    Accept: "application/atom+xml, application/rss+xml, application/xml, text/xml",
    "User-Agent": "SoraneSites/1.0",
  });

  let updates: { id: string; canonical: string; resourceId: string; digest: string }[] = [],
    etag: string | null = source.etag,
    modified: string | null = source.last_modified;
  let error: string | null = null;
  try {
    const safeEtag = sanitizeCacheHeader(source.etag, 512);
    const safeModified = sanitizeCacheHeader(source.last_modified, 128);
    if (safeEtag) headers.set("If-None-Match", safeEtag);
    if (safeModified) headers.set("If-Modified-Since", safeModified);
    const url = feedUrl(source.feed_url, env.SOURCE_FEED_ORIGINS ?? "");
    if (!url) throw new Error("feed_origin_disabled");
    const response = await fetch(url, {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 304 && (safeEtag || safeModified)) {
      await response.body?.cancel();
    } else {
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`http_${response.status}`);
      }
      etag = sanitizeCacheHeader(response.headers.get("etag"), 512);
      modified = sanitizeCacheHeader(response.headers.get("last-modified"), 128);
      const since = await db
        .prepare("SELECT news_since FROM cms_policy WHERE site_id=?")
        .bind(source.site_id)
        .first<string>("news_since");
      const entries = parseFeed(await boundedFeed(response), url.href).filter(
        (entry) => !since || !entry.sourceAt || japanDate(entry.sourceAt) >= since,
      );
      updates = await Promise.all(
        entries.map(async (entry) => ({
          ...entry,
          ...(await identifyResource(source.site_id, entry.url)),
          id: await cmsDigest(JSON.stringify([source.id, entry.externalId])),
          digest: await cmsDigest(JSON.stringify(entry)),
        })),
      );
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    error =
      /^(?:http_\d{3}|(?:empty|unsupported)_feed(?:_response)?|feed_(?:origin_disabled|too_large|doctype_not_supported))$/.test(
        message,
      )
        ? message
        : cause instanceof Error && cause.name === "TimeoutError"
          ? "feed_timeout"
          : "feed_fetch_or_parse_failed";
  }

  const finished = now();
  const payload = JSON.stringify(updates);
  const statements = [];
  if (!error) {
    const claim = [source.id, run] as const;
    const resources = `FROM json_each(?) e
      JOIN cms_resource_url u ON u.site_id=? AND u.url=e.value->>'canonical'
      LEFT JOIN cms_resource_item m ON m.site_id=u.site_id AND m.item_id=e.value->>'id'`;
    const agrees = "(m.resource_id IS NULL OR m.resource_id=u.resource_id)";
    statements.push(
      db
        .prepare(`
      INSERT INTO cms_resource_url(site_id,url,resource_id)
      SELECT m.site_id,e.value->>'canonical',m.resource_id
      FROM json_each(?) e JOIN cms_resource_item m ON m.site_id=? AND m.item_id=e.value->>'id'
      WHERE ${lease} ORDER BY m.item_id
      ON CONFLICT(site_id,url) DO NOTHING
    `)
        .bind(payload, source.site_id, ...claim),
    );
    statements.push(
      ...ensureResourceUrls(db, source.site_id, payload, finished, {
        sql: lease,
        parameters: claim,
      }),
    );
    statements.push(
      db
        .prepare(`
      INSERT INTO cms_item(id,site_id,source_id,external_id,current_revision,changed_at)
      SELECT e.value->>'id',u.site_id,?,e.value->>'externalId',e.value->>'digest',?
      ${resources} WHERE ${lease} AND ${agrees}
      ON CONFLICT(id) DO UPDATE SET current_revision=excluded.current_revision,changed_at=excluded.changed_at
      WHERE cms_item.current_revision<>excluded.current_revision
    `)
        .bind(source.id, finished, payload, source.site_id, ...claim),
    );
    // changes() refers to the preceding upsert on this transaction's connection.
    statements.push(
      db
        .prepare(`
      UPDATE cms_run SET finished_at=?,changed_count=changes(),
        outcome=CASE WHEN changes()>0 THEN 'changed' ELSE 'unchanged' END,
        conflict_count=(SELECT count(*) ${resources} WHERE NOT ${agrees})
      WHERE id=? AND ${lease}
    `)
        .bind(finished, payload, source.site_id, run, ...claim),
    );
    statements.push(
      db
        .prepare(`
      INSERT INTO cms_crawl_conflict(run_id,external_id,url,site_id,existing_resource_id,conflicting_resource_id)
      SELECT ?,e.value->>'externalId',e.value->>'canonical',u.site_id,m.resource_id,u.resource_id
      ${resources} WHERE ${lease} AND NOT ${agrees}
    `)
        .bind(run, payload, source.site_id, ...claim),
    );
    statements.push(
      db
        .prepare(`
      INSERT INTO cms_resource_item(site_id,item_id,resource_id)
      SELECT u.site_id,e.value->>'id',u.resource_id ${resources}
      WHERE ${lease} AND ${agrees}
      ON CONFLICT(item_id) DO NOTHING
    `)
        .bind(payload, source.site_id, ...claim),
    );
    statements.push(
      db
        .prepare(`
      UPDATE cms_resource SET primary_item_id=(
        SELECT min(m.item_id) FROM cms_resource_item m WHERE m.resource_id=cms_resource.id
      )
      WHERE site_id=? AND primary_item_id IS NULL AND ${lease} AND id IN (
        SELECT u.resource_id FROM json_each(?) e JOIN cms_resource_url u
        ON u.site_id=cms_resource.site_id AND u.url=e.value->>'canonical'
      )
    `)
        .bind(source.site_id, ...claim, payload),
    );
    statements.push(
      db
        .prepare(`
      INSERT INTO cms_item_revision(item_id,digest,title,url,source_at,observed_at,run_id)
      SELECT e.value->>'id',e.value->>'digest',e.value->>'title',e.value->>'url',e.value->>'sourceAt',?,?
      ${resources} WHERE ${lease} AND ${agrees}
      ON CONFLICT(item_id,digest) DO NOTHING
    `)
        .bind(finished, run, payload, source.site_id, ...claim),
    );
  } else {
    statements.push(
      db
        .prepare(`
      UPDATE cms_run SET finished_at=?,outcome='failed',error=? WHERE id=? AND ${lease}
    `)
        .bind(finished, error, run, source.id, run),
    );
  }
  const delay = error ? Math.min(DAY, 600 * 2 ** Math.min(source.failures, 8)) : DAY;
  statements.push(
    db
      .prepare(`
    UPDATE cms_source SET next_at=?,lease_id=NULL,lease_until=0,
      failures=CASE WHEN ? IS NULL THEN 0 ELSE failures+1 END,
      last_success=CASE WHEN ? IS NULL THEN ? ELSE last_success END,
      etag=CASE WHEN ? IS NULL THEN ? ELSE etag END,
      last_modified=CASE WHEN ? IS NULL THEN ? ELSE last_modified END
    WHERE id=? AND lease_id=?
  `)
      .bind(finished + delay, error, error, finished, error, etag, error, modified, source.id, run),
  );
  await db.batch(statements);
}

async function runSource(
  env: SoraneAdminEnv,
  id: string,
  manual?: { site: Site; session: Session },
) {
  const db = env.DB.withSession("first-primary");
  const ts = now(),
    run = crypto.randomUUID();
  const filter = manual ? `AND site_id=? AND ${cmsAuthority}` : "AND next_at<=?";
  const args = manual ? [manual.site.id, ...cmsActor(manual.site, manual.session, "owner")] : [ts];
  const [claimed] = await db.batch<Source>([
    db
      .prepare(`
      UPDATE cms_source SET lease_id=?,lease_until=?
      WHERE id=? AND enabled=1 AND lease_until<=? ${filter} RETURNING *
    `)
      .bind(run, ts + 120, id, ts, ...args),
    db
      .prepare(`
      UPDATE cms_run SET finished_at=?,outcome='failed',error='lease_expired'
      WHERE source_id=? AND outcome='running' AND ${lease}
    `)
      .bind(ts, id, id, run),
    db
      .prepare(`
      INSERT INTO cms_run(id,source_id,started_at,outcome) SELECT ?,?,?,'running' WHERE ${lease}
    `)
      .bind(run, id, ts, id, run),
  ]);
  if (!claimed.results[0]) return null;
  await collect(env, db, claimed.results[0], run);
  return run;
}

export async function manualCollection(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  id: string,
) {
  if (site.role !== "owner") fail(403, "permission_denied");
  const run = await runSource(env, id, { site, session });
  if (!run) fail(409, "source_paused_busy_or_missing");
  return run;
}

export async function collectDueSources(env: SoraneAdminEnv) {
  if (!env.SOURCE_FEED_ORIGINS) return;
  const ts = now();
  const due = (
    await env.DB.withSession("first-primary")
      .prepare(`
    SELECT id FROM cms_source WHERE enabled=1 AND next_at<=? AND lease_until<=?
    ORDER BY next_at,id LIMIT ?
  `)
      .bind(ts, ts, claimSize)
      .all<{ id: string }>()
  ).results;
  const results = await Promise.allSettled(due.map(({ id }) => runSource(env, id)));
  for (const [index, result] of results.entries()) {
    if (result.status === "rejected")
      console.error(JSON.stringify({ event: "cms_collection_failed", source_id: due[index].id }));
  }
}
