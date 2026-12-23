soraneSend Browser Contact Intake Bundle (contact-send.mjs)
===========================================================

Built from sorane-dev/send (`npm run build:contact-bundle`):
- Source repository: https://github.com/sorane-dev/send
- Source commit: 085fdd9 (PR #179)
- Entrypoint: site/contact-embed.js -> protocol/site-contact-intake.ts
- SHA-256: cd1cc527710c7cca7ff79ea5b99a86186a7fa964e5f77027b7a049fb46d01861
- License: MIT OR Apache-2.0

This self-contained ESM bundle performs client-side post-quantum E2EE
(X-Wing KEM + ephemeral ML-DSA-65 sender signature) against an organization's
pinned soraneSend `/.well-known/sorane-send.json` descriptor and relay, and
allows downloading the signed L1 SubmissionReceiptCredential JSON.
