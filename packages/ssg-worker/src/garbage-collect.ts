import { sha256 } from "./artifacts.ts";
import { POLICY } from "./manifest.ts";

const digest = /^[a-f0-9]{64}$/;
const graceMs = 7 * 86400_000;
const maxBatch = 500;

export async function collectBuildObjects(
  db: D1DatabaseSession,
  bucket: R2Bucket,
  apply: boolean,
  now = Date.now(),
) {
  // A dedicated bucket and paused, drained build queue are prerequisites.
  if (
    await db
      .prepare("SELECT 1 FROM build_job WHERE status='building' AND lease_until>? LIMIT 1")
      .bind(Math.floor(now / 1000))
      .first()
  )
    throw new Error("builds_in_progress");

  const roots = await db
    .prepare(`
    SELECT candidate_digest AS digest FROM site_publication
    UNION SELECT candidate_digest FROM build_job WHERE status='ready'
    UNION SELECT candidate_digest FROM preview_ticket WHERE expires_at>?
    UNION SELECT a.candidate_digest FROM publication_approval a
      WHERE a.candidate_digest IS NOT NULL AND NOT EXISTS
        (SELECT 1 FROM proposal_redaction r WHERE r.proposal_id=a.proposal_id)
  `)
    .bind(Math.floor(now / 1000))
    .all<{ digest: string }>();
  const live = new Set<string>();
  for (const { digest: id } of roots.results) {
    if (!digest.test(id)) throw new Error("invalid_live_candidate");
    const key = `manifests/${id}`;
    const object = await bucket.get(key);
    if (!object || object.size > 262144) throw new Error("missing_live_manifest");
    const text = await object.text();
    if (sha256(text) !== id) throw new Error("invalid_live_manifest");
    const manifest = JSON.parse(text);
    if (
      manifest?.schema !== 1 ||
      manifest.policy !== POLICY ||
      !Array.isArray(manifest.files) ||
      manifest.files.length > 256 ||
      manifest.files.some(
        (file: { digest?: string } | null) =>
          typeof file?.digest !== "string" || !digest.test(file.digest),
      )
    )
      throw new Error("invalid_live_manifest");
    live.add(key);
    for (const file of manifest.files) live.add(`blobs/${file.digest}`);
  }

  const expired: string[] = [];
  for (const prefix of ["manifests/", "blobs/"]) {
    let cursor: string | undefined;
    do {
      const page = await bucket.list({ prefix, cursor, limit: 1000 });
      for (const { key, uploaded } of page.objects) {
        if (
          digest.test(key.slice(prefix.length)) &&
          !live.has(key) &&
          uploaded.getTime() <= now - graceMs
        )
          expired.push(key);
        if (expired.length === maxBatch) break;
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor && expired.length < maxBatch);
    if (expired.length === maxBatch) break;
  }
  if (apply && expired.length) await bucket.delete(expired);
  return { retained: live.size, eligible: expired.length, deleted: apply ? expired.length : 0 };
}
