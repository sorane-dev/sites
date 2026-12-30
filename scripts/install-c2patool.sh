#!/usr/bin/env bash
# Install c2patool Linux x86_64 binary to /usr/local/bin (CI).
set -euo pipefail
C2PA_VER="${C2PA_VER:-0.27.23}"
C2PA_SHA256="${C2PA_SHA256:-7b8a09f85eeb4c8fe96ce00ffb6985209ebbb05fc39d6c13224a8b33547ba2a4}"
if [[ ! "$C2PA_VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z]+)*$ ]]; then
  echo "Invalid C2PA_VER: $C2PA_VER" >&2
  exit 1
fi
if [[ ! "$C2PA_SHA256" =~ ^[0-9a-f]{64}$ ]]; then
  echo "Invalid C2PA_SHA256" >&2
  exit 1
fi
ARCHIVE="c2patool-v${C2PA_VER}-x86_64-unknown-linux-gnu.tar.gz"
URL="https://github.com/contentauth/c2pa-rs/releases/download/c2patool-v${C2PA_VER}/${ARCHIVE}"
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT
curl -fsSL --proto '=https' --tlsv1.2 "$URL" -o "${tmpdir}/${ARCHIVE}"
echo "${C2PA_SHA256}  ${tmpdir}/${ARCHIVE}" | sha256sum -c -
tar -xzf "${tmpdir}/${ARCHIVE}" -C "$tmpdir" c2patool/c2patool
install -m 0755 "${tmpdir}/c2patool/c2patool" /usr/local/bin/c2patool
c2patool --version