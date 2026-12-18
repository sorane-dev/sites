-- Allow owner-only publish webhook policy actions in admin_operation audit log.
PRAGMA defer_foreign_keys = ON;
CREATE TABLE admin_operation_new (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES site(id),
  actor_sub TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('member.set','member.remove','proposal.submit','proposal.approve','webhook.set','webhook.remove')),
  payload TEXT NOT NULL,
  site_revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  actor_kind TEXT NOT NULL DEFAULT 'human' CHECK(actor_kind IN ('human','artifacts'))
);
INSERT INTO admin_operation_new(id,site_id,actor_sub,action,payload,site_revision,created_at,actor_kind)
  SELECT id,site_id,actor_sub,action,payload,site_revision,created_at,actor_kind FROM admin_operation;
DROP TABLE admin_operation;
ALTER TABLE admin_operation_new RENAME TO admin_operation;
CREATE INDEX admin_operation_site ON admin_operation(site_id, created_at);
CREATE TRIGGER artifacts_operation_scope BEFORE INSERT ON admin_operation
WHEN NEW.actor_kind='artifacts' AND NEW.action<>'proposal.submit'
BEGIN SELECT RAISE(ABORT, 'Artifacts can only submit proposals'); END;
