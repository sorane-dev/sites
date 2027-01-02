import { describe, expect, test } from "./_expect.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unified } from "unified";
import rehypeParse from "rehype-parse";
import type { Element, Root as HastRoot } from "hast";
import {
  isSafeUrl,
  isSafeEmbedSrc,
  validateRedirectTarget,
  validateLinkHref,
} from "../packages/core/src/security/safe-url.ts";
import {
  isBlockedIpAddress,
  isBlockedHostname,
  guardedFetch,
} from "../packages/core/src/security/fetch-url-guard.ts";
import { buildSanitizeSchema } from "../packages/core/src/markup/sanitize-schema.ts";
import { rehypeFilterEmbeds } from "../packages/core/src/markup/rehype-filter-embeds.ts";
import { mergeConfig } from "../packages/core/src/config/config.ts";
import { resolveSecurityConfig } from "../packages/core/src/config/config.ts";
import { serializeJsonLdScript } from "../packages/core/src/render/render.ts";
import { validateHtmlUnsafeEmbeds } from "../packages/core/src/validate/validate-unsafe-links.ts";
import {
  normalizeRedirectFrom,
  normalizeRedirectTo,
} from "../packages/core/src/security/redirects.ts";
import { assertBinaryAllowed } from "../packages/core/src/validate/validate-config-security.ts";
import { isPathInside, resolveSafeUnderDir } from "../packages/core/src/security/safe-path.ts";
import { fetchImportImages } from "../packages/core/src/import/fetch-images.ts";
import { validateDatasetWarnings } from "../packages/core/src/render/dataset-page.ts";
import { formatScalar } from "../packages/okf/src/serialize.ts";
import { buildFtsWebIndex } from "../packages/search/src/web-export.ts";
import { stripUnsafeHtmlEmbeds } from "../packages/core/src/import/strip-unsafe-html.ts";
import { emergencyBannerHtml } from "../packages/core/src/render/emergency-banner.ts";
import { buildSecurityHeadersFile } from "../packages/core/src/security/security-headers.ts";
import { buildSecurityTxt } from "../packages/core/src/security/security-txt.ts";
import {
  computeSha384Integrity,
  injectHtmlSubresourceIntegrity,
} from "../packages/core/src/security/sri.ts";
import type { ChunkRow } from "../packages/search/src/store.ts";

describe("safe-url", () => {
  test("blocks protocol-relative and javascript URLs", () => {
    expect(isSafeUrl("//evil.example/phish")).toBe(false);
    expect(isSafeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeUrl("data:text/html,evil")).toBe(false);
    expect(isSafeUrl("/local.html")).toBe(true);
    expect(isSafeUrl("https://sorane.dev/")).toBe(true);
  });

  test("validateRedirectTarget rejects unsafe targets", () => {
    expect(validateRedirectTarget("//evil.example")).toMatch(/protocol-relative/);
    expect(validateRedirectTarget("https://sorane.dev/x")).toBe(undefined);
    expect(
      validateRedirectTarget("https://evil.example/", {
        sameOriginBase: "https://sorane.dev/",
      }),
    ).toMatch(/must stay on/);
  });

  test("validateLinkHref", () => {
    expect(validateLinkHref("//x")).toMatch(/protocol-relative/);
    expect(validateLinkHref("../x")).toBe(undefined);
  });

  test("isSafeEmbedSrc allows https only", () => {
    expect(isSafeEmbedSrc("https://www.youtube.com/embed/x")).toBe(true);
    expect(isSafeEmbedSrc("http://example.com/x")).toBe(false);
    expect(isSafeEmbedSrc("javascript:alert(1)")).toBe(false);
  });
});

describe("fetch-url-guard", () => {
  test("blocks private addresses and localhost", () => {
    expect(isBlockedIpAddress("127.0.0.1")).toBe(true);
    expect(isBlockedIpAddress("10.0.0.5")).toBe(true);
    expect(isBlockedIpAddress("169.254.169.254")).toBe(true);
    expect(isBlockedHostname("localhost")).toBe(true);
  });

  test("hostnames are not treated as blocked IP literals", () => {
    expect(isBlockedIpAddress("example.com")).toBe(false);
    expect(isBlockedIpAddress("kroki.io")).toBe(false);
    expect(isBlockedIpAddress("8.8.8.8")).toBe(false);
  });
});

describe("sanitize schema", () => {
  test("strict schema excludes iframe", () => {
    const strict = buildSanitizeSchema({ strictHtml: true });
    expect(strict.tagNames).not.toContain("iframe");
  });

  test("legacy embed schema includes iframe with https filter path", () => {
    const legacy = buildSanitizeSchema({ strictHtml: false });
    expect(legacy.tagNames).toContain("iframe");
  });
});

describe("gov preset security", () => {
  test("enables strict defaults", () => {
    const config = mergeConfig({ preset: "gov" });
    const security = resolveSecurityConfig(config);
    expect(security.strict_html).toBe(true);
    expect(security.search_snippet_only).toBe(true);
    expect(security.redirect_same_origin).toBe(true);
    expect(security.allow_custom_binaries).toBe(false);
    expect(security.link_scheme_check).toBe("error");
    expect(config.build.diagrams?.mermaid?.mode).toBe("build");
  });
});

describe("search snippet-only export", () => {
  test("omits full text when snippetOnly", () => {
    const row: ChunkRow = {
      id: 1,
      source: "a.md",
      chunkIndex: 0,
      text: "secret full body",
      headingPath: "Title",
      headingSlug: "title",
      docType: "article",
      title: "Title",
      timestamp: "",
      tags: "",
    };
    const idx = buildFtsWebIndex([row], () => "a.html", { snippetOnly: true });
    expect(idx.chunks[0]!.snippet).toContain("secret");
    expect(idx.chunks[0]!.text).toBe(undefined);
  });
});

describe("import strict html", () => {
  test("strips iframe and script", () => {
    const out = stripUnsafeHtmlEmbeds(
      '<p>ok</p><iframe src="https://x"></iframe><script>alert(1)</script>',
    );
    expect(out).not.toContain("iframe");
    expect(out).not.toContain("script");
    expect(out).toContain("ok");
  });
});

describe("emergency banner", () => {
  test("drops javascript href", () => {
    const html = emergencyBannerHtml(
      { message: "Alert", severity: "warning", href: "javascript:alert(1)", linkText: "More" },
      "ja",
    );
    expect(html).not.toContain("javascript:");
    expect(html).toContain("Alert");
  });
});

describe("security headers", () => {
  test("defaults to strict CSP, HSTS preload, COOP, CORP and X-Frame-Options", () => {
    const defaultFile = buildSecurityHeadersFile(undefined);
    expect(defaultFile).toContain("script-src 'self';");
    expect(defaultFile).not.toContain("cloudflareinsights");
    expect(defaultFile).toContain("connect-src 'self'");
    expect(defaultFile).toContain("frame-ancestors 'none'");
    expect(defaultFile).toContain(
      "Strict-Transport-Security: max-age=63072000; includeSubDomains; preload",
    );
    expect(defaultFile).toContain("Cross-Origin-Opener-Policy: same-origin");
    expect(defaultFile).toContain("Cross-Origin-Resource-Policy: same-origin");
    expect(defaultFile).toContain("X-Frame-Options: DENY");
  });

  test("injectHtmlSubresourceIntegrity adds SHA-384 SRI to local scripts and stylesheets", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-sri-test-"));
    try {
      mkdirSync(join(dir, "assets"), { recursive: true });
      const cssBytes = "body{color:#111}";
      const jsBytes = "console.log('ok');";
      writeFileSync(join(dir, "assets/main.css"), cssBytes);
      writeFileSync(join(dir, "assets/app.js"), jsBytes);
      const html =
        "<!doctype html><html><head>" +
        '<link rel="stylesheet" href="./assets/main.css">' +
        '<link rel="stylesheet" href="https://cdn.example/ext.css">' +
        '<script type="module" src="./assets/app.js"></script>' +
        '<script src="./assets/pinned.js" integrity="sha384-existing" crossorigin="anonymous"></script>' +
        "</head></html>";
      const result = injectHtmlSubresourceIntegrity(html, "index.html", dir);
      expect(result.injected).toBe(2);
      expect(result.html).toContain(
        `integrity="${computeSha384Integrity(cssBytes)}" crossorigin="anonymous"`,
      );
      expect(result.html).toContain(
        `integrity="${computeSha384Integrity(jsBytes)}" crossorigin="anonymous"`,
      );
      expect(result.html).toContain('integrity="sha384-existing"');
      expect(result.html).toContain('href="https://cdn.example/ext.css"');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("buildSecurityTxt generates RFC 9116 output and rejects unsafe schemes or CRLF injection", () => {
    const txt = buildSecurityTxt({
      securityTxt: {
        contact: [
          "mailto:security@example.jp",
          "mailto:bad@example.jp\r\nInjected: bad",
          "javascript:alert(1)",
        ],
        policy: "https://example.jp/security-policy",
        encryption: [
          "openpgp4fpr:0123456789ABCDEF0123456789ABCDEF01234567",
          "http://insecure.example/key",
        ],
      },
      baseUrl: "https://example.jp",
      preferredLanguages: ["ja", "en"],
      now: new Date("2026-01-01T12:34:56Z"),
    });
    assert.ok(txt !== null);
    assert.match(txt, /^Contact: mailto:security@example\.jp$/m);
    assert.doesNotMatch(txt, /bad@example\.jp|Injected:|javascript:|insecure\.example/);
    assert.match(txt, /^Expires: 2026-06-30T00:00:00Z$/m);
    assert.match(txt, /^Preferred-Languages: ja, en$/m);
    assert.match(txt, /^Canonical: https:\/\/example\.jp\/\.well-known\/security\.txt$/m);
    assert.match(txt, /^Policy: https:\/\/example\.jp\/security-policy$/m);
    assert.match(txt, /^Encryption: openpgp4fpr:0123456789ABCDEF0123456789ABCDEF01234567$/m);
  });

  test("admin-worker applySecurityHeaders strips unsafe-inline CSP and sets Permissions-Policy and HSTS preload", () => {
    const workerSource = readFileSync(
      join(process.cwd(), "packages/admin-worker/src/worker.ts"),
      "utf8",
    );
    expect(workerSource).toContain(
      'headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");',
    );
    expect(workerSource).toContain("if (csp?.includes(\"'unsafe-inline'\"))");
    expect(workerSource).toContain("max-age=63072000; includeSubDomains; preload");
    expect(workerSource).toContain('headers.set("X-Frame-Options", "DENY");');
  });
});

describe("hardening regressions", () => {
  test("serializeJsonLdScript escapes HTML breakout and JS line separators", () => {
    const out = serializeJsonLdScript({
      name: "</script><script>alert(1)</script> & \u2028\u2029",
    });
    const prefix = '<script type="application/ld+json">';
    const suffix = "</script>";
    assert.ok(out.startsWith(prefix) && out.endsWith(suffix));
    const inner = out.slice(prefix.length, -suffix.length);
    expect(inner).not.toContain("</script>");
    expect(inner).not.toContain("<");
    expect(inner).not.toContain(">");
    expect(inner).not.toContain("&");
    expect(inner).not.toContain("\u2028");
    expect(inner).not.toContain("\u2029");
    expect(inner).toContain("\\u003c");
    expect(inner).toContain("\\u2028");
  });

  test("URL and entity bypasses are rejected across safe-url and validateHtmlUnsafeEmbeds", () => {
    expect(isSafeUrl("java\tscript:alert(1)")).toBe(false);
    expect(isSafeUrl("\\evil.example")).toBe(false);
    expect(isSafeUrl("/\\evil.example")).toBe(false);
    const findings = validateHtmlUnsafeEmbeds(
      '<a href="&#x6a;avascript:alert(1)">x</a><a href="java&#x09;script:alert(2)">y</a>',
    );
    assert.ok(findings.length >= 2);
  });

  test("redirects normalization rejects whitespace, backslashes, and control chars", () => {
    assert.throws(() => normalizeRedirectFrom("/a b"));
    assert.throws(() => normalizeRedirectFrom("/a\x00"));
    assert.throws(() => normalizeRedirectTo("/a\\b"));
    assert.throws(() => normalizeRedirectTo("/a\rb"));
  });

  test("assertBinaryAllowed blocks path separators and disallowed binaries", () => {
    const cfg = { build: { security: { allow_custom_binaries: false } } };
    assert.throws(() => assertBinaryAllowed(cfg, "mmdc", "./mmdc", ["mmdc"]));
    assert.throws(() => assertBinaryAllowed(cfg, "mmdc", "/usr/bin/mmdc", ["mmdc"]));
    assert.throws(() => assertBinaryAllowed(cfg, "mmdc", "..\\mmdc", ["mmdc"]));
    assert.throws(() => assertBinaryAllowed(cfg, "mmdc", "pandoc", ["mmdc"]));
    assert.doesNotThrow(() => assertBinaryAllowed(cfg, "mmdc", "mmdc", ["mmdc"]));
  });

  test("isPathInside and resolveSafeUnderDir block sibling prefix, traversal, and symlink escape", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-path-test-"));
    try {
      const root = join(dir, "out");
      const sibling = join(dir, "out2");
      const outside = join(dir, "secret.txt");
      mkdirSync(root);
      mkdirSync(sibling);
      writeFileSync(outside, "secret");
      symlinkSync(outside, join(root, "link.txt"));
      expect(isPathInside(root, sibling, { allowEqual: true })).toBe(false);
      expect(isPathInside(root, join(root, "link.txt"), { realpath: true })).toBe(false);
      assert.throws(() => resolveSafeUnderDir(root, "../out2/p.html"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("fetch-url-guard blocks IPv4-mapped IPv6, NAT64, bracketed IPv6, and HTTPS downgrade", async () => {
    expect(isBlockedIpAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedIpAddress("64:ff9b::10.0.0.1")).toBe(true);
    expect(isBlockedIpAddress("[::1]")).toBe(true);
    await assert.rejects(
      guardedFetch(
        "https://8.8.8.8/start",
        {},
        {
          fetchFn: async () =>
            new Response(null, { status: 302, headers: { location: "http://8.8.8.8/plain" } }),
        },
      ),
      /downgrade/,
    );
  });

  test("fetchImportImages rejects SVG/HTML and non-raster responses", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-img-test-"));
    try {
      const md = join(dir, "post.md");
      writeFileSync(md, "![svg](https://8.8.8.8/img.svg)\n");
      const res = await fetchImportImages({
        cwd: dir,
        markdownPaths: [md],
        skipFetchGuard: true,
        fetchFn: async () =>
          new Response("<svg onload=alert(1)/>", {
            status: 200,
            headers: { "content-type": "image/svg+xml" },
          }),
      });
      assert.equal(res.downloadedCount, 0);
      assert.equal(res.skippedCount, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("rehypeFilterEmbeds strips adjacent consecutive unsafe embeds", () => {
    const processor = unified().use(rehypeParse, { fragment: true }).use(rehypeFilterEmbeds);
    const tree = processor.runSync(
      processor.parse(
        '<iframe src="http://bad.example/1"></iframe><embed src="javascript:alert(1)"><iframe src="https://good.example/ok"></iframe>',
      ),
    ) as HastRoot;
    const elements = tree.children.filter((c): c is Element => c.type === "element");
    assert.equal(elements.length, 1);
    assert.equal(elements[0]!.tagName, "iframe");
    assert.equal(elements[0]!.properties?.src, "https://good.example/ok");
  });

  test("buildSanitizeSchema defaults to strict HTML and stripUnsafeHtmlEmbeds drops nested tags", () => {
    const schema = buildSanitizeSchema();
    assert.ok(!schema.tagNames?.includes("iframe"));
    assert.ok(!schema.tagNames?.includes("script"));
    const cleaned = stripUnsafeHtmlEmbeds(
      '<div>safe</div><script>x</script><iframe src="https://x"><iframe></iframe></iframe>',
    );
    expect(cleaned).toContain("safe");
    expect(cleaned).not.toContain("<script");
    expect(cleaned).not.toContain("<iframe");
  });

  test("formatScalar quotes newlines and YAML flow delimiters", () => {
    assert.equal(formatScalar("a\nb"), '"a\\nb"');
    assert.equal(formatScalar("[1, 2]"), '"[1, 2]"');
    assert.equal(formatScalar("{a: 1}"), '"{a: 1}"');
  });

  test("validateDatasetWarnings verifies sha384 and sha512 checksums", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-ds-test-"));
    try {
      const payload = Buffer.from("dataset-bytes");
      writeFileSync(join(dir, "data.csv"), payload);
      const h384 = createHash("sha384").update(payload).digest("hex");
      const h512 = createHash("sha512").update(payload).digest("hex");
      assert.deepEqual(
        validateDatasetWarnings(
          {
            license: "CC-BY-4.0",
            publisher: { name: "Example Org" },
            distributions: [
              {
                title: "s384",
                format: "CSV",
                accessURL: "/static/data.csv",
                checksum: `sha384:${h384}`,
              },
              {
                title: "s512",
                format: "CSV",
                accessURL: "/static/data.csv",
                checksum: `sha512:${h512}`,
              },
            ],
          },
          { staticDir: dir },
        ),
        [],
      );
      const mismatch = validateDatasetWarnings(
        {
          license: "CC-BY-4.0",
          publisher: { name: "Example Org" },
          distributions: [
            {
              title: "bad",
              format: "CSV",
              accessURL: "/static/data.csv",
              checksum: `sha384:${"0".repeat(96)}`,
            },
          ],
        },
        { staticDir: dir },
      );
      assert.ok(mismatch.some((m) => m.includes("sha384 checksum mismatch")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
