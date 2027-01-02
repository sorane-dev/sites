# Checking books before publication

The product site uses the checked-out Sorane Mark and Typeset sources to build
books. The Pages workflow records both commit IDs in the site evidence and
verifies them again before deployment. A new renderer commit triggers a rebuild
on the next drift check, including when no schema changed.

## Check a local site build

Use the final site output after the publication manifest has been exported.
On Linux with Node.js, Java 21, curl, sha256sum and unzip available, run the
following commands from this checkout.

```sh
validators="$(mktemp -d)"
bash scripts/install-publication-validators.sh "$validators"
VERAPDF_BIN="$validators/verapdf/verapdf" \
EPUBCHECK_JAR="$validators/epubcheck-5.4.0/epubcheck.jar" \
node scripts/verify-publications.mjs --dist portfolio/dist
```

The installer checks both archives against pinned SHA-256 digests. The checker
reads `data/publications-manifest.json` and verifies file sizes and hashes for
the 11 required PDF/EPUB pairs and any additional declared book pairs. The
legacy textbook paths redirect to `books/security`. Slide decks are outside
the book profiles.

- veraPDF 1.30.4 must report a completed, compliant job for every file under
  each of the PDF/A-3b and PDF/UA-1 profiles.
- EPUBCheck 5.4.0 errors and warnings block publication. Check the reported
  XHTML location in the source or the renderer and rebuild the book.
- A missing edition, missing report or inconsistent digest stops the build
  before provenance is generated.

These checks do not assess reading order, alt-text quality or visual layout.
Use the source project's editorial review for those checks.

## Verify a deployment

Use the verified output of the same build. The following command fetches
each book on both hosts and compares its bytes with the local manifest.

```sh
node scripts/verify-publications.mjs --dist portfolio/dist \
  --host sorane.dev --host ssg.sorane.dev
```

Only these two hosts are accepted. Redirects fail, stale responses are
retried up to five times and oversized downloads are stopped. The deployment
job supplies the existing verification header when required. This post-deploy
step reports a mismatch after publication. It does not roll the site back.
