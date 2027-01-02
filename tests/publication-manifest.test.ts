import { describe, expect, test } from "./_expect.ts";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { mergeConfig } from "../packages/core/src/config/config.ts";
import { buildCmsPublicationManifest } from "../packages/core/src/publications/publication-manifest.ts";

async function loadAdminComputeBundleDigest() {
  const result = await build({
    entryPoints: [
      new URL("../packages/admin-worker/src/cms-publications.ts", import.meta.url).pathname,
    ],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2023",
  });
  const mod = await import(
    "data:text/javascript;base64," + Buffer.from(result.outputFiles[0]!.text).toString("base64")
  );
  return mod.computeBundleDigest as (rel: Record<string, unknown>) => Promise<string>;
}

describe("buildCmsPublicationManifest", () => {
  test("discovers WebPub, PDF, EPUB, Slides, spec-ir, SARIF, and C2PA artifacts with exact CMS digest parity", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-pub-manifest-"));
    const contentDir = join(root, "content");
    const outDir = join(root, "dist");
    const secDir = join(outDir, "security");
    const secJaDir = join(outDir, "security", "ja");
    mkdirSync(contentDir, { recursive: true });
    mkdirSync(join(secDir, "slides"), { recursive: true });
    mkdirSync(join(secJaDir, "slides"), { recursive: true });

    writeFileSync(
      join(contentDir, "security.md"),
      [
        "---",
        "type: article",
        "title: Security Guidelines",
        "profile: sorane-okf/0.1",
        "publication:",
        "  code: SORANE-SEC-GL",
        "  version: 0.1.0-draft",
        "  status: draft",
        "  tlp: CLEAR",
        "  scope: Internal Normative",
        "---",
        "",
        "Overview.",
      ].join("\n"),
      "utf8",
    );

    writeFileSync(
      join(secDir, "toc.html"),
      "<!doctype html><html lang='en'><body>TOC</body></html>",
      "utf8",
    );
    writeFileSync(
      join(secDir, "publication.json"),
      JSON.stringify({ name: "AI-Driven Secure-by-Design Guidelines", inLanguage: "en" }),
      "utf8",
    );
    writeFileSync(
      join(secDir, "spec-ir.json"),
      JSON.stringify({
        suite_id: "SORANE-SEC-GL",
        title: "Security Guidelines",
        version: "0.1.0-draft",
      }),
      "utf8",
    );
    writeFileSync(join(secDir, "sorane-security-standard.pdf"), "%PDF-1.7\n", "utf8");
    writeFileSync(join(secDir, "sorane-security-standard.epub"), "PK\x03\x04epub", "utf8");
    writeFileSync(
      join(secDir, "lint.sarif"),
      JSON.stringify({ version: "2.1.0", runs: [] }),
      "utf8",
    );
    writeFileSync(
      join(secDir, "c2pa-manifest.json"),
      JSON.stringify({ claim_generator: "sorane" }),
      "utf8",
    );
    writeFileSync(
      join(secDir, "slides", "index.html"),
      "<!doctype html><html>Slides</html>",
      "utf8",
    );
    writeFileSync(
      join(secDir, "slides", "sorane-security-slides.pdf"),
      "%PDF-1.7 slides\n",
      "utf8",
    );

    // Nested Japanese bundle
    writeFileSync(
      join(secJaDir, "toc.html"),
      "<!doctype html><html lang='ja'><body>目次</body></html>",
      "utf8",
    );
    writeFileSync(
      join(secJaDir, "publication.json"),
      JSON.stringify({ name: "AI駆動型セキュア設計ガイドライン", inLanguage: "ja" }),
      "utf8",
    );
    writeFileSync(join(secJaDir, "sorane-security-standard.pdf"), "%PDF-1.7 ja\n", "utf8");

    try {
      const config = mergeConfig({
        preset: "okf-site",
        site: { title: "Sorane", description: "d", base_url: "https://sorane.dev", lang: "en" },
        build: {
          content_dir: "content",
          out_dir: "dist",
          permalink: "{{slug}}.html",
          publications: [
            {
              id: "security",
              source_env: "SORANE_SECURITY_DIR",
              mount_path: "security",
              landing_href: "/security.html",
            },
            {
              id: "security-ja",
              source_env: "SORANE_SECURITY_DIR",
              source_subdir: "ja",
              mount_path: "security/ja",
              landing_href: "/security.html",
            },
            {
              id: "missing-spec",
              source_env: "SORANE_MISSING_DIR",
              mount_path: "missing",
              optional: true,
            },
          ],
        },
      });

      const manifest = buildCmsPublicationManifest({
        cwd: root,
        outDir,
        config,
        generatedAt: "2026-12-31T00:00:00.000Z",
      });

      expect(manifest.schema_version).toBe(1);
      expect(manifest.count).toBe(2);
      expect(manifest.site_base_url).toBe("https://sorane.dev");

      const en = manifest.publications[0]!;
      expect(en.id).toBe("security");
      expect(en.code).toBe("SORANE-SEC-GL");
      expect(en.version).toBe("0.1.0-draft");
      expect(en.status).toBe("draft");
      expect(en.tlp).toBe("CLEAR");
      expect(en.scope).toBe("Internal Normative");
      expect(en.landing_path).toBe("content/security.md");
      expect(en.mount_path).toBe("security");
      expect(en.source_env).toBe("SORANE_SECURITY_DIR");
      expect(en.artifacts.map((a) => a.kind).sort()).toEqual([
        "c2pa",
        "epub",
        "pdf",
        "sarif",
        "slides_pdf",
        "slides_web",
        "spec_ir",
        "webpub",
      ]);

      // Digest computed by CLI/core matches admin-worker CMS computeBundleDigest byte-for-byte
      const adminDigest = await loadAdminComputeBundleDigest();
      const { bundle_digest, ...rest } = en;
      expect(bundle_digest).toBe(await adminDigest(rest));

      const ja = manifest.publications[1]!;
      expect(ja.id).toBe("security-ja");
      expect(ja.lang).toBe("ja");
      expect(ja.source_subdir).toBe("ja");
      expect(
        ja.artifacts.some((a) => a.kind === "webpub" && a.href === "/security/ja/toc.html"),
      ).toBe(true);
      expect(
        ja.artifacts.some(
          (a) => a.kind === "pdf" && a.href === "/security/ja/sorane-security-standard.pdf",
        ),
      ).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
