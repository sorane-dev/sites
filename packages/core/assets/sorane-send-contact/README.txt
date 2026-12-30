soraneSend Browser Contact Intake Bundle (contact-send.mjs)
===========================================================

Built from sorane-dev/send (`npm run build:contact-bundle`):
- Source repository: https://github.com/sorane-dev/send
- Source commit: 2e9c4db (main)
- Entrypoint: site/contact-embed.js -> protocol/site-contact-intake.ts
- SHA-256: 0b408ca918f18e9cc0016ce87655873112484a3f3bcba8b2400b824eebf99381
- License: MIT OR Apache-2.0

This self-contained ESM bundle performs client-side post-quantum E2EE
(X-Wing KEM + ephemeral ML-DSA-65 sender signature) against an organization's
pinned soraneSend `/.well-known/sorane-send.json` descriptor and relay, and
allows downloading the signed L1 SubmissionReceiptCredential JSON.
