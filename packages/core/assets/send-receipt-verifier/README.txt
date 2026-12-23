soraneSend Offline PQC Receipt Verifier Bundle (send-receipt-verifier.mjs)
==========================================================================

Built from sorane-dev/send (`npm run build:receipt-verifier-bundle`):
- Source repository: https://github.com/sorane-dev/send
- Source commit: 3426aaa (PR #180)
- Entrypoint: site/receipt-verifier-embed.js -> protocol/site-receipt-verifier.ts
- SHA-256: 1f608671530ddc080068b9d2c7abca47557511e14feb80acb45a0babca527852
- License: MIT OR Apache-2.0

This self-contained CSP-strict ESM bundle verifies 3-layer `soraneSend`
receipt evidence bundles (`sorane.delivery.receipt_bundle.v1`) and standalone
L1/L2/L3 W3C receipt credentials (`ML-DSA-65` / `ML-DSA-87` / `SLH-DSA` /
`ES256` + PQC timestamp evidence) strictly inside the browser with zero
network requests, and exports `soraneMark`-compatible Markdown and printable
HTML delivery certificates.
