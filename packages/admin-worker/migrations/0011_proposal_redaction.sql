CREATE TABLE proposal_redaction (
  proposal_id TEXT PRIMARY KEY REFERENCES proposal(id),
  actor_sub TEXT NOT NULL,
  redacted_at INTEGER NOT NULL
);

DROP TRIGGER proposal_draft_retained;
CREATE TRIGGER proposal_draft_retained BEFORE DELETE ON proposal_draft
WHEN NOT EXISTS (SELECT 1 FROM proposal_redaction WHERE proposal_id=OLD.proposal_id)
BEGIN SELECT RAISE(ABORT, 'content draft is retained'); END;

CREATE TRIGGER proposal_redaction_protected BEFORE INSERT ON proposal_redaction
WHEN EXISTS (SELECT 1 FROM site_publication WHERE proposal_id=NEW.proposal_id)
  OR EXISTS (SELECT 1 FROM build_job WHERE proposal_id=NEW.proposal_id AND status='building')
BEGIN SELECT RAISE(ABORT, 'proposal is live'); END;

CREATE TRIGGER proposal_redaction_apply AFTER INSERT ON proposal_redaction
BEGIN
  DELETE FROM preview_ticket WHERE proposal_id=NEW.proposal_id;
  DELETE FROM office_blob_ticket WHERE proposal_id=NEW.proposal_id;
  DELETE FROM proposal_draft WHERE proposal_id=NEW.proposal_id;
  DELETE FROM build_job WHERE proposal_id=NEW.proposal_id;
END;
