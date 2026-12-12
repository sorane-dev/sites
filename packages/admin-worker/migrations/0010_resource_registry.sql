-- Collection endpoints belong to a provider; publishers cited by an editor
-- are recorded independently on catalogue documents.
CREATE UNIQUE INDEX cms_source_site_id ON cms_source(site_id,id);

CREATE TABLE cms_provider (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES site(id),
  title TEXT NOT NULL,
  homepage TEXT NOT NULL,
  UNIQUE(site_id,homepage),
  UNIQUE(site_id,id)
);

CREATE TABLE cms_source_provider (
  site_id TEXT NOT NULL,
  source_id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  FOREIGN KEY(site_id,source_id) REFERENCES cms_source(site_id,id),
  FOREIGN KEY(site_id,provider_id) REFERENCES cms_provider(site_id,id)
);
CREATE INDEX cms_source_provider_group ON cms_source_provider(site_id,provider_id);

INSERT INTO cms_provider(id,site_id,title,homepage)
SELECT id,site_id,title,substr(homepage,1,instr(homepage||'#','#')-1) FROM cms_source
WHERE id IN (
  SELECT min(id) FROM cms_source GROUP BY site_id,substr(homepage,1,instr(homepage||'#','#')-1)
);

INSERT INTO cms_source_provider(site_id,source_id,provider_id)
SELECT s.site_id,s.id,p.id FROM cms_source s JOIN cms_provider p
ON p.site_id=s.site_id AND p.homepage=substr(s.homepage,1,instr(s.homepage||'#','#')-1);

ALTER TABLE cms_item ADD COLUMN site_id TEXT REFERENCES site(id);
ALTER TABLE cms_item_revision ADD COLUMN run_id TEXT REFERENCES cms_run(id);
ALTER TABLE cms_run ADD COLUMN conflict_count INTEGER NOT NULL DEFAULT 0;

UPDATE cms_item SET site_id=(SELECT site_id FROM cms_source WHERE id=cms_item.source_id);

CREATE UNIQUE INDEX cms_item_site_id ON cms_item(site_id,id);

CREATE TABLE cms_resource (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES site(id),
  canonical_url TEXT NOT NULL,
  first_seen_at INTEGER NOT NULL,
  primary_item_id TEXT,
  UNIQUE(site_id,canonical_url),
  UNIQUE(site_id,id),
  FOREIGN KEY(site_id,primary_item_id) REFERENCES cms_item(site_id,id)
);
CREATE INDEX cms_resource_recent ON cms_resource(site_id,first_seen_at DESC,id DESC);

CREATE TABLE cms_resource_url (
  site_id TEXT NOT NULL,
  url TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  PRIMARY KEY(site_id,url),
  FOREIGN KEY(site_id,resource_id) REFERENCES cms_resource(site_id,id)
);
CREATE INDEX cms_resource_url_resource ON cms_resource_url(resource_id);

CREATE TABLE cms_resource_item (
  site_id TEXT NOT NULL,
  item_id TEXT PRIMARY KEY,
  resource_id TEXT NOT NULL,
  FOREIGN KEY(site_id,item_id) REFERENCES cms_item(site_id,id),
  FOREIGN KEY(site_id,resource_id) REFERENCES cms_resource(site_id,id)
);
CREATE INDEX cms_resource_item_resource ON cms_resource_item(resource_id);

CREATE TABLE cms_resource_document (
  site_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  PRIMARY KEY(site_id,document_id),
  FOREIGN KEY(site_id,document_id) REFERENCES cms_document(site_id,id),
  FOREIGN KEY(site_id,resource_id) REFERENCES cms_resource(site_id,id)
);
CREATE INDEX cms_resource_document_resource ON cms_resource_document(resource_id);

CREATE TABLE cms_crawl_conflict (
  run_id TEXT NOT NULL REFERENCES cms_run(id),
  external_id TEXT NOT NULL,
  url TEXT NOT NULL,
  site_id TEXT NOT NULL,
  existing_resource_id TEXT NOT NULL,
  conflicting_resource_id TEXT NOT NULL,
  PRIMARY KEY(run_id,external_id),
  FOREIGN KEY(site_id,existing_resource_id) REFERENCES cms_resource(site_id,id),
  FOREIGN KEY(site_id,conflicting_resource_id) REFERENCES cms_resource(site_id,id)
);

CREATE TABLE cms_document_revision (
  site_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  resource_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  recorded_at INTEGER NOT NULL,
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot) AND json_type(snapshot)='object'),
  PRIMARY KEY(site_id,document_id,revision),
  FOREIGN KEY(site_id,document_id) REFERENCES cms_document(site_id,id),
  FOREIGN KEY(site_id,resource_id) REFERENCES cms_resource(site_id,id)
);

-- Ignore fragments for identity; the original version and deep link are kept.
-- IDs of news, source entries, proposals and public paths are unchanged.
INSERT INTO cms_resource(id,site_id,canonical_url,first_seen_at)
SELECT lower(hex(randomblob(32))),site_id,url,min(observed_at)
FROM (
  SELECT i.site_id, substr(v.url,1,instr(v.url||'#','#')-1) AS url,
         coalesce((SELECT min(old.observed_at) FROM cms_item_revision old WHERE old.item_id=i.id),i.changed_at) AS observed_at
  FROM cms_item i JOIN cms_item_revision v ON v.item_id=i.id AND v.digest=i.current_revision
  UNION ALL
  SELECT d.site_id,substr(d.url,1,instr(d.url||'#','#')-1),unixepoch(d.checked_on)
  FROM cms_document d
) GROUP BY site_id,url;

INSERT INTO cms_resource_url(site_id,url,resource_id)
SELECT site_id,canonical_url,id FROM cms_resource;

INSERT INTO cms_resource_item(site_id,item_id,resource_id)
SELECT i.site_id,i.id,u.resource_id
FROM cms_item i JOIN cms_item_revision v ON v.item_id=i.id AND v.digest=i.current_revision
JOIN cms_resource_url u ON u.site_id=i.site_id AND u.url=substr(v.url,1,instr(v.url||'#','#')-1);

INSERT INTO cms_resource_url(site_id,url,resource_id)
SELECT site_id,url,min(resource_id) FROM (
  SELECT m.site_id,substr(v.url,1,instr(v.url||'#','#')-1) AS url,m.resource_id
  FROM cms_resource_item m JOIN cms_item_revision v ON v.item_id=m.item_id
) GROUP BY site_id,url HAVING count(DISTINCT resource_id)=1
ON CONFLICT(site_id,url) DO NOTHING;

UPDATE cms_resource SET primary_item_id=(
  SELECT m.item_id FROM cms_resource_item m JOIN cms_item i ON i.id=m.item_id
  WHERE m.resource_id=cms_resource.id
  ORDER BY EXISTS(SELECT 1 FROM cms_news_revision n WHERE n.item_id=i.id) DESC,i.changed_at,i.id
  LIMIT 1
);

INSERT INTO cms_resource_document(site_id,document_id,resource_id)
SELECT d.site_id,d.id,u.resource_id FROM cms_document d
JOIN cms_resource_url u ON u.site_id=d.site_id AND u.url=substr(d.url,1,instr(d.url||'#','#')-1);

INSERT INTO cms_document_revision(site_id,document_id,revision,resource_id,actor,recorded_at,snapshot)
SELECT d.site_id,d.id,1,m.resource_id,d.edited_by,unixepoch(d.checked_on),
  json_object('id',d.id,'title',d.title,'publisher',d.publisher,'url',d.url,'version',d.version,
    'kind',d.kind,'state',d.state,'document_date',d.document_date,'checked_on',d.checked_on,'description',d.description)
FROM cms_document d JOIN cms_resource_document m ON m.site_id=d.site_id AND m.document_id=d.id;
