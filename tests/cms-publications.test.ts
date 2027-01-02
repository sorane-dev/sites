import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { build } from "esbuild";
import { fixture, COMMIT, now } from "./helpers/admin-fixture.ts";

async function adminModule(name: string) {
  const result = await build({
    entryPoints: [new URL(`../packages/admin-worker/src/${name}.ts`, import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2023",
  });
  return import(
    "data:text/javascript;base64," + Buffer.from(result.outputFiles[0]!.text).toString("base64")
  );
}

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const SHA_C = "c".repeat(64);
const SHA_D = "d".repeat(64);

function sampleSecurityBundle(overrides: Record<string, unknown> = {}) {
  return {
    id: "security",
    code: "SORANE-SEC-GL",
    title: "AI-Driven Secure-by-Design Guidelines",
    version: "0.1.0-draft",
    status: "draft",
    tlp: "CLEAR",
    lang: "en",
    scope: "Internal Normative · External Informative",
    landing_path: "content/security.md",
    mount_path: "security",
    source_env: "SORANE_SECURITY_DIR",
    artifacts: [
      {
        kind: "webpub",
        label: "Online HTML Guideline",
        href: "/security/toc.html",
        format: "WebPub · EN",
        sha256: SHA_A,
        verified: true,
      },
      {
        kind: "pdf",
        label: "Tagged Archival PDF",
        href: "/security/sorane-security-standard.pdf",
        format: "PDF/A-3b + UA-1",
        sha256: SHA_B,
      },
      {
        kind: "epub",
        label: "Deterministic Ebook",
        href: "/security/sorane-security-standard.epub",
        format: "EPUB 3.3",
        sha256: SHA_C,
      },
      {
        kind: "slides_web",
        label: "Interactive Slides (25)",
        href: "/security/slides/",
        format: "HTML · 25 slides",
      },
      {
        kind: "slides_pdf",
        label: "Widescreen PDF Slides",
        href: "/security/slides/sorane-security-slides.pdf",
        format: "PDF/A-3b",
      },
      {
        kind: "spec_ir",
        label: "Specification IR",
        href: "/security/spec-ir.json",
        format: "JSON",
        sha256: SHA_D,
      },
      {
        kind: "sarif",
        label: "SARIF Conformance",
        href: "/security/conformance.sarif",
        format: "SARIF 2.1.0",
      },
    ],
    ...overrides,
  };
}

test("resolveConstrainedPreviewUrl enforces strict PUBLIC_ORIGIN confinement", async () => {
  const { resolveConstrainedPreviewUrl } = await adminModule("preview-compare");
  const pubOrigin = "https://public.sorane.example";
  const base = "https://public.sorane.example/alpha/";
  assert.equal(
    resolveConstrainedPreviewUrl(pubOrigin, base, "/security/toc.html"),
    "https://public.sorane.example/alpha/security/toc.html",
  );
  assert.equal(
    resolveConstrainedPreviewUrl(pubOrigin, base, "security/slides/"),
    "https://public.sorane.example/alpha/security/slides/",
  );
  assert.equal(
    resolveConstrainedPreviewUrl(
      pubOrigin,
      "https://public.sorane.example/preview/p1/tok/",
      "/security/sorane-security-standard.pdf",
    ),
    "https://public.sorane.example/preview/p1/tok/security/sorane-security-standard.pdf",
  );
  // Reject cross-origin, http://, traversal, javascript:, control chars
  assert.equal(resolveConstrainedPreviewUrl(pubOrigin, base, "https://evil.example/a.pdf"), null);
  assert.equal(
    resolveConstrainedPreviewUrl(pubOrigin, base, "http://public.sorane.example/a.pdf"),
    null,
  );
  assert.equal(resolveConstrainedPreviewUrl(pubOrigin, base, "../escape.html"), null);
  assert.equal(resolveConstrainedPreviewUrl(pubOrigin, base, "javascript:alert(1)"), null);
});

test("publicationsSummaryHtml summarizes bundled editions in review cards", async () => {
  const { publicationsSummaryHtml } = await adminModule("site-views");
  assert.equal(publicationsSummaryHtml(null), "");
  assert.equal(publicationsSummaryHtml(JSON.stringify({ schema: 1, outputs: {} })), "");
  const html = publicationsSummaryHtml(
    JSON.stringify({
      schema: 1,
      outputs: {},
      publications: [
        {
          mountPath: "security",
          fileCount: 28,
          hasWebPub: true,
          hasPdf: true,
          hasEpub: true,
          hasSlides: true,
          hasSpecIr: true,
          hasSarif: true,
        },
      ],
    }),
  );
  assert.match(html, /出版物バンドル/);
  assert.match(html, /\/security\//);
  assert.match(html, /WebPub · PDF\/A-3b · EPUB 3\.3 · Slides · spec-ir\.json · SARIF/);
});

test("CMS publication bundle registry, verifiable digests, landing sync, and side-by-side preview", async (t) => {
  const baseProposalId = randomUUID();
  const sampleMarkdown = [
    "---",
    "# Preserved OKF header comment",
    "type: article",
    "title: Security Guidelines # keep comment",
    "profile: sorane-okf/0.1",
    "x-ibis-format: document",
    "publication:",
    "  code: SORANE-SEC-GL",
    "  version: 0.0.1-old",
    "  status: draft",
    "  summary: Existing curated summary.",
    "---",
    "",
    "# Security Guidelines",
    "",
    "Body prose stays intact.",
    "",
  ].join("\n");

  const mockContentSource = {
    name: "mock-content-source",
    modules: true,
    script: `
      import { WorkerEntrypoint } from 'cloudflare:workers';
      export class ContentSource extends WorkerEntrypoint {
        async fetch(request) {
          const url = new URL(request.url);
          const proposalId = url.searchParams.get('proposal');
          return Response.json({
            proposalId,
            createdAt: ${now()},
            commit: ${JSON.stringify(COMMIT)},
            repositoryId: "repo-alpha",
            contentDir: "content",
            staticDir: "static",
            changes: [],
            articles: [
              { path: "content/security.md", before: ${JSON.stringify(SHA_A)}, text: ${JSON.stringify(sampleMarkdown)} },
            ],
            officeFiles: [],
          });
        }
      }
      export default { fetch() { return new Response("ok"); } };
    `,
  };

  const f = await fixture(t, {
    workers: [mockContentSource],
    engine: "e".repeat(64),
    bucket: "unused",
    sourceService: { name: "mock-content-source", entrypoint: "ContentSource" },
  });
  await f.seedSite("alpha", {
    owner: "owner",
    editor: "editor",
    publisher: "publisher",
    viewer: "viewer",
  });
  const owner = await f.login("owner");
  const editor = await f.login("editor");
  const publisher = await f.login("publisher");
  const viewer = await f.login("viewer");

  // Seed a ready base proposal so sync & candidate preview can resolve workspace/preview tickets.
  await f.db.batch([
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at,actor_kind) VALUES(?,?,?,?,?,?,?,?)",
      )
      .bind(baseProposalId, "alpha", "owner", "proposal.submit", "{}", 1, now(), "human"),
    f.db
      .prepare(
        "INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,state,created_at,expected_repository_id) VALUES(?,?,?,?,?,?,?,?)",
      )
      .bind(
        baseProposalId,
        "alpha",
        COMMIT,
        "Base site commit",
        "owner",
        "submitted",
        now(),
        "repo-alpha",
      ),
    f.db
      .prepare(
        "INSERT INTO build_job(proposal_id,status,candidate_digest,engine_id,tree_hash,file_count,total_bytes,governance_summary,enqueued_at,completed_at,lease_until) VALUES(?,?,?,?,?,?,?,?,?,?,0)",
      )
      .bind(
        baseProposalId,
        "ready",
        "d".repeat(64),
        "e".repeat(64),
        "f".repeat(40),
        42,
        123456,
        JSON.stringify({
          schema: 1,
          usagePolicy: null,
          mcpEnabled: false,
          outputs: {
            dcatJsonld: false,
            dcatTurtle: false,
            datapackage: false,
            odrl: false,
            tdmrep: false,
          },
          publications: [
            {
              mountPath: "security",
              fileCount: 15,
              hasWebPub: true,
              hasPdf: true,
              hasEpub: true,
              hasSlides: true,
              hasSpecIr: true,
              hasSarif: true,
            },
          ],
        }),
        now(),
        now(),
      ),
  ]);

  await t.test(
    "RBAC, CSRF, and input validation protect publication bundle mutations",
    async () => {
      const bundle = sampleSecurityBundle();
      assert.equal((await viewer.post("/api/sites/alpha/cms/publications", bundle)).status, 403);
      assert.equal((await publisher.post("/api/sites/alpha/cms/publications", bundle)).status, 403);
      assert.equal(
        (
          await editor.post("/api/sites/alpha/cms/publications", bundle, {
            Origin: "https://evil.example",
          })
        ).status,
        403,
      );
      // Unsafe href & bad SHA-256 rejected
      assert.equal(
        (
          await editor.post(
            "/api/sites/alpha/cms/publications",
            sampleSecurityBundle({
              artifacts: [{ kind: "webpub", label: "Bad", href: "javascript:alert(1)" }],
            }),
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await editor.post(
            "/api/sites/alpha/cms/publications",
            sampleSecurityBundle({
              artifacts: [
                { kind: "pdf", label: "Bad SHA", href: "/security/a.pdf", sha256: "not-hex" },
              ],
            }),
          )
        ).status,
        400,
      );
    },
  );

  let digestV1 = "";
  await t.test(
    "registers atomic release bundle, tracks deterministic digest revisions, and renders CMS Publications tab",
    async () => {
      const res1 = await editor.post("/api/sites/alpha/cms/publications", sampleSecurityBundle());
      assert.equal(res1.status, 201);
      const body1 = (await res1.json()) as {
        publications: Array<{ id: string; bundle_digest: string }>;
      };
      assert.equal(body1.publications.length, 1);
      assert.equal(body1.publications[0]!.id, "security");
      assert.match(body1.publications[0]!.bundle_digest, /^[a-f0-9]{64}$/);
      digestV1 = body1.publications[0]!.bundle_digest;

      // Re-saving identical bundle does not duplicate revision snapshot
      const resSame = await editor.post(
        "/api/sites/alpha/cms/publications",
        sampleSecurityBundle(),
      );
      assert.equal(resSame.status, 201);
      const hist1 = (await (
        await viewer.get("/api/sites/alpha/cms/publications/security/history")
      ).json()) as {
        revisions: Array<{ revision: number; bundle_digest: string }>;
      };
      assert.equal(hist1.revisions.length, 1);
      assert.equal(hist1.revisions[0]!.bundle_digest, digestV1);

      // Updating a single artifact SHA-256 bumps bundle_digest and appends revision 2
      const updated = sampleSecurityBundle({
        version: "0.2.0",
        status: "stable",
        artifacts: [
          ...sampleSecurityBundle().artifacts.slice(0, 1),
          {
            kind: "pdf",
            label: "Tagged Archival PDF",
            href: "/security/sorane-security-standard.pdf",
            format: "PDF/A-3b + UA-1",
            sha256: "9".repeat(64),
          },
          ...sampleSecurityBundle().artifacts.slice(2),
        ],
      });
      const res2 = await owner.post("/api/sites/alpha/cms/publications", updated);
      assert.equal(res2.status, 201);
      const body2 = (await res2.json()) as {
        publications: Array<{ id: string; bundle_digest: string }>;
      };
      assert.notEqual(body2.publications[0]!.bundle_digest, digestV1);

      const hist2 = (await (
        await viewer.get("/api/sites/alpha/cms/publications/security/history")
      ).json()) as {
        revisions: Array<{
          revision: number;
          bundle_digest: string;
          snapshot: { version: string };
        }>;
      };
      assert.equal(hist2.revisions.length, 2);
      assert.equal(hist2.revisions[0]!.revision, 2);
      assert.equal(hist2.revisions[0]!.snapshot.version, "0.2.0");

      // CMS Publications UI shows the bundle, YAML snippet, and revision history
      const uiHtml = await (
        await editor.get("/sites/alpha?view=cms&tab=publications&publication=security")
      ).text();
      assert.match(uiHtml, /出版物バンドル管理/);
      assert.match(uiHtml, /SORANE-SEC-GL/);
      assert.match(uiHtml, /Rev\.2/);
      assert.match(uiHtml, /SORANE_SECURITY_DIR/);
      assert.match(uiHtml, /preview-compare\?publication=security/);
    },
  );

  await t.test(
    "syncs registered publication bundle non-destructively to landing page frontmatter (OKF v0.3 §4)",
    async () => {
      const revRow = await f.db
        .prepare("SELECT revision FROM site WHERE id='alpha'")
        .first<{ revision: number }>();
      const opId = randomUUID();
      const res = await editor.post("/api/sites/alpha/cms/publications/security/sync", {
        operationId: opId,
        revision: revRow!.revision,
      });
      assert.equal(res.status, 201);
      const payload = (await res.json()) as { proposal_id: string };
      assert.equal(payload.proposal_id, opId);

      const draftRes = await owner.get(`/api/sites/alpha/proposals/${opId}/draft`);
      assert.equal(draftRes.status, 200);
      const draftBody = (await draftRes.json()) as {
        changes: Array<{ path: string; text: string }>;
      };
      assert.equal(draftBody.changes.length, 1);
      assert.equal(draftBody.changes[0]!.path, "content/security.md");
      const syncedText = draftBody.changes[0]!.text;
      // Untouched comments, x-ibis-* keys, existing summary, and body are preserved
      assert.match(syncedText, /# Preserved OKF header comment/);
      assert.match(syncedText, /title: Security Guidelines # keep comment/);
      assert.match(syncedText, /x-ibis-format: document/);
      assert.match(syncedText, /Existing curated summary\./);
      assert.match(syncedText, /Body prose stays intact\./);
      // Updated version, status, editions, and artifacts are applied
      assert.match(syncedText, /version: 0\.2\.0/);
      assert.match(syncedText, /status: stable/);
      assert.match(syncedText, /spec-ir\.json/);
      assert.match(syncedText, /conformance\.sarif/);
    },
  );

  await t.test(
    "renders side-by-side Web/PDF/Slide preview with strict PUBLIC_ORIGIN frame-src CSP",
    async () => {
      const res = await viewer.get("/sites/alpha/preview-compare?publication=security");
      assert.equal(res.status, 200);
      const csp = res.headers.get("Content-Security-Policy") ?? "";
      assert.match(csp, /frame-src https:\/\/public\.sorane\.example/);
      const html = await res.text();
      assert.match(html, /data-compare-root/);
      assert.match(html, /data-compare-frame="web"/);
      assert.match(html, /data-compare-frame="companion"/);
      assert.match(html, /https:\/\/public\.sorane\.example\/alpha\/security\/toc\.html/);
      assert.match(
        html,
        /https:\/\/public\.sorane\.example\/alpha\/security\/sorane-security-standard\.pdf/,
      );
      assert.match(html, /https:\/\/public\.sorane\.example\/alpha\/security\/slides\//);

      // Candidate preview mode against ready proposal mints preview ticket URL
      const candRes = await publisher.get(
        `/sites/alpha/preview-compare?proposal=${baseProposalId}`,
      );
      assert.equal(candRes.status, 200);
      const candHtml = await candRes.text();
      assert.match(candHtml, /変更案プレビュー/);
      assert.match(
        candHtml,
        new RegExp(`https://public\\.sorane\\.example/preview/${baseProposalId}/`),
      );

      // Article frontmatter compare mode
      const artRes = await editor.get(
        `/sites/alpha/preview-compare?proposal=${baseProposalId}&path=content/security.md`,
      );
      assert.equal(artRes.status, 200);
      const artHtml = await artRes.text();
      assert.match(artHtml, /原稿エディタへ戻る/);
      assert.match(artHtml, /SORANE-SEC-GL/);

      // Review page shows publication bundle summary and side-by-side preview button
      const reviewHtml = await (await publisher.get("/sites/alpha?view=review")).text();
      assert.match(reviewHtml, /出版物バンドル/);
      assert.match(reviewHtml, /Web \/ PDF \/ スライド並置/);

      // Editor page shows publication metadata GUI panel
      const editorHtml = await (
        await editor.get(`/sites/alpha/editor?proposal=${baseProposalId}&path=content/security.md`)
      ).text();
      assert.match(editorHtml, /data-pub-panel/);
      assert.match(editorHtml, /SORANE-SEC-GL/);
      assert.match(editorHtml, /Web \/ PDF \/ スライド並置プレビュー/);
    },
  );
});
