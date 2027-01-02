import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runBuild } from "../packages/core/src/build/build.ts";
import { mergeConfig } from "../packages/core/src/config/config.ts";
import { emitPwaAssets } from "../packages/core/src/build/pwa.ts";

function minimalPng(size: number): Buffer {
  const buf = Buffer.alloc(33);
  Buffer.from("89504e470d0a1a0a", "hex").copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(size, 16);
  buf.writeUInt32BE(size, 20);
  buf[24] = 8;
  buf[25] = 2;
  return buf;
}

test("PWA builds include subdirectory-safe markup and version the final offline files", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-pwa-"));
  try {
    const dist = join(cwd, "dist");
    mkdirSync(join(cwd, "content/nested"), { recursive: true });
    mkdirSync(join(cwd, "static"));
    for (const size of [192, 512]) {
      writeFileSync(join(cwd, "static", `icon-${size}.png`), minimalPng(size));
    }
    writeFileSync(join(cwd, "content/index.md"), "---\ntype: index\ntitle: Test site\n---\n\nHome");
    writeFileSync(
      join(cwd, "content/nested/page.md"),
      "---\ntype: article\ntitle: Guide\n---\n\nPortal migration guide",
    );
    const defaults = mergeConfig({});
    const config = mergeConfig({
      site: { ...defaults.site, i18n: { locales: { en: { lang: "en", path_prefix: "nested" } } } },
      build: {
        ...defaults.build,
        pwa: {
          icon_192: "static/icon-192.png",
          icon_512: "static/icon-512.png",
          precache: ["nested/page.html"],
        },
      },
      search: { webmcp: { read_page: true } },
    });
    await runBuild({ cwd, config });
    const nested = readFileSync(join(dist, "nested/page.html"), "utf8");
    assert.match(nested, /rel="manifest" href="\.\.\/manifest\.webmanifest"/);
    assert.match(nested, /data-webmcp-root data-index="\.\.\/assets\/search-index\.json"/);
    assert.doesNotMatch(nested, /data-search data-index/);
    assert.equal(JSON.parse(readFileSync(join(dist, "manifest.webmanifest"), "utf8")).scope, "./");
    const first = readFileSync(join(dist, "sw.js"), "utf8");
    assert.match(first, /nested\/page\.html/);
    assert.match(first, /webmcp-content\.json/);
    // A fragment belongs to the browser, not to the offline cache key.
    const scope = "https://example.test/docs/";
    let navigate!: (event: unknown) => void;
    runInNewContext(first, {
      URL,
      Response,
      self: {
        registration: { scope },
        addEventListener(name: string, handler: typeof navigate) {
          if (name === "fetch") navigate = handler;
        },
      },
      fetch: async () => {
        throw new Error("offline");
      },
      caches: { open: async () => ({ match: (href: string) => new Response(href) }) },
    });
    const result = await new Promise<Response>((respondWith) =>
      navigate({
        request: {
          method: "GET",
          mode: "navigate",
          headers: new Headers(),
          url: scope + "nested/page.html?q=term#definition",
        },
        respondWith,
      }),
    );
    assert.equal(await result.text(), scope + "nested/page.html");
    writeFileSync(join(dist, "nested/page.html"), "Customized guide");
    emitPwaAssets(dist, config);
    assert.notEqual(readFileSync(join(dist, "sw.js"), "utf8"), first);
    assert.throws(
      () => emitPwaAssets(dist, config, ["../private.json"]),
      /relative to the output directory/,
    );
    assert.throws(() => emitPwaAssets(dist, config, ["missing.html"]), /Missing PWA precache file/);
    await runBuild({ cwd, config, preview: true });
    assert.equal(existsSync(join(dist, "manifest.webmanifest")), false);
    assert.equal(existsSync(join(dist, "assets/webmcp-content.json")), false);
    assert.doesNotMatch(
      readFileSync(join(dist, "index.html"), "utf8"),
      /data-webmcp-root|manifest\.webmanifest/,
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
