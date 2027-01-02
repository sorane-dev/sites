import { artifactDigest } from "./artifact-digest.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "sorane-packed-faq-"));
const fixture = join(root, "site");
const npmScript = process.env.npm_execpath;
const npm = (args: string[], cwd: string) =>
  execFileSync(npmScript ? process.execPath : "npm", npmScript ? [npmScript, ...args] : args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

try {
  cpSync(resolve(repo, "examples/faq-site"), fixture, {
    recursive: true,
    filter: (path) =>
      !["dist", ".sorane", "node_modules"].includes(path.split(/[\\/]/).pop() ?? ""),
  });
  writeFileSync(join(fixture, "package.json"), '{"private":true}\n');
  execFileSync(process.execPath, [resolve(repo, "scripts/build-packages.ts")], {
    cwd: repo,
    stdio: "inherit",
  });
  const tarballs = ["font", "okf", "search", "core", "cli"].map((name) => {
    const parsed = JSON.parse(
      npm(
        ["pack", "--json", "--ignore-scripts", "-w", `@sorane/${name}`, "--pack-destination", root],
        repo,
      ),
    ) as [{ filename: string }] | Record<string, { filename: string }>;
    const result = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
    return join(root, result.filename);
  });
  npm(["install", "--ignore-scripts", "--no-audit", "--no-fund", ...tarballs], fixture);

  // Verify plain Node.js ESM imports work from node_modules WITHOUT tsx or any loader.
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict";
    import { existsSync, realpathSync } from "node:fs";
    import { join } from "node:path";
    import { fileURLToPath } from "node:url";

    const expectedDir = realpathSync(join(process.cwd(), "node_modules/@sorane/search/assets"));
    for (const file of ["webmcp.mjs", "ai-answer.mjs", "search.mjs", "webmcp.css"]) {
      const resolved = realpathSync(fileURLToPath(import.meta.resolve(\`@sorane/search/assets/\${file}\`)));
      assert.equal(existsSync(resolved), true, \`missing asset: \${resolved}\`);
      assert.ok(resolved.startsWith(expectedDir), \`expected \${resolved} inside \${expectedDir}\`);
    }
    const webmcp = await import("@sorane/search/assets/webmcp.mjs");
    assert.equal(typeof webmcp.registerSearchTool, "function");
    const aiAnswer = await import("@sorane/search/assets/ai-answer.mjs");
    assert.equal(typeof aiAnswer.setupAiAnswer, "function");

    const core = await import("@sorane/core");
    assert.equal(typeof core.runBuild, "function");
    assert.equal(typeof core.validateSiteContent, "function");
    const pagesAdapter = await import("@sorane/core/pages-adapter");
    assert.equal(typeof pagesAdapter.createPagesMiddleware, "function");
    assert.equal(typeof pagesAdapter.handlePagesRequest, "function");
    const okf = await import("@sorane/okf");
    assert.equal(typeof okf.parseConcept, "function");
    assert.equal(typeof okf.validateSource, "function");
    const search = await import("@sorane/search");
    assert.equal(typeof search.buildSearchIndex, "function");
    assert.equal(typeof search.copySearchScript, "function");
    const font = await import("@sorane/font");
    assert.equal(typeof font.createFontProcessor, "function");
  `,
    ],
    { cwd: fixture, encoding: "utf8" },
  );

  const cliPath = join(fixture, "node_modules/@sorane/cli/bin/sorane.mjs");
  const cli = (...args: string[]) =>
    execFileSync(process.execPath, [cliPath, ...args], { cwd: fixture, encoding: "utf8" });
  assert.match(cli("--version"), /^sorane \d+\.\d+\.\d+/);
  assert.match(cli("--help"), /usage: sorane/);
  const output = (path: string) => readFileSync(join(fixture, "dist", path), "utf8");
  function build() {
    cli("validate");
    cli("index");
    cli("build", "--clean");
  }
  function verify(answer: string) {
    assert.ok(
      output("assets/main.css").length > 5000,
      "full bundled main.css is emitted outside monorepo",
    );
    assert.ok(
      output("assets/print.css").length > 100,
      "bundled print.css is emitted outside monorepo",
    );
    assert.ok(
      output("assets/search.mjs").length > 100,
      "bundled search.mjs is copied from @sorane/search",
    );
    assert.ok(
      output("sw.js").includes("assets/search.mjs"),
      "offline search SW is emitted from npm install",
    );
    const stylesheet = output("faq.html").match(
      /href="\.\/(assets\/design-system-[a-f0-9]{12}\.css)"/,
    )?.[1];
    assert.ok(stylesheet, "FAQ links to the compiled design tokens");
    assert.match(output(stylesheet), /--link: #164a8a;/);
    assert.match(output("contact.html"), /data-sorane-contact\b[^>]*action="\/_contact"/);
    assert.ok(output("faq.html").includes(answer), "FAQ page contains the current answer");
    assert.ok(
      output("assets/search-index.json").includes(answer),
      "search index contains the current answer",
    );
    assert.ok(output("data/faq.csv").includes(answer), "CSV contains the current answer");
    const data = JSON.parse(output("data/faq.json"));
    assert.equal(data.entries.length, 1);
    assert.equal(data.entries[0].answer, answer);
    assert.equal(data.entries[0].url, "https://guide.example/faq.html#opening");
    const pack = new DatabaseSync(join(fixture, "dist/okf/units/faq.okfc"), { readOnly: true });
    try {
      const tables = pack.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all();
      assert.ok(
        tables.some(({ name }) => name === "chunks"),
        "FAQ OKFC exposes its chunks",
      );
      assert.ok(
        pack
          .prepare("SELECT * FROM chunks")
          .all()
          .some((chunk) =>
            Object.values(chunk).some(
              (value) => typeof value === "string" && value.includes(answer),
            ),
          ),
        "FAQ OKFC contains the current answer",
      );
    } finally {
      pack.close();
    }
    return data.version;
  }
  build();
  const original = "窓口は平日の午前9時から受付します。";
  const first = verify(original);
  const before = await artifactDigest(join(fixture, "dist"));
  const revision = "窓口は平日の午前10時から受付します。";
  const source = join(fixture, "content/faq.md");
  writeFileSync(source, readFileSync(source, "utf8").replace(original, revision));
  build();
  const after = await artifactDigest(join(fixture, "dist"));
  assert.notEqual(after.sha256, before.sha256);
  console.log(JSON.stringify(after));
  assert.notEqual(verify(revision), first, "an FAQ revision changes the data version");
  assert.ok(
    !output("assets/search-index.json").includes(original),
    "search omits the superseded answer",
  );
  console.log(
    "Installed workspace tarballs: design tokens, contact form, and FAQ revisions verified through HTML, search, CSV, JSON and OKFC.",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
