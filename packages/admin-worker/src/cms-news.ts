import { fail, now, type Session } from "../vendor/mikaki/oidc.ts";
import { dumpYaml } from "@sorane/okf/frontmatter";
import { contentDraft, type ContentChange } from "@sorane/ssg-worker/draft-input";
import { cmsActor, cmsAuthority, cmsSources } from "./cms-collect.ts";
import { calendarDate } from "./cms-feed.ts";
import { cmsDocuments, documentLink } from "./cms-documents.ts";
import { article, workspace } from "./editor.ts";
import { can, type Site } from "./store.ts";

interface NewsItem {
  id: string;
  current_revision: string;
  title: string;
  url: string;
  source_at: string | null;
  source_title: string;
  resource_id: string;
  primary_item_id: string | null;
  revision: number | null;
  source_revision: string | null;
  news_title: string | null;
  body: string | null;
  event_date: string | null;
  proposal_id: string | null;
  build_status: string | null;
}

export async function cmsItems(env: SoraneAdminEnv, siteId: string, id?: string, before?: string) {
  const anchor = before && /^[a-f0-9]{64}$/.test(before) ? before : null;
  return (
    await env.DB.withSession("first-primary")
      .prepare(`
    SELECT i.id,i.current_revision,v.title,v.url,v.source_at,s.title AS source_title,r.id AS resource_id,r.primary_item_id,
           n.revision,n.source_revision,n.title AS news_title,n.event_date,CASE WHEN ? IS NOT NULL THEN n.body END AS body,
           p.proposal_id,b.status AS build_status
    FROM cms_item i
    JOIN cms_source s ON s.id=i.source_id
    JOIN cms_resource_item m ON m.item_id=i.id
    JOIN cms_resource r ON r.site_id=m.site_id AND r.id=m.resource_id
    JOIN cms_item_revision v ON v.item_id=i.id AND v.digest=i.current_revision
    LEFT JOIN cms_news_revision n ON n.item_id=i.id AND n.revision=(
      SELECT max(revision) FROM cms_news_revision WHERE item_id=i.id
    )
    LEFT JOIN cms_proposal p ON p.proposal_id=(
      SELECT c.proposal_id FROM cms_proposal c JOIN proposal p0 ON p0.id=c.proposal_id
      WHERE c.item_id=i.id AND c.news_revision=n.revision ORDER BY p0.created_at DESC,p0.rowid DESC LIMIT 1
    )
    LEFT JOIN build_job b ON b.proposal_id=p.proposal_id
    WHERE s.site_id=? AND (? IS NULL OR i.id=?)
      AND (? IS NOT NULL OR r.primary_item_id=i.id OR n.revision IS NOT NULL)
      AND (v.source_at IS NULL OR date(v.source_at,'+9 hours')>=coalesce((SELECT news_since FROM cms_policy WHERE site_id=s.site_id),'')
        OR n.event_date>=coalesce((SELECT news_since FROM cms_policy WHERE site_id=s.site_id),'')
        OR EXISTS (
          SELECT 1 FROM cms_resource_item related JOIN cms_item other ON other.id=related.item_id
          JOIN cms_item_revision seen ON seen.item_id=other.id AND seen.digest=other.current_revision
          WHERE related.resource_id=r.id AND (seen.source_at IS NULL OR
            date(seen.source_at,'+9 hours')>=coalesce((SELECT news_since FROM cms_policy WHERE site_id=s.site_id),''))
        ))
      AND (? IS NULL OR (i.changed_at,i.id)<(SELECT cursor.changed_at,cursor.id FROM cms_item cursor JOIN cms_source owner ON owner.id=cursor.source_id WHERE cursor.id=? AND owner.site_id=s.site_id))
    ORDER BY i.changed_at DESC,i.id DESC LIMIT ?
  `)
      .bind(id ?? null, siteId, id ?? null, id ?? null, id ?? null, anchor, anchor, id ? 1 : 41)
      .all<NewsItem>()
  ).results;
}

export async function saveNews(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  id: string,
  input: Record<string, unknown>,
) {
  if (!can(site.role, "proposal.submit")) fail(403, "permission_denied");
  const { title, body, sourceRevision, eventDate } = input;
  const expected = Number(input.newsRevision);
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 300 ||
    /[\x00-\x1f\x7f]/.test(title) ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 12000 ||
    !calendarDate(eventDate) ||
    typeof sourceRevision !== "string" ||
    !/^[a-f0-9]{64}$/.test(sourceRevision) ||
    !Number.isSafeInteger(expected) ||
    expected < 0 ||
    (typeof input.newsRevision !== "string" && typeof input.newsRevision !== "number")
  ) {
    fail(400, "invalid_news");
  }
  const timestamp = now();
  const row = await env.DB.prepare(`
    INSERT INTO cms_news_revision(item_id,revision,source_revision,title,body,edited_by,edited_at,event_date)
    SELECT i.id,?,?,?,?,?,?,? FROM cms_item i JOIN cms_source s ON s.id=i.source_id
    JOIN cms_resource_item m ON m.item_id=i.id
    JOIN cms_resource r ON r.site_id=m.site_id AND r.id=m.resource_id
    WHERE (r.primary_item_id=i.id OR EXISTS(SELECT 1 FROM cms_news_revision WHERE item_id=i.id)) AND i.id=? AND s.site_id=? AND i.current_revision=? AND ${cmsAuthority}
      AND coalesce((SELECT max(revision) FROM cms_news_revision WHERE item_id=i.id),0)=?
      AND ?>=coalesce((SELECT news_since FROM cms_policy WHERE site_id=s.site_id),'')
    RETURNING revision
  `)
    .bind(
      expected + 1,
      sourceRevision,
      title.trim(),
      body.trim(),
      session.sub,
      timestamp,
      eventDate,
      id,
      site.id,
      sourceRevision,
      ...cmsActor(site, session, "editor"),
      expected,
      eventDate,
    )
    .first<{ revision: number }>();
  if (!row) fail(409, "news_or_source_changed");
  return row.revision;
}

function markdown(metadata: Record<string, unknown>, body: string) {
  return `---\n${dumpYaml(metadata).trimEnd()}\n---\n\n${body}\n`;
}

export async function cmsDraft(
  env: SoraneAdminEnv,
  site: Site,
  selection?: { id: string; revision: number },
) {
  if (!can(site.role, "proposal.submit")) fail(403, "permission_denied");
  const db = env.DB.withSession("first-primary");
  const news = selection
    ? await db
        .prepare(`
    SELECT n.title,n.body,n.edited_by,n.edited_at,n.event_date,v.source_at,v.url,v.title AS original_title,
      m.resource_id,
      (SELECT CASE WHEN count(DISTINCT d.publisher)=1 THEN min(d.publisher) END
       FROM cms_resource_document links JOIN cms_document d ON d.site_id=links.site_id AND d.id=links.document_id
       WHERE links.resource_id=m.resource_id) AS publisher
    FROM cms_news_revision n
    JOIN cms_resource_item m ON m.item_id=n.item_id
    JOIN cms_item i ON i.id=n.item_id
    JOIN cms_item_revision v ON v.item_id=i.id AND v.digest=n.source_revision
    JOIN cms_source s ON s.id=i.source_id
    WHERE i.id=? AND n.revision=? AND s.site_id=?
      AND n.event_date>=coalesce((SELECT news_since FROM cms_policy WHERE site_id=s.site_id),'')
  `)
        .bind(selection.id, selection.revision, site.id)
        .first<{
          title: string;
          body: string;
          edited_by: string;
          edited_at: number;
          source_at: string | null;
          url: string;
          original_title: string;
          resource_id: string;
          publisher: string | null;
          event_date: string;
        }>()
    : null;
  if (selection && !news) fail(404, "news_revision_not_found");
  const published = await db
    .prepare("SELECT proposal_id,approval_id FROM site_publication WHERE site_id=?")
    .bind(site.id)
    .first<{ proposal_id: string; approval_id: string }>();
  const base =
    published?.proposal_id ??
    (await db
      .prepare(`
    SELECT p.id FROM proposal p JOIN build_job b ON b.proposal_id=p.id
    WHERE p.site_id=? AND p.draft_digest IS NULL AND b.status='ready'
    ORDER BY p.created_at DESC,p.rowid DESC LIMIT 1
  `)
      .bind(site.id)
      .first<string>("id"));
  if (!base) fail(409, "cms_base_required");
  const source = await workspace(env, site.id, base);
  const [directory, documents] = await Promise.all([
    cmsSources(env, site.id),
    cmsDocuments(env, site.id),
  ]);
  const changes = new Map<string, ContentChange>(
    source.changes.map((change) => [change.path, change]),
  );
  let changed = false;
  function set(name: string, text: string) {
    const path = `${source.contentDir}/${name}.md`;
    const existing = source.articles.find((file) => file.path === path);
    if (existing?.before && article(existing.text).metadata.cms_managed !== name)
      fail(409, "cms_path_conflict");
    if (existing?.text === text) return;
    changed = true;
    changes.set(path, { path, before: existing?.before ?? null, text });
  }
  if (news && selection)
    set(
      `news-${selection.id.slice(0, 32)}`,
      markdown(
        {
          type: "article",
          profile: "sorane-okf/0.3",
          title: news.title,
          cms_managed: `news-${selection.id.slice(0, 32)}`,
          timestamp: news.event_date,
          updated: new Date(news.edited_at * 1000).toISOString(),
          generated: {
            by: `human:${news.edited_by}`,
            at: new Date(news.edited_at * 1000).toISOString(),
          },
          sources: [
            {
              id: news.resource_id,
              resource: news.url,
              title: news.original_title,
              ...(news.publisher ? { author: news.publisher } : {}),
              ...(news.source_at ? { last_modified: news.source_at } : {}),
            },
          ],
          tags: ["news"],
        },
        `${news.body}\n\n## 原典\n\n- ${documentLink(news.original_title, news.url)}`,
      ),
    );
  const providers = new Map(directory.map((source) => [source.provider_id, source]));
  if (providers.size)
    set(
      "cms-sources",
      markdown(
        {
          type: "reference",
          profile: "sorane-okf/0.3",
          title: "監視対象の情報源",
          cms_managed: "cms-sources",
          excludeFromList: true,
        },
        [...providers.values()]
          .map((item) => `- ${documentLink(item.provider_title, item.homepage)}`)
          .join("\n"),
      ),
    );
  if (documents.length)
    set(
      "cms-documents",
      markdown(
        {
          type: "reference",
          profile: "sorane-okf/0.3",
          title: "重要文書",
          cms_managed: "cms-documents",
          excludeFromList: true,
        },
        documents
          .map((doc) =>
            [
              `## ${documentLink(doc.title, doc.url)}`,
              `${doc.publisher} / ${doc.version} / ${doc.kind} / ${doc.state} / 確認日 ${doc.checked_on}`,
              doc.description,
            ].join("\n\n"),
          )
          .join("\n\n"),
      ),
    );
  if (!changed && !news) fail(409, "no_content_changes");
  try {
    return {
      commit: source.commit,
      message: news?.title ?? "重要文書と情報源を更新",
      draft: contentDraft({
        schema: 1,
        repository: source.repositoryId,
        changes: [...changes.values()],
      }),
      cms: {
        itemId: selection?.id ?? null,
        newsRevision: selection?.revision ?? null,
        baseApprovalId: published?.approval_id ?? null,
      },
    };
  } catch {
    fail(409, "cms_draft_limit");
  }
}
