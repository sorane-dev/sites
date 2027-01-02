import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { mergeConfig, runBuild, validateSiteContent } from "../packages/core/src/index.ts";
import { readDesignSystemCss } from "../packages/core/src/config/design-system.ts";

test("a project-local Docs token set updates a site while preserving the stylesheet", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "sorane-design-system-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tokens = join(root, "DesignSystems", "guide", "tokens.yaml");
  mkdirSync(join(root, "DesignSystems", "guide"), { recursive: true });
  mkdirSync(join(root, "templates", "default", "assets"), { recursive: true });
  mkdirSync(join(root, "content"));
  writeFileSync(
    join(root, "templates", "default", "assets", "main.css"),
    "body { max-width: 50rem; }\n",
  );
  writeFileSync(
    join(root, "content", "index.md"),
    "---\ntype: index\ntitle: Guide\n---\n\nWelcome.\n",
  );
  writeFileSync(
    tokens,
    `colors:
  primary: "246"
  surface: "#fff"
  text: "#123456"
  link: "#234567"
  visited_link: "#543210"
typography:
  font_family: "Noto Sans JP"
  east_asian_font: "Yu Gothic"
  heading_font_family: "Noto Serif JP"
  mono_font_family: "Noto Sans Mono"
  line_height: 1.55
  sizes:
    body: 12
    h1: "32px"
    h2: "1.5rem"
    h3: "1.25em"
spacing:
  paragraph_after: "0px"
  heading_before: "25.4mm"
  heading_after: "6pt"
slide_size:
  preset: "16:9"
`,
  );
  const config = mergeConfig({ design_system: "guide" });
  assert.ok(validateSiteContent(root, config).ok);
  await runBuild({ cwd: root, config, clean: true });
  const indexPath = join(root, "dist", "index.html");
  const stylesheet = readFileSync(indexPath, "utf8").match(
    /href="\.\/(assets\/design-system-[a-f0-9]{12}\.css)"/,
  )?.[1];
  assert.ok(stylesheet);
  const output = join(root, "dist", stylesheet);
  const css = readFileSync(output, "utf8");
  assert.match(
    readFileSync(join(root, "dist", "assets", "main.css"), "utf8"),
    /body \{ max-width: 50rem;/,
  );
  assert.match(css, /--focus-ring: #246;/);
  assert.match(css, /--sm-primary: #246;/);
  assert.match(css, /--sm-accent: #246;/);
  assert.match(css, /--sm-surface: #fff;/);
  assert.match(css, /--sm-text: #123456;/);
  assert.match(css, /--font-body: "Noto Sans JP", "Yu Gothic", system-ui, sans-serif;/);
  assert.match(css, /--sm-font-mono: "Noto Sans Mono", monospace;/);
  assert.match(css, /h1 \{ font-size: 2rem; \}/);
  assert.match(css, /h3 \{ font-size: 1.25rem; \}/);
  assert.match(css, /margin-block-start: 6rem/);
  assert.match(css, /margin-block-end: 0rem/);
  assert.match(css, /a:visited \{ color: var\(--sorane-visited\); \}/);

  writeFileSync(tokens, "colors: {link: '#654321'}");
  await runBuild({ cwd: root, config });
  const updated = readFileSync(indexPath, "utf8").match(
    /href="\.\/(assets\/design-system-[a-f0-9]{12}\.css)"/,
  )?.[1];
  assert.ok(updated && updated !== stylesheet, "a token change gets a new immutable URL");
  assert.match(readFileSync(join(root, "dist", updated), "utf8"), /--link: #654321;/);

  for (const [yaml, diagnostic] of [
    ['colors: {link: "red; color: red"}', /must be a hex color/],
    ["colors: []", /must be a mapping/],
    ["typography: {font_family: 17}", /must be a font family name/],
    ['typography: {sizes: {h1: "2vw"}}', /must be a valid length/],
    ["typography: {line_height: 0}", /must be a positive number/],
  ] as const) {
    writeFileSync(tokens, yaml);
    const report = validateSiteContent(root, config);
    assert.equal(report.ok, false);
    const diagnosticFinding = report.files
      .flatMap((file) => file.findings)
      .find((finding) => finding.category === "design_system");
    assert.match(diagnosticFinding?.message ?? "", diagnostic);
  }
  await assert.rejects(runBuild({ cwd: root, config, clean: true }), /line_height/);
  assert.equal(readFileSync(output, "utf8"), css, "invalid theme leaves the previous build intact");

  assert.throws(() => readDesignSystemCss(root, "../private"), /must name a folder/);
  assert.throws(() => readDesignSystemCss(root, "missing"), /not found/);
  if (process.platform !== "win32") {
    const otherRoot = mkdtempSync(join(tmpdir(), "sorane-outside-tokens-"));
    t.after(() => rmSync(otherRoot, { recursive: true, force: true }));
    writeFileSync(join(otherRoot, "tokens.yaml"), "colors: {}\n");
    symlinkSync(otherRoot, join(root, "DesignSystems", "outside"), "dir");
    assert.throws(() => readDesignSystemCss(root, "outside"), /must resolve inside the project/);
  }
});
