CREATE TABLE cms_source (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES site(id),
  title TEXT NOT NULL,
  homepage TEXT NOT NULL,
  feed_url TEXT NOT NULL,
  created_by TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  next_at INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  last_success INTEGER,
  failures INTEGER NOT NULL DEFAULT 0,
  etag TEXT,
  last_modified TEXT,
  UNIQUE(site_id,feed_url)
);
CREATE INDEX cms_source_due ON cms_source(enabled,next_at);

CREATE TABLE cms_run (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES cms_source(id),
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  outcome TEXT NOT NULL CHECK(outcome IN ('running','changed','unchanged','failed')),
  changed_count INTEGER NOT NULL DEFAULT 0,
  error TEXT
);
CREATE INDEX cms_run_source ON cms_run(source_id,started_at DESC);

CREATE TABLE cms_item (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES cms_source(id),
  external_id TEXT NOT NULL,
  current_revision TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  UNIQUE(source_id,external_id)
);
CREATE INDEX cms_item_source ON cms_item(source_id,changed_at DESC);

CREATE TABLE cms_item_revision (
  item_id TEXT NOT NULL REFERENCES cms_item(id),
  digest TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  source_at TEXT,
  observed_at INTEGER NOT NULL,
  PRIMARY KEY(item_id,digest)
);

CREATE TABLE cms_news_revision (
  item_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  source_revision TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at INTEGER NOT NULL,
  event_date TEXT NOT NULL,
  PRIMARY KEY(item_id,revision),
  FOREIGN KEY(item_id,source_revision) REFERENCES cms_item_revision(item_id,digest)
);

CREATE TABLE cms_proposal (
  proposal_id TEXT PRIMARY KEY REFERENCES proposal(id),
  item_id TEXT,
  news_revision INTEGER,
  base_approval_id TEXT REFERENCES publication_approval(id),
  CHECK((item_id IS NULL) = (news_revision IS NULL)),
  FOREIGN KEY(item_id,news_revision) REFERENCES cms_news_revision(item_id,revision)
);

CREATE TABLE cms_policy (
  site_id TEXT PRIMARY KEY REFERENCES site(id),
  news_since TEXT CHECK(news_since IS NULL OR length(news_since)=10)
);

CREATE TABLE cms_document (
  id TEXT NOT NULL,
  site_id TEXT NOT NULL REFERENCES site(id),
  title TEXT NOT NULL,
  publisher TEXT NOT NULL,
  url TEXT NOT NULL,
  version TEXT NOT NULL,
  kind TEXT NOT NULL,
  state TEXT NOT NULL,
  document_date TEXT,
  checked_on TEXT NOT NULL,
  description TEXT NOT NULL,
  edited_by TEXT NOT NULL,
  PRIMARY KEY(site_id,id),
  UNIQUE(site_id,url)
);
