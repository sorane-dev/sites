import { describe, expect, test } from "./_expect.ts";
import {
  draftPageBannerHtml,
  isDraftFrontmatter,
  previewSiteBannerHtml,
} from "../packages/core/src/build/preview-banner.ts";
import {
  resolvePreviewFilePath,
  startPreviewServer,
} from "../packages/core/src/build/preview-server.ts";
import { parsePortFlag, previewBuildArgv } from "../packages/cli/src/preview.ts";

describe("isDraftFrontmatter", () => {
  test("draft: true のみ", () => {
    expect(isDraftFrontmatter({ draft: true })).toBe(true);
    expect(isDraftFrontmatter({ draft: false })).toBe(false);
  });
});

describe("preview banners", () => {
  test("日本語メッセージ", () => {
    expect(previewSiteBannerHtml("ja")).toContain("ローカルプレビュー");
    expect(draftPageBannerHtml("ja")).toContain("下書き");
  });
});

describe("resolvePreviewFilePath", () => {
  test("index と traversal 拒否", () => {
    const root = "/tmp/site/dist";
    expect(resolvePreviewFilePath(root, "/")).toMatch(/index\.html$/);
    expect(resolvePreviewFilePath(root, "/../etc/passwd")).toBe(null);
  });
});

describe("previewBuildArgv", () => {
  test("drafts と preview を付与", () => {
    expect(previewBuildArgv("/x", true)).toEqual([
      "--cwd",
      "/x",
      "--drafts",
      "--preview",
      "--clean",
    ]);
  });
});

describe("parsePortFlag", () => {
  test("--port を解釈", () => {
    expect(parsePortFlag(["--port", "9000"])).toBe(9000);
    expect(parsePortFlag([])).toBe(undefined);
  });
});

describe("startPreviewServer", () => {
  test("capability token と CSRF を検証し静的ファイルを返す", async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "sorane-preview-"));
    writeFileSync(join(dir, "index.html"), "<p>ok</p>", "utf8");
    const server = startPreviewServer(dir, 0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    // Missing token is rejected.
    const noTokenRes = await fetch(`http://127.0.0.1:${port}/`);
    expect(noTokenRes.status).toBe(403);

    // Wrong token is rejected.
    const badTokenRes = await fetch(`http://127.0.0.1:${port}/?token=wrong`);
    expect(badTokenRes.status).toBe(403);

    // Valid query token succeeds, sets HttpOnly SameSite=Strict cookie, and omits unsafe-inline.
    const okRes = await fetch(`http://127.0.0.1:${port}/?token=${server.previewToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-security-policy") ?? "").not.toContain("unsafe-inline");
    const setCookie = okRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("__sorane_preview=");
    expect(setCookie).toContain("SameSite=Strict");
    expect(await okRes.text()).toContain("ok");

    // Header token also works, while cross-origin Origin is rejected.
    const headerRes = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { "X-Sorane-Preview-Token": server.previewToken },
    });
    expect(headerRes.status).toBe(200);

    const badOriginRes = await fetch(`http://127.0.0.1:${port}/`, {
      headers: {
        "X-Sorane-Preview-Token": server.previewToken,
        Origin: "https://evil.example",
      },
    });
    expect(badOriginRes.status).toBe(403);

    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
