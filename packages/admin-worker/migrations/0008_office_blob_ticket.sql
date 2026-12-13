CREATE TABLE office_blob_ticket (
  token_hash TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL REFERENCES rp_session(token_hash) ON DELETE CASCADE,
  site_id TEXT NOT NULL REFERENCES site(id),
  proposal_id TEXT NOT NULL REFERENCES proposal(id),
  path TEXT NOT NULL,
  actor_sub TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX office_blob_ticket_expiry ON office_blob_ticket(expires_at);
