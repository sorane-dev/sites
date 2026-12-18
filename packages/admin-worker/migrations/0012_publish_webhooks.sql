-- Operator-configured publish notification webhooks / WebSub hubs.
-- Triggered atomically on publication approval; owner role re-verified before delivery.
CREATE TABLE publish_webhook_policy (
  site_id TEXT NOT NULL REFERENCES site(id),
  policy_id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  endpoint_url TEXT NOT NULL,
  secret_hmac TEXT,
  format TEXT NOT NULL DEFAULT 'webhook' CHECK(format IN ('webhook','websub')),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(site_id,owner_sub) REFERENCES site_member(site_id,sub) ON DELETE CASCADE
);
CREATE TABLE publish_webhook_delivery (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  approval_id TEXT NOT NULL REFERENCES publication_approval(id) ON DELETE CASCADE,
  policy_id TEXT NOT NULL,
  candidate_digest TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','sent','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL,
  lease_token TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  delivered_at INTEGER
);
CREATE INDEX publish_webhook_due ON publish_webhook_delivery(state,next_at,lease_until);
CREATE TRIGGER publish_webhook_enqueue AFTER INSERT ON publication_approval
BEGIN
  INSERT INTO publish_webhook_delivery(id,site_id,approval_id,policy_id,candidate_digest,next_at)
  SELECT NEW.id || ':' || p.policy_id, NEW.site_id, NEW.id, p.policy_id, NEW.candidate_digest, NEW.approved_at
  FROM publish_webhook_policy p
  WHERE p.site_id=NEW.site_id AND p.enabled=1
  AND EXISTS(SELECT 1 FROM site_member m WHERE m.site_id=p.site_id AND m.sub=p.owner_sub AND m.role='owner');
END;
