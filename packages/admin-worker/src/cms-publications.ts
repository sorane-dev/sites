import { extract } from "@sorane/okf/frontmatter";
import { patchFrontmatterActorEvent, patchFrontmatterBlock } from "@sorane/okf/frontmatter";
import { dumpYaml, parseYaml } from "@sorane/okf/frontmatter";
import { isSafeUrl } from "@sorane/core/workers";
import { contentDraft, type ContentChange } from "@sorane/ssg-worker/draft-input";
import { fail, now, type Session } from "../vendor/mikaki/oidc.ts";
import { cmsActor, cmsAuthority } from "./cms-collect.ts";
import { article, workspace } from "./editor.ts";
import { can, type Site } from "./store.ts";

export const PUBLICATION_STATUSES = ["draft", "review", "stable", "living", "deprecated"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const PUBLICATION_TLPS = ["CLEAR", "GREEN", "AMBER", "AMBER+STRICT", "RED"] as const;
export type PublicationTlp = (typeof PUBLICATION_TLPS)[number];

export const ARTIFACT_KINDS = [
  "webpub",
  "pdf",
  "epub",
  "slides_web",
  "slides_pdf",
  "spec_ir",
  "sarif",
  "c2pa",
] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const ARTIFACT_KIND_LABELS: Record<ArtifactKind, string> = {
  webpub: "WebPub HTML",
  pdf: "PDF/A-3b + UA-1",
  epub: "EPUB 3.3",
  slides_web: "Web スライド",
  slides_pdf: "PDF スライド",
  spec_ir: "spec-ir.json",
  sarif: "SARIF 監査結果",
  c2pa: "C2PA 来歴マニフェスト",
};

export interface PublicationBundleArtifact {
  readonly kind: ArtifactKind;
  readonly label: string;
  readonly href: string;
  readonly format?: string;
  readonly group?: string;
  readonly description?: string;
  readonly badge?: string;
  readonly sha256?: string;
  readonly bytes?: number;
  readonly verified?: boolean;
}

export interface PublicationRelease {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly version: string;
  readonly status: PublicationStatus;
  readonly tlp: PublicationTlp;
  readonly lang: string;
  readonly scope: string;
  readonly landing_path: string;
  readonly mount_path: string;
  readonly source_env: string;
  readonly source_subdir: string;
  readonly artifacts: readonly PublicationBundleArtifact[];
  readonly bundle_digest: string;
  readonly edited_by: string;
  readonly updated_at: number;
}

export interface PublicationReleaseRevision {
  readonly revision: number;
  readonly bundle_digest: string;
  readonly actor: string;
  readonly recorded_at: number;
  readonly snapshot: Omit<PublicationRelease, "edited_by" | "updated_at">;
}

interface PublicationReleaseRow {
  id: string;
  code: string;
  title: string;
  version: string;
  status: PublicationStatus;
  tlp: PublicationTlp;
  lang: string;
  scope: string;
  landing_path: string;
  mount_path: string;
  source_env: string;
  source_subdir: string;
  artifacts_json: string;
  bundle_digest: string;
  edited_by: string;
  updated_at: number;
}

const PUB_ID_RE = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const LANG_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const MOUNT_RE = /^[a-z0-9][a-z0-9/_-]{0,120}$/;
const ENV_RE = /^[A-Z][A-Z0-9_]{0,63}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const CTRL_RE = /[\x00-\x1f\x7f]/;

function requiredStr(val: unknown, max: number): string {
  if (typeof val !== "string" || !val.trim() || val.length > max || CTRL_RE.test(val)) {
    fail(400, "invalid_cms_publication");
  }
  return val.trim();
}

function optionalStr(val: unknown, max: number): string {
  if (val === undefined || val === null || val === "") return "";
  if (typeof val !== "string" || val.length > max || CTRL_RE.test(val)) {
    fail(400, "invalid_cms_publication");
  }
  return val.trim();
}

function safeRelPath(raw: string, requireMd: boolean): string {
  if (!raw) return "";
  const cleaned = raw.replace(/\\/g, "/");
  if (
    cleaned.startsWith("/") ||
    cleaned.endsWith("/") ||
    cleaned.split("/").some((seg) => !seg || seg === "." || seg === "..")
  ) {
    fail(400, "invalid_cms_publication");
  }
  if (requireMd && !cleaned.endsWith(".md")) fail(400, "invalid_cms_publication");
  return cleaned;
}

function safeArtifactHref(raw: unknown): string {
  const href = requiredStr(raw, 512);
  if (href.includes("..") || !isSafeUrl(href)) fail(400, "invalid_cms_publication");
  if (/^http:\/\//i.test(href)) fail(400, "invalid_cms_publication");
  return href;
}

function parseArtifact(raw: unknown): PublicationBundleArtifact {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    fail(400, "invalid_cms_publication");
  }
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind;
  if (typeof kind !== "string" || !ARTIFACT_KINDS.includes(kind as ArtifactKind)) {
    fail(400, "invalid_cms_publication");
  }
  const label = requiredStr(obj.label, 160);
  const href = safeArtifactHref(obj.href);
  const format = optionalStr(obj.format, 80);
  const group = optionalStr(obj.group, 120);
  const description = optionalStr(obj.description, 400);
  const badge = optionalStr(obj.badge, 64);
  const shaRaw = optionalStr(obj.sha256, 64).toLowerCase();
  if (shaRaw && !SHA256_RE.test(shaRaw)) fail(400, "invalid_cms_publication");
  let bytes: number | undefined;
  if (obj.bytes !== undefined && obj.bytes !== null && obj.bytes !== "") {
    const n = typeof obj.bytes === "string" ? Number(obj.bytes) : obj.bytes;
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0 || n > 1073741824) {
      fail(400, "invalid_cms_publication");
    }
    bytes = n;
  }
  const verified =
    obj.verified === true || obj.verified === "true" || obj.verified === 1
      ? true
      : obj.verified === false || obj.verified === "false" || obj.verified === 0
        ? false
        : undefined;

  return {
    kind: kind as ArtifactKind,
    label,
    href,
    ...(format ? { format } : {}),
    ...(group ? { group } : {}),
    ...(description ? { description } : {}),
    ...(badge ? { badge } : {}),
    ...(shaRaw ? { sha256: shaRaw } : {}),
    ...(bytes !== undefined ? { bytes } : {}),
    ...(verified !== undefined ? { verified } : {}),
  };
}

function artifactsFromFormShortcuts(rec: Record<string, unknown>): PublicationBundleArtifact[] {
  const shortcuts: Array<{
    field: string;
    shaField: string;
    kind: ArtifactKind;
    label: string;
    format: string;
  }> = [
    {
      field: "webpub_href",
      shaField: "webpub_sha256",
      kind: "webpub",
      label: "Online HTML Edition",
      format: "WebPub",
    },
    {
      field: "pdf_href",
      shaField: "pdf_sha256",
      kind: "pdf",
      label: "Tagged Archival PDF Edition",
      format: "PDF/A-3b + UA-1",
    },
    {
      field: "epub_href",
      shaField: "epub_sha256",
      kind: "epub",
      label: "Reflowable Ebook Edition",
      format: "EPUB 3.3",
    },
    {
      field: "slides_href",
      shaField: "slides_sha256",
      kind: "slides_web",
      label: "Interactive Web Slide Deck",
      format: "HTML Slides",
    },
    {
      field: "slides_pdf_href",
      shaField: "slides_pdf_sha256",
      kind: "slides_pdf",
      label: "Widescreen PDF Slide Deck",
      format: "PDF/A-3b",
    },
    {
      field: "spec_ir_href",
      shaField: "spec_ir_sha256",
      kind: "spec_ir",
      label: "Specification IR (JSON)",
      format: "JSON",
    },
    {
      field: "sarif_href",
      shaField: "sarif_sha256",
      kind: "sarif",
      label: "SARIF Conformance Report",
      format: "SARIF 2.1.0",
    },
  ];
  const out: PublicationBundleArtifact[] = [];
  for (const s of shortcuts) {
    const href = optionalStr(rec[s.field], 512);
    if (!href) continue;
    const sha256 = optionalStr(rec[s.shaField], 64);
    out.push(
      parseArtifact({
        kind: s.kind,
        label: s.label,
        href,
        format: s.format,
        ...(sha256 ? { sha256 } : {}),
      }),
    );
  }
  return out;
}

export async function computeBundleDigest(
  release: Omit<PublicationRelease, "bundle_digest" | "edited_by" | "updated_at">,
): Promise<string> {
  const canonicalArtifacts = [...release.artifacts]
    .map((a) => ({
      kind: a.kind,
      label: a.label,
      href: a.href,
      format: a.format ?? "",
      group: a.group ?? "",
      description: a.description ?? "",
      badge: a.badge ?? "",
      sha256: a.sha256 ?? "",
      bytes: a.bytes ?? null,
      verified: a.verified ?? null,
    }))
    .sort((a, b) =>
      a.kind !== b.kind
        ? a.kind.localeCompare(b.kind)
        : a.href !== b.href
          ? a.href.localeCompare(b.href)
          : a.label.localeCompare(b.label),
    );
  const canonical = JSON.stringify({
    schema: 1,
    id: release.id,
    code: release.code,
    title: release.title,
    version: release.version,
    status: release.status,
    tlp: release.tlp,
    lang: release.lang,
    scope: release.scope,
    landing_path: release.landing_path,
    mount_path: release.mount_path,
    source_env: release.source_env,
    source_subdir: release.source_subdir,
    artifacts: canonicalArtifacts,
  });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function normalizeReleaseInput(
  raw: unknown,
): Omit<PublicationRelease, "bundle_digest" | "edited_by" | "updated_at"> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    fail(400, "invalid_cms_publication");
  }
  const rec = raw as Record<string, unknown>;
  const id = requiredStr(rec.id, 80);
  if (!PUB_ID_RE.test(id)) fail(400, "invalid_cms_publication");
  const code = optionalStr(rec.code, 64);
  const title = requiredStr(rec.title, 300);
  const version = requiredStr(rec.version, 80);
  const status = (optionalStr(rec.status, 32) || "draft") as PublicationStatus;
  if (!PUBLICATION_STATUSES.includes(status)) fail(400, "invalid_cms_publication");
  const tlp = (optionalStr(rec.tlp, 32).toUpperCase().replace(/^TLP:/, "") ||
    "CLEAR") as PublicationTlp;
  if (!PUBLICATION_TLPS.includes(tlp)) fail(400, "invalid_cms_publication");
  const lang = optionalStr(rec.lang, 32) || "en";
  if (!LANG_RE.test(lang)) fail(400, "invalid_cms_publication");
  const scope = optionalStr(rec.scope, 160);
  const landing_path = safeRelPath(optionalStr(rec.landing_path, 200), true);
  let mount_path = optionalStr(rec.mount_path, 120);
  while (mount_path.startsWith("/")) mount_path = mount_path.slice(1);
  while (mount_path.endsWith("/")) mount_path = mount_path.slice(0, -1);
  if (
    mount_path &&
    (!MOUNT_RE.test(mount_path) || mount_path.split("/").some((s) => !s || s === "." || s === ".."))
  ) {
    fail(400, "invalid_cms_publication");
  }
  const source_env = optionalStr(rec.source_env, 64);
  if (source_env && !ENV_RE.test(source_env)) fail(400, "invalid_cms_publication");
  const source_subdir = safeRelPath(optionalStr(rec.source_subdir, 64), false);

  let rawArtifacts: unknown = rec.artifacts;
  if (typeof rec.artifacts_json === "string" && rec.artifacts_json.trim().length > 0) {
    try {
      rawArtifacts = JSON.parse(rec.artifacts_json);
    } catch {
      fail(400, "invalid_cms_publication");
    }
  }
  let artifacts: PublicationBundleArtifact[];
  if (Array.isArray(rawArtifacts)) {
    if (rawArtifacts.length === 0 || rawArtifacts.length > 32) fail(400, "invalid_cms_publication");
    artifacts = rawArtifacts.map(parseArtifact);
  } else {
    artifacts = artifactsFromFormShortcuts(rec);
    if (artifacts.length === 0) fail(400, "invalid_cms_publication");
  }

  return {
    id,
    code,
    title,
    version,
    status,
    tlp,
    lang,
    scope,
    landing_path,
    mount_path,
    source_env,
    source_subdir,
    artifacts,
  };
}

function hydrateRow(row: PublicationReleaseRow): PublicationRelease {
  let artifacts: PublicationBundleArtifact[] = [];
  try {
    const parsed = JSON.parse(row.artifacts_json);
    if (Array.isArray(parsed)) artifacts = parsed as PublicationBundleArtifact[];
  } catch {
    artifacts = [];
  }
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    version: row.version,
    status: row.status,
    tlp: row.tlp,
    lang: row.lang,
    scope: row.scope,
    landing_path: row.landing_path,
    mount_path: row.mount_path,
    source_env: row.source_env,
    source_subdir: row.source_subdir,
    artifacts,
    bundle_digest: row.bundle_digest,
    edited_by: row.edited_by,
    updated_at: row.updated_at,
  };
}

export async function cmsPublications(
  env: SoraneAdminEnv,
  siteId: string,
): Promise<PublicationRelease[]> {
  const { results } = await env.DB.withSession("first-primary")
    .prepare(
      `SELECT id,code,title,version,status,tlp,lang,scope,landing_path,mount_path,source_env,source_subdir,
              artifacts_json,bundle_digest,edited_by,updated_at
       FROM cms_publication_release
       WHERE site_id=? ORDER BY updated_at DESC, id`,
    )
    .bind(siteId)
    .all<PublicationReleaseRow>();
  return results.map(hydrateRow);
}

export async function cmsPublication(
  env: SoraneAdminEnv,
  siteId: string,
  id: string,
): Promise<PublicationRelease | null> {
  if (!PUB_ID_RE.test(id)) return null;
  const row = await env.DB.withSession("first-primary")
    .prepare(
      `SELECT id,code,title,version,status,tlp,lang,scope,landing_path,mount_path,source_env,source_subdir,
              artifacts_json,bundle_digest,edited_by,updated_at
       FROM cms_publication_release WHERE site_id=? AND id=?`,
    )
    .bind(siteId, id)
    .first<PublicationReleaseRow>();
  return row ? hydrateRow(row) : null;
}

export async function cmsPublicationHistory(
  env: SoraneAdminEnv,
  siteId: string,
  id: string,
): Promise<PublicationReleaseRevision[]> {
  if (!PUB_ID_RE.test(id)) return [];
  const { results } = await env.DB.withSession("first-primary")
    .prepare(
      `SELECT revision,bundle_digest,actor,recorded_at,snapshot
       FROM cms_publication_release_revision
       WHERE site_id=? AND publication_id=? ORDER BY revision DESC LIMIT 30`,
    )
    .bind(siteId, id)
    .all<{
      revision: number;
      bundle_digest: string;
      actor: string;
      recorded_at: number;
      snapshot: string;
    }>();
  return results.map((r) => ({
    revision: r.revision,
    bundle_digest: r.bundle_digest,
    actor: r.actor,
    recorded_at: r.recorded_at,
    snapshot: JSON.parse(r.snapshot) as Omit<PublicationRelease, "edited_by" | "updated_at">,
  }));
}

export async function savePublicationReleases(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  values: unknown,
): Promise<Array<{ id: string; bundle_digest: string }>> {
  if (!can(site.role, "proposal.submit")) fail(403, "permission_denied");
  const list = Array.isArray(values) ? values : [values];
  if (list.length === 0 || list.length > 20) fail(400, "invalid_cms_publication");

  const normalized = list.map(normalizeReleaseInput);
  if (new Set(normalized.map((r) => r.id)).size !== normalized.length) {
    fail(400, "invalid_cms_publication");
  }
  const enriched = await Promise.all(
    normalized.map(async (rel) => ({
      ...rel,
      artifacts_json: JSON.stringify(rel.artifacts),
      bundle_digest: await computeBundleDigest(rel),
      snapshot_json: JSON.stringify(rel),
    })),
  );

  const payload = JSON.stringify(enriched);
  const db = env.DB.withSession("first-primary");
  const authority = cmsActor(site, session, "editor");
  const capacity = `(SELECT count(*) FROM cms_publication_release WHERE site_id=?) +
    (SELECT count(*) FROM json_each(?) i WHERE NOT EXISTS(
      SELECT 1 FROM cms_publication_release WHERE site_id=? AND id=i.value->>'id'
    )) <= 80`;
  const guard = `${cmsAuthority} AND ${capacity}`;
  const permit = [...authority, site.id, payload, site.id];
  const ts = now();

  const [result] = await db.batch([
    db
      .prepare(
        `INSERT INTO cms_publication_release(
           site_id,id,code,title,version,status,tlp,lang,scope,landing_path,mount_path,source_env,source_subdir,
           artifacts_json,bundle_digest,edited_by,updated_at
         )
         SELECT ?, value->>'id', value->>'code', value->>'title', value->>'version', value->>'status',
           value->>'tlp', value->>'lang', value->>'scope', value->>'landing_path', value->>'mount_path',
           value->>'source_env', value->>'source_subdir', value->>'artifacts_json', value->>'bundle_digest', ?, ?
         FROM json_each(?) WHERE ${guard}
         ON CONFLICT(site_id,id) DO UPDATE SET
           code=excluded.code, title=excluded.title, version=excluded.version, status=excluded.status,
           tlp=excluded.tlp, lang=excluded.lang, scope=excluded.scope, landing_path=excluded.landing_path,
           mount_path=excluded.mount_path, source_env=excluded.source_env, source_subdir=excluded.source_subdir,
           artifacts_json=excluded.artifacts_json, bundle_digest=excluded.bundle_digest,
           edited_by=excluded.edited_by, updated_at=excluded.updated_at`,
      )
      .bind(site.id, session.sub, ts, payload, ...permit),
    db
      .prepare(
        `WITH incoming AS (
           SELECT ? AS site_id, value->>'id' AS publication_id, value->>'bundle_digest' AS bundle_digest,
             value->>'snapshot_json' AS snapshot
           FROM json_each(?) WHERE ${guard}
         )
         INSERT INTO cms_publication_release_revision(site_id,publication_id,revision,bundle_digest,actor,recorded_at,snapshot)
         SELECT i.site_id, i.publication_id, coalesce(h.revision,0)+1, i.bundle_digest, ?, ?, i.snapshot
         FROM incoming i
         LEFT JOIN cms_publication_release_revision h
           ON h.site_id=i.site_id AND h.publication_id=i.publication_id
          AND h.revision=(SELECT max(revision) FROM cms_publication_release_revision WHERE site_id=i.site_id AND publication_id=i.publication_id)
         WHERE h.bundle_digest IS NOT i.bundle_digest`,
      )
      .bind(site.id, payload, ...permit, session.sub, ts),
  ]);

  if (result.meta.changes !== enriched.length) {
    fail(409, "site_or_publication_limit_changed");
  }
  return enriched.map((e) => ({ id: e.id, bundle_digest: e.bundle_digest }));
}

function buildSyncedPublicationFrontmatter(
  existingPub: Record<string, unknown> | undefined,
  release: PublicationRelease,
): Record<string, unknown> {
  const next: Record<string, unknown> = existingPub ? { ...existingPub } : {};
  if (release.code) next.code = release.code;
  next.version = release.version;
  next.status = release.status;
  next.tlp = release.tlp;
  if (release.scope) next.scope = release.scope;

  const webpub = release.artifacts.find((a) => a.kind === "webpub");
  if (webpub) {
    next.primary_cta = {
      label: webpub.label,
      href: webpub.href,
      format: webpub.format ?? "WebPub",
    };
  }

  const secondaryOrder: ArtifactKind[] = ["slides_web", "pdf", "epub"];
  const secondaryCtas = secondaryOrder
    .map((k) => release.artifacts.find((a) => a.kind === k))
    .filter((a): a is PublicationBundleArtifact => a !== undefined)
    .map((a) => ({
      label: a.label,
      href: a.href,
      ...(a.format ? { format: a.format } : {}),
    }));
  if (secondaryCtas.length > 0) {
    next.secondary_ctas = secondaryCtas;
  }

  const editionArtifacts = release.artifacts.filter((a) =>
    ["webpub", "pdf", "epub", "slides_web", "slides_pdf"].includes(a.kind),
  );
  if (editionArtifacts.length > 0) {
    next.editions = editionArtifacts.map((a) => ({
      group:
        a.group ??
        (a.kind === "slides_web" || a.kind === "slides_pdf"
          ? "Visual Summary"
          : "Specification Editions"),
      title: a.label,
      href: a.href,
      ...(a.format ? { format: a.format } : {}),
      ...(a.badge ? { badge: a.badge } : a.verified ? { badge: "Verified" } : {}),
      ...(a.description ? { description: a.description } : {}),
    }));
  }

  const machineArtifacts = release.artifacts.filter((a) =>
    ["spec_ir", "sarif", "c2pa"].includes(a.kind),
  );
  if (machineArtifacts.length > 0) {
    next.artifacts = machineArtifacts.map((a) => ({
      label: a.label,
      href: a.href,
      ...(a.format ? { format: a.format } : {}),
      ...(a.description
        ? { description: a.description }
        : a.sha256
          ? { description: `SHA-256: ${a.sha256.slice(0, 16)}…` }
          : {}),
    }));
  }
  return next;
}

/**
 * Generate a reviewable content draft updating the publication's landing Markdown
 * frontmatter (`publication:` block) non-destructively (OKF v0.3 §4).
 */
export async function syncPublicationToLandingDraft(
  env: SoraneAdminEnv,
  site: Site,
  session: Session,
  pubId: string,
) {
  if (!can(site.role, "proposal.submit")) fail(403, "permission_denied");
  const release = await cmsPublication(env, site.id, pubId);
  if (!release) fail(404, "publication_not_found");
  if (!release.landing_path) fail(400, "publication_missing_landing_path");

  const db = env.DB.withSession("first-primary");
  const published = await db
    .prepare("SELECT proposal_id FROM site_publication WHERE site_id=?")
    .bind(site.id)
    .first<{ proposal_id: string }>();
  const base =
    published?.proposal_id ??
    (await db
      .prepare(
        `SELECT p.id FROM proposal p JOIN build_job b ON b.proposal_id=p.id
         WHERE p.site_id=? AND p.draft_digest IS NULL AND b.status='ready'
         ORDER BY p.created_at DESC, p.rowid DESC LIMIT 1`,
      )
      .bind(site.id)
      .first<string>("id"));
  if (!base) fail(409, "cms_base_required");

  const source = await workspace(env, site.id, base);
  const existing = source.articles.find((f) => f.path === release.landing_path);
  const editTimestamp = new Date(now() * 1000).toISOString();
  const generatedEvent = { by: `human:${session.sub}`, at: editTimestamp };

  let nextText: string;
  if (existing) {
    const parsed = article(existing.text);
    const existingPub =
      parsed.metadata.publication &&
      typeof parsed.metadata.publication === "object" &&
      !Array.isArray(parsed.metadata.publication)
        ? (parsed.metadata.publication as Record<string, unknown>)
        : undefined;
    const syncedPub = buildSyncedPublicationFrontmatter(existingPub, release);
    const rawFm = extract(existing.text).frontmatter;
    let nextFm = rawFm !== null ? patchFrontmatterBlock(rawFm, "publication", syncedPub) : null;
    if (nextFm !== null) {
      nextFm = patchFrontmatterActorEvent(nextFm, "generated", generatedEvent);
    }
    const fallbackMeta = {
      ...parsed.metadata,
      publication: syncedPub,
      generated: generatedEvent,
    };
    const fmBlock = (nextFm ?? dumpYaml(fallbackMeta)).trimEnd();
    nextText = `---\n${fmBlock}\n---\n\n${parsed.body}`;
    if (nextText === existing.text) fail(409, "no_content_changes");
  } else {
    const syncedPub = buildSyncedPublicationFrontmatter(undefined, release);
    const meta = {
      type: "article",
      title: release.title,
      profile: "sorane-okf/0.3",
      timestamp: editTimestamp,
      generated: generatedEvent,
      publication: syncedPub,
    };
    nextText = `---\n${dumpYaml(meta).trimEnd()}\n---\n\n`;
  }

  const changes = new Map<string, ContentChange>(source.changes.map((c) => [c.path, c]));
  changes.set(release.landing_path, {
    path: release.landing_path,
    before: existing?.before ?? null,
    text: nextText,
  });

  try {
    return {
      commit: source.commit,
      message: `出版物 ${release.code || release.id} v${release.version}（${release.bundle_digest.slice(0, 12)}）を反映`,
      draft: contentDraft({
        schema: 1,
        repository: source.repositoryId,
        changes: [...changes.values()],
      }),
    };
  } catch {
    fail(409, "cms_draft_limit");
  }
}

/**
 * Render a ready-to-paste `build.publications:` YAML snippet for `sorane.yaml`.
 */
export function renderBuildPublicationsYaml(releases: readonly PublicationRelease[]): string {
  const entries = releases
    .filter((r) => r.mount_path || r.source_env)
    .map((r) => {
      const mountPath = r.mount_path || r.id;
      const landingHref = r.landing_path
        ? `/${r.landing_path.replace(/^content\//, "").replace(/\.md$/, ".html")}`
        : undefined;
      const editions = r.artifacts
        .filter((a) => ["slides_web", "pdf", "epub"].includes(a.kind))
        .map((a) => ({
          label: a.label,
          href: a.href.startsWith(`/${mountPath}/`) ? a.href.slice(mountPath.length + 2) : a.href,
          ...(a.format ? { format: a.format } : {}),
        }));
      return {
        id: r.id,
        ...(r.source_env ? { source_env: r.source_env } : {}),
        ...(r.source_subdir ? { source_subdir: r.source_subdir } : {}),
        mount_path: mountPath,
        ...(landingHref ? { landing_href: landingHref } : {}),
        optional: true,
        ...(editions.length > 0 ? { editions } : {}),
      };
    });
  if (entries.length === 0) return "";
  return dumpYaml({ build: { publications: entries } }).trimEnd();
}

/**
 * Parse raw YAML/JSON frontmatter text safely when validating publication metadata.
 */
export function parsePublicationJsonInput(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return JSON.parse(trimmed);
  }
  return parseYaml(trimmed);
}
