# sorane public Worker

Serves the exact R2 candidate selected by an audited D1 publication pointer at
`PUBLIC_ORIGIN/:siteId/`. `/preview/:proposalId/:ticket/` serves a candidate only
while its short-lived ticket, RP session and site membership remain valid.
GET/HEAD only; manifests and file bytes are verified before responding.

Deploy this on an origin separate from the admin Worker. It has no Mikaki private
key or Artifacts binding. See the [pipeline runbook](../ssg-worker/README.md) for
shared configuration, supported build features and local verification.

## Optional Zero-Trust Revocation & TSA Proxy (`/api/revocation`, `/api/tsa`)

Both `worker.ts` and `pages-contact.ts` support opt-in same-origin CRL/OCSP/AIA
revocation and hash-only RFC 3161 TSA proxy endpoints for the `@sorane/xml`
Strict-CSP viewer (`viewer-strict`). Both routes remain disabled (404) unless
their operator-pinned allowlist environment variables are explicitly configured:

- `REVOCATION_CRL_URLS` (comma-separated allowlisted CRL URLs)
- `REVOCATION_CRL_MAP_JSON` (JSON map of 64-hex cert SHA-256 → CRL URL(s))
- `OCSP_RESPONDERS_JSON` (JSON map of allowlisted responder ID → OCSP URL)
- `AIA_ISSUERS_JSON` (JSON map of allowlisted issuer ID → intermediate CA DER URL)
- `TSA_RESPONDERS_JSON` (JSON map of allowlisted TSA ID → RFC 3161 TSA URL)

Clients never pass upstream URLs; all upstream fetches enforce `redirect: "error"`,
strict byte caps, and 15 s timeouts, and returned DER blobs are verified client-side
in Rust/WebAssembly.
