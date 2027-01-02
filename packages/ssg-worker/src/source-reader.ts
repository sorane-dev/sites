import { WorkerEntrypoint } from "cloudflare:workers";
import { readSource, sha256 } from "./artifacts.ts";
import { configuration } from "./build.ts";
import { applyDraft } from "./draft.ts";
import { assertSafeOfficeArchive, contentDraft, draftDigest, OFFICE_EXT } from "./draft-input.ts";
import { safePath } from "./source-limits.ts";
import type { ContentWorkspace } from "./content-workspace.ts";

const OFFICE_MIME: Record<string, string> = {
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** A read-only, private service capability; the default public fetch remains 404. */
export class ContentSource extends WorkerEntrypoint<SoraneBuildEnv> {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "GET") return new Response(null, { status: 405 });
    const url = new URL(request.url),
      siteId = url.searchParams.get("site"),
      proposalId = url.searchParams.get("proposal"),
      filePath = url.searchParams.get("file");
    if (
      !siteId ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(siteId) ||
      !proposalId ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(proposalId)
    )
      return new Response(null, { status: 400 });
    if (filePath !== null && (!safePath(filePath) || !OFFICE_EXT.test(filePath)))
      return new Response(null, { status: 400 });
    const row = await this.env.DB.withSession("first-primary")
      .prepare(`SELECT p.created_at,p.commit_id,p.expected_repository_id,p.draft_digest,
      s.artifact_namespace,s.artifact_repository,d.payload,d.digest FROM proposal p JOIN site s ON s.id=p.site_id
      LEFT JOIN proposal_draft d ON d.proposal_id=p.id WHERE p.id=? AND p.site_id=? AND NOT EXISTS(SELECT 1 FROM proposal_redaction r WHERE r.proposal_id=p.id)`)
      .bind(proposalId, siteId)
      .first<{
        created_at: number;
        commit_id: string;
        expected_repository_id: string | null;
        draft_digest: string | null;
        artifact_namespace: string;
        artifact_repository: string;
        payload: string | null;
        digest: string | null;
      }>();
    if (!row) return new Response(null, { status: 404 });
    if (row.artifact_namespace !== this.env.ARTIFACTS_NAMESPACE)
      return new Response(null, { status: 503 });
    try {
      const base = await readSource(
        this.env.ARTIFACTS,
        row.artifact_repository,
        row.commit_id,
        row.expected_repository_id,
      );
      const buildCfg = configuration(base, `${this.env.PUBLIC_ORIGIN}/${siteId}/`).build;
      const contentDir = buildCfg.content_dir,
        staticDir = buildCfg.static_dir ?? "static";
      if (row.draft_digest !== row.digest) throw new Error("draft_digest_mismatch");
      const draft = row.payload === null ? undefined : contentDraft(JSON.parse(row.payload));
      if (draft && (await draftDigest(draft)) !== row.digest)
        throw new Error("draft_digest_mismatch");
      const source = draft ? applyDraft(base, draft, contentDir, staticDir) : base;
      const isOfficePath = (path: string) =>
        OFFICE_EXT.test(path) &&
        (path.startsWith(contentDir + "/") || path.startsWith(staticDir + "/"));
      if (filePath !== null) {
        if (!isOfficePath(filePath)) return new Response(null, { status: 404 });
        const target = source.files.find((file) => file.path === filePath);
        if (!target) return new Response(null, { status: 404 });
        await assertSafeOfficeArchive(target.bytes);
        const ext = filePath.slice(filePath.lastIndexOf(".")).toLowerCase();
        return new Response(target.bytes as BodyInit, {
          headers: {
            "Content-Type": OFFICE_MIME[ext] ?? "application/octet-stream",
            "Cache-Control": "no-store",
          },
        });
      }
      const originals = new Map(base.files.map((file) => [file.path, file.bytes]));
      const value: ContentWorkspace = {
        proposalId,
        createdAt: row.created_at,
        commit: row.commit_id,
        repositoryId: source.repositoryId,
        contentDir,
        staticDir,
        changes: draft?.changes ?? [],
        articles: source.files
          .filter((file) => file.path.startsWith(contentDir + "/") && file.path.endsWith(".md"))
          .map((file) => ({
            path: file.path,
            before: originals.has(file.path) ? sha256(originals.get(file.path)!) : null,
            text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(file.bytes),
          })),
        officeFiles: source.files
          .filter((file) => isOfficePath(file.path))
          .map((file) => ({
            path: file.path,
            before: originals.has(file.path) ? sha256(originals.get(file.path)!) : null,
            size: file.bytes.length,
          })),
      };
      return Response.json(value, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return Response.json({ error: "content_source_unavailable" }, { status: 503 });
    }
  }
}
