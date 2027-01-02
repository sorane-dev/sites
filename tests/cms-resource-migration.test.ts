import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

test("0010 preserves existing CMS article IDs and combines provenance only within a site", () => {
  const directory = new URL("../packages/admin-worker/migrations/", import.meta.url);
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON");
    for (const name of readdirSync(directory)
      .filter((name) => name.endsWith(".sql") && name < "0010")
      .sort()) {
      db.exec(readFileSync(new URL(name, directory), "utf8"));
    }
    db.exec(`
      INSERT INTO site(id,title,artifact_namespace,artifact_repository,created_at)
      VALUES ('pqc','PQC','test','pqc',1),('other','Other','test','other',1);
      INSERT INTO cms_source(id,site_id,title,homepage,feed_url,created_by) VALUES
        ('alpha','pqc','Official feed','https://example.test/news#feeds','https://example.test/atom.xml','editor'),
        ('mirror','pqc','Second feed','https://example.test/news','https://example.test/rss.xml','editor'),
        ('external','other','Another site','https://example.test/news','https://example.test/atom.xml','owner');
      INSERT INTO cms_item(id,source_id,external_id,current_revision,changed_at) VALUES
        ('feed-a','alpha','1','digest-a',100),('feed-b','mirror','x','digest-b',110),
        ('feed-c','external','1','digest-c',100);
      INSERT INTO cms_item_revision(item_id,digest,title,url,source_at,observed_at) VALUES
        ('feed-a','digest-a','Original','https://example.test/release',NULL,100),
        ('feed-b','old-b','Before the move','https://example.test/prior',NULL,90),
        ('feed-b','digest-b','Mirrored','https://example.test/release#notes',NULL,110),
        ('feed-c','digest-c','Original','https://example.test/release',NULL,100);
      INSERT INTO cms_news_revision(item_id,revision,source_revision,title,body,edited_by,edited_at,event_date)
        VALUES ('feed-b',1,'digest-b','Existing published path','Body','editor',120,'2026-12-02');
      INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES
        ('existing-proposal','pqc','editor','proposal.submit','{}',1,121);
      INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,created_at)
        VALUES ('existing-proposal','pqc',printf('%040d',1),'Existing proposed edition','editor',121);
      INSERT INTO cms_proposal(proposal_id,item_id,news_revision) VALUES ('existing-proposal','feed-b',1);
      INSERT INTO cms_document(id,site_id,title,publisher,url,version,kind,state,checked_on,description,edited_by)
        VALUES ('reference','pqc','Curated','Publisher','https://example.test/release#current','1','標準','現行','2026-12-12','A reference','owner');
    `);
    db.exec(readFileSync(new URL("0010_resource_registry.sql", directory), "utf8"));
    const resource = db.prepare("SELECT * FROM cms_resource WHERE site_id='pqc'").get()!;
    assert.equal(resource.canonical_url, "https://example.test/release");
    assert.equal(resource.first_seen_at, 90);
    assert.equal(resource.primary_item_id, "feed-b");
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM cms_resource WHERE site_id='pqc'").get()!.n,
      1,
    );
    assert.notEqual(
      db.prepare("SELECT id FROM cms_resource WHERE site_id='other'").get()!.id,
      resource.id,
    );
    assert.equal(
      db
        .prepare("SELECT resource_id FROM cms_resource_url WHERE url='https://example.test/prior'")
        .get()!.resource_id,
      resource.id,
    );
    assert.equal(
      db
        .prepare("SELECT resource_id FROM cms_resource_document WHERE document_id='reference'")
        .get()!.resource_id,
      resource.id,
    );
    assert.equal(
      db
        .prepare(
          "SELECT json_extract(snapshot,'$.publisher') AS publisher FROM cms_document_revision WHERE document_id='reference'",
        )
        .get()!.publisher,
      "Publisher",
    );
    assert.equal(
      db
        .prepare(
          "SELECT count(DISTINCT provider_id) AS n FROM cms_source_provider WHERE site_id='pqc'",
        )
        .get()!.n,
      1,
    );
    assert.equal(
      db.prepare("SELECT item_id FROM cms_proposal WHERE proposal_id='existing-proposal'").get()!
        .item_id,
      "feed-b",
    );
    assert.equal(
      db.prepare("SELECT source_revision FROM cms_news_revision WHERE item_id='feed-b'").get()!
        .source_revision,
      "digest-b",
    );
    assert.throws(
      () =>
        db
          .prepare(
            "INSERT INTO cms_resource_url VALUES ('other','https://example.test/cross-site',?)",
          )
          .run(resource.id),
      /FOREIGN KEY/,
    );
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    db.close();
  }
});
