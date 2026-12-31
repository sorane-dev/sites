-- Publication / Edition release bundles (WebPub + PDF/A-3b + EPUB 3.3 + Slides + spec-ir.json + SARIF)
-- managed atomically with verifiable SHA-256 bundle digests and revision snapshots.
CREATE TABLE cms_publication_release (
  site_id TEXT NOT NULL REFERENCES site(id),
  id TEXT NOT NULL CHECK(length(id) BETWEEN 1 AND 80),
  code TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  version TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','review','stable','living','deprecated')),
  tlp TEXT NOT NULL DEFAULT 'CLEAR' CHECK(tlp IN ('CLEAR','GREEN','AMBER','AMBER+STRICT','RED')),
  lang TEXT NOT NULL DEFAULT 'en',
  scope TEXT NOT NULL DEFAULT '',
  landing_path TEXT NOT NULL DEFAULT '',
  mount_path TEXT NOT NULL DEFAULT '',
  source_env TEXT NOT NULL DEFAULT '',
  source_subdir TEXT NOT NULL DEFAULT '',
  artifacts_json TEXT NOT NULL,
  bundle_digest TEXT NOT NULL CHECK(length(bundle_digest) = 64),
  edited_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (site_id, id)
);
CREATE TABLE cms_publication_release_revision (
  site_id TEXT NOT NULL,
  publication_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision >= 1),
  bundle_digest TEXT NOT NULL CHECK(length(bundle_digest) = 64),
  actor TEXT NOT NULL,
  recorded_at INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  PRIMARY KEY (site_id, publication_id, revision),
  FOREIGN KEY (site_id, publication_id) REFERENCES cms_publication_release(site_id, id) ON DELETE CASCADE
);
CREATE INDEX cms_publication_release_site ON cms_publication_release(site_id, updated_at DESC, id);
