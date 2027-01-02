import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { COMMIT, fixture, now } from "./helpers/admin-fixture.ts";

test("reviewPage renders AI FAQ curation badges, diffs, warnings, and escapes XSS via real Worker", async (t) => {
  const f = await fixture(t);
  await f.seedSite("alpha", { owner: "owner", publisher: "publisher" });
  const owner = await f.login("owner");

  const pubProposal = randomUUID();
  const pubApproval = randomUUID();
  const subProposal = randomUUID();

  const publishedGov = JSON.stringify({
    schema: 1,
    usagePolicy: null,
    mcpEnabled: false,
    outputs: {
      dcatJsonld: false,
      dcatTurtle: false,
      datapackage: false,
      odrl: false,
      tdmrep: false,
      faqData: true,
      okfc: false,
      portalPointer: false,
    },
    faqCuration: {
      totalFiles: 5,
      totalEntries: 12,
      aiGeneratedCount: 0,
      unverifiedCount: 0,
      warningCount: 0,
    },
  });
  const candidateGov = JSON.stringify({
    schema: 1,
    usagePolicy: null,
    mcpEnabled: false,
    outputs: {
      dcatJsonld: false,
      dcatTurtle: false,
      datapackage: false,
      odrl: false,
      tdmrep: false,
      faqData: true,
      okfc: true,
      portalPointer: true,
    },
    faqCuration: {
      totalFiles: 6,
      totalEntries: 14,
      aiGeneratedCount: 2,
      unverifiedCount: 1,
      warningCount: 1,
      evalPassed: false,
      top1Rate: 0.72,
      outOfScopeRate: 1.0,
      changedFiles: ["docs/faq/new.md", "docs/faq/<script>alert(1)</script>.md"],
    },
  });

  const ts = now();
  await f.db.batch([
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','owner','proposal.submit','{}',1,?)",
      )
      .bind(pubProposal, ts - 60),
    f.db
      .prepare(
        "INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,created_at,expected_repository_id,state) VALUES(?,'alpha',?,'Published baseline','owner',?,'immutable-repository-id','approved')",
      )
      .bind(pubProposal, COMMIT, ts - 60),
    f.db
      .prepare(
        "INSERT INTO build_job(proposal_id,attempt,status,candidate_digest,engine_id,file_count,total_bytes,governance_summary,completed_at) VALUES(?,1,'ready',?,?,10,1024,?,?)",
      )
      .bind(pubProposal, "a".repeat(64), "e".repeat(64), publishedGov, ts - 55),
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','publisher','proposal.approve','{}',2,?)",
      )
      .bind(pubApproval, ts - 50),
    f.db
      .prepare(
        "INSERT INTO publication_approval(id,proposal_id,site_id,commit_id,approved_by,approved_at,candidate_digest,tree_hash,engine_id) VALUES(?,?,'alpha',?,'publisher',?,?,?,?)",
      )
      .bind(
        pubApproval,
        pubProposal,
        COMMIT,
        ts - 50,
        "a".repeat(64),
        "c".repeat(40),
        "e".repeat(64),
      ),
    f.db
      .prepare(
        "INSERT INTO site_publication(site_id,approval_id,proposal_id,candidate_digest,published_at) VALUES('alpha',?,?,?,?)",
      )
      .bind(pubApproval, pubProposal, "a".repeat(64), ts - 50),
    f.db
      .prepare(
        "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','owner','proposal.submit','{}',3,?)",
      )
      .bind(subProposal, ts),
    f.db
      .prepare(
        "INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,created_at,expected_repository_id,state) VALUES(?,'alpha',?,'AI FAQ proposal','owner',?,'immutable-repository-id','submitted')",
      )
      .bind(subProposal, COMMIT, ts),
    f.db
      .prepare(
        "INSERT INTO build_job(proposal_id,attempt,status,candidate_digest,engine_id,file_count,total_bytes,governance_summary,completed_at) VALUES(?,1,'ready',?,?,12,2048,?,?)",
      )
      .bind(subProposal, "b".repeat(64), "e".repeat(64), candidateGov, ts),
  ]);

  const res = await owner.get("/sites/alpha?view=review");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /FAQ JSON/);
  assert.match(html, /OKFC/);
  assert.match(html, /Portal Pointer/);
  assert.match(html, /公開プロトコル構成が変更されています/);
  assert.match(html, /AI FAQ 調製レビュー/);
  assert.match(html, /項目: 14件/);
  assert.match(html, /AI生成: 2件/);
  assert.match(html, /未承認: 1件/);
  assert.match(html, /公開中との FAQ 差分：/);
  assert.match(html, /12件 → 14件/);
  assert.match(html, /verified 未設定/);
  assert.match(html, /基準未達/);
  assert.match(html, /Top-1 72\.0%/);
  assert.match(html, /OOS 100\.0%/);
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
});
