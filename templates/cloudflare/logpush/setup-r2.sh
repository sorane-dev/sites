#!/usr/bin/env bash
# Enable Cloudflare Logpush (http_requests) → R2 for a sorane site zone.
# Requires: curl, jq, CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, ZONE_ID,
#           R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
set -euo pipefail

API="https://api.cloudflare.com/client/v4"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FIELDS_FILE="${SCRIPT_DIR}/fields.json"

: "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID}"
: "${ZONE_ID:?Set ZONE_ID (Cloudflare zone for your custom domain)}"
: "${R2_BUCKET:?Set R2_BUCKET (destination bucket name)}"
: "${R2_ACCESS_KEY_ID:?Set R2_ACCESS_KEY_ID (R2 API token Access Key ID)}"
: "${R2_SECRET_ACCESS_KEY:?Set R2_SECRET_ACCESS_KEY (R2 API token Secret Access Key)}"

if ! command -v jq >/dev/null 2>&1; then
  echo "jq is required" >&2
  exit 1
fi

if [[ ! "$CLOUDFLARE_ACCOUNT_ID" =~ ^[0-9a-f]{32}$ ]]; then
  echo "Invalid CLOUDFLARE_ACCOUNT_ID (expected 32 lowercase hex chars)" >&2
  exit 1
fi
if [[ ! "$ZONE_ID" =~ ^[0-9a-f]{32}$ ]]; then
  echo "Invalid ZONE_ID (expected 32 lowercase hex chars)" >&2
  exit 1
fi
if [[ "$CLOUDFLARE_API_TOKEN" =~ [[:cntrl:]\"\\] ]]; then
  echo "Invalid CLOUDFLARE_API_TOKEN (must not contain control characters, quotes, or backslashes)" >&2
  exit 1
fi
if [[ ! "$R2_BUCKET" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]]; then
  echo "Invalid R2_BUCKET name" >&2
  exit 1
fi

FIELDS="$(jq -c . "$FIELDS_FILE")"
JOB_NAME="${LOGPUSH_JOB_NAME:-sorane-http-requests-r2}"
R2_PATH_PREFIX="${R2_PATH_PREFIX:-access-logs}"
if [[ ! "$R2_PATH_PREFIX" =~ ^[A-Za-z0-9._/-]+$ || "$R2_PATH_PREFIX" == *".."* ]]; then
  echo "Invalid R2_PATH_PREFIX" >&2
  exit 1
fi

ENC_ACCESS_KEY="$(jq -rn --arg v "$R2_ACCESS_KEY_ID" '$v|@uri')"
ENC_SECRET_KEY="$(jq -rn --arg v "$R2_SECRET_ACCESS_KEY" '$v|@uri')"

# CF R2 Logpush destination_conf (see developers.cloudflare.com/logs/.../r2/)
DEST_CONF="r2://${R2_BUCKET}/${R2_PATH_PREFIX}/{DATE}?account-id=${CLOUDFLARE_ACCOUNT_ID}&access-key-id=${ENC_ACCESS_KEY}&secret-access-key=${ENC_SECRET_KEY}"

echo "Creating Logpush job '${JOB_NAME}' (zone ${ZONE_ID} → R2 ${R2_BUCKET}/${R2_PATH_PREFIX}/{DATE})..."

PAYLOAD="$(jq -n \
  --arg name "$JOB_NAME" \
  --arg dest "$DEST_CONF" \
  --argjson fields "$FIELDS" \
  '{
    name: $name,
    dataset: "http_requests",
    enabled: true,
    output_options: {
      field_names: $fields,
      timestamp_format: "rfc3339",
      sample_rate: 1
    },
    destination_conf: $dest
  }')"

RESP="$(curl -sS --proto '=https' --tlsv1.2 \
  -K <(printf 'header = "Authorization: Bearer %s"\n' "$CLOUDFLARE_API_TOKEN") \
  -X POST "${API}/zones/${ZONE_ID}/logpush/jobs" \
  -H "Content-Type: application/json" \
  --data-binary @- <<<"$PAYLOAD")"

if echo "$RESP" | jq -e '.success == true' >/dev/null 2>&1; then
  echo "Logpush job created:"
  echo "$RESP" | jq '.result | {id, dataset, enabled}'
else
  echo "Logpush API error:" >&2
  echo "$RESP" | jq '{success, errors, messages}' >&2 2>/dev/null || echo "Logpush API returned non-JSON error" >&2
  exit 1
fi