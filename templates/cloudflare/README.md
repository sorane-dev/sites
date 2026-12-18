# Cloudflare access logs stack (sorane)

Zone-level HTTP access logs for sorane sites on **Cloudflare Pages**. No analytics JavaScript is added to HTML — logging runs at the CDN edge via **Logpush**.

## Prerequisites

| Item | Notes |
|------|--------|
| Cloudflare account | Pages project already deploys `dist/` |
| Custom domain | Zone proxied through Cloudflare (orange cloud) |
| R2 bucket | Log archive destination (recommended) |
| API token | `Logs:Edit`, `Zone:Read`, `Account:Read`, `R2:Edit` |
| R2 API token | Access Key ID + Secret Access Key (`Edit` permission) for Logpush destination |

## 1. Enable sorane hosting hook

In `sorane.yaml`:

```yaml
site:
  base_url: https://www.example.go.jp/
  hosting:
    provider: cloudflare
    cloudflare:
      pages_project: my-site
      zone_name: www.example.go.jp
      web_analytics: true
      logpush:
        destination: r2
        r2_bucket: my-site-access-logs
        exclude_paths:
          - /assets/search/lib/
```

After `sorane build`, `dist/ops/cloudflare.json` documents the site for operators and agents (`llms.txt` links to it).

## 2. Create R2 bucket

```bash
export CLOUDFLARE_ACCOUNT_ID=...
npx wrangler r2 bucket create my-site-access-logs
```

Or use `logpush/setup-r2.sh` (see below).

## 3. Enable Logpush (`http_requests`)

Use the Cloudflare dashboard (**Analytics & Logs → Logpush**) or API:

```bash
export CLOUDFLARE_API_TOKEN=...
export CLOUDFLARE_ACCOUNT_ID=...
export ZONE_ID=...          # zone for zone_name
export R2_BUCKET=my-site-access-logs
export R2_ACCESS_KEY_ID=...       # R2 → Manage R2 API Tokens
export R2_SECRET_ACCESS_KEY=...
./logpush/setup-r2.sh
```

Optional: `R2_PATH_PREFIX` (default `access-logs`) and `LOGPUSH_JOB_NAME` override the R2 path and job name.

The script creates an R2 Logpush job for dataset `http_requests` with fields from `logpush/fields.json` (aligned with `ops/cloudflare.json` `recommended_fields`).

## 4. Web Analytics (optional, free)

**Pages sites:** Workers & Pages → your project → **Metrics** → **Enable** Web Analytics. Cloudflare injects the beacon on the next deploy; sorane does not add it to Markdown/HTML source.

Do not confuse with **zone HTTP Traffic** (Analytics & Logs): page views and visits on that screen require **Pro**. The free tier still shows requests, bandwidth, and unique visitors at the edge.

## 5. Verify

1. `curl -s https://www.example.go.jp/ops/cloudflare.json | jq .`
2. Generate test traffic, then confirm objects appear under the R2 bucket prefix (typically within minutes).
3. Exclude high-volume static paths via `logpush.exclude_paths` in `sorane.yaml` (merged with `site.findability.disallow`).

## Files

| Path | Purpose |
|------|---------|
| `logpush/fields.json` | Logpush field list for `http_requests` |
| `logpush/setup-r2.sh` | Create R2 destination + Logpush job |
| `static/_headers` | Optional security headers (copy to site `static/_headers`) |
| `functions/_middleware.ts` | Optional Pages Functions adapter (`@sorane/core/pages-adapter`: Content Negotiation + `/_mcp`) |
| `wrangler.jsonc` | Reference wrangler config (R2 bucket management) |

## Content Negotiation & Remote MCP on Pages Functions (optional)

Static Cloudflare Pages deployments can enable RFC 9110 `Accept` Content Negotiation (`text/markdown`, `text/turtle`, `application/ld+json`) and the read-only JSON-RPC 2.0 MCP endpoint (`POST /_mcp`) by copying `functions/_middleware.ts` into the Pages repository's `functions/_middleware.ts`.

`@sorane/core/pages-adapter` uses Web Standards APIs only (`env.ASSETS`, `Request`/`Response`) with zero `node:*` dependencies. Browser requests (`Accept: text/html`) pass straight through `context.next()` without extra asset fetches, and `POST /_contact` passes through untouched.

## CI

Site deploy stays in `template/site/.github/workflows/pages.yml`. Logpush is a **one-time zone setup**, not per-deploy. Re-run `setup-r2.sh` only when rotating destinations or fields.

## TLS 1.3 & Post-Quantum Cryptography (PQC) Baseline

To align edge transport with ONCD/NSA/CISA CNSA 2.0 & PQC readiness guidance, configure these zone-level **SSL/TLS** settings in Cloudflare alongside `static/_headers` (which sends HSTS, COOP, and CORP):

- **Minimum TLS Version:** `TLS 1.3` (disable TLS 1.0/1.1/1.2 unless an external legacy client explicitly requires TLS 1.2).
- **Always Use HTTPS:** `Enabled` + **Automatic HTTPS Rewrites:** `Enabled`.
- **HSTS (Edge Certificates):** `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (also emitted by `static/_headers`).
- **Post-Quantum Key Agreement (`X25519MLKEM768`):** Keep Cloudflare's default TLS 1.3 hybrid post-quantum key encapsulation enabled.
- **Auditability:** `logpush/fields.json` includes `ClientSSLProtocol` and `ClientSSLCipher` so Logpush `http_requests` records reveal any residual non-TLS 1.3 or non-PQC connections.
