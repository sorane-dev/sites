import { describe, expect, test } from "./_expect.ts";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runBuild } from "../packages/core/src/build/build.ts";
import {
  appendLinkHeaders,
  createPagesMiddleware,
  handlePagesRequest,
  mergeVaryHeader,
  planContentNegotiation,
  safeAssetPath,
  type PagesAdapterContext,
  type PagesAssetFetcher,
} from "../packages/core/src/pages-adapter.ts";

function contentTypeForPath(path: string): string {
  if (path.endsWith(".html")) return "text/html; charset=utf-8";
  if (path.endsWith(".md") || path === "llms.txt") return "text/markdown; charset=utf-8";
  if (path.endsWith(".ttl")) return "text/turtle; charset=utf-8";
  if (path.endsWith(".jsonld")) return "application/ld+json; charset=utf-8";
  if (path.endsWith(".json")) return "application/json; charset=utf-8";
  if (path.endsWith(".xml")) return "application/xml; charset=utf-8";
  if (path.endsWith(".txt")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

function createMemoryAssets(
  files: Record<
    string,
    { body: string | Uint8Array; type?: string; headers?: Record<string, string> }
  >,
  opts: { spaHtmlFallback?: boolean } = {},
) {
  const fetches: string[] = [];
  const fetcher: PagesAssetFetcher = {
    async fetch(input, init) {
      const req = input instanceof Request ? input : new Request(String(input), init);
      const url = new URL(req.url);
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
      if (!rel || rel.endsWith("/")) rel += "index.html";
      fetches.push(`${req.method}:${rel}`);
      const entry = files[rel];
      if (!entry) {
        if (opts.spaHtmlFallback && files["index.html"]) {
          const fallback = files["index.html"];
          const raw = typeof fallback.body === "string" ? fallback.body : fallback.body;
          const bytes = typeof raw === "string" ? new TextEncoder().encode(raw) : raw;
          return new Response(req.method === "HEAD" ? null : new Uint8Array(bytes), {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Content-Length": String(bytes.byteLength),
            },
          });
        }
        return new Response("Not Found", { status: 404 });
      }
      const bytes =
        typeof entry.body === "string" ? new TextEncoder().encode(entry.body) : entry.body;
      return new Response(req.method === "HEAD" ? null : new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type": entry.type ?? contentTypeForPath(rel),
          "Content-Length": String(bytes.byteLength),
          ...(entry.headers ?? {}),
        },
      });
    },
  };
  return { fetcher, fetches };
}

function makeContext(
  url: string,
  fetcher: PagesAssetFetcher,
  init: RequestInit = {},
  onNext?: (res: Response) => void,
): { context: PagesAdapterContext; nextCalls: number[] } {
  const nextCalls: number[] = [];
  const request = new Request(url, init);
  const context: PagesAdapterContext = {
    request,
    env: { ASSETS: fetcher },
    async next(nextInput, nextInit) {
      nextCalls.push(1);
      const res = await fetcher.fetch(nextInput ?? request, nextInit);
      onNext?.(res);
      return res;
    },
  };
  return { context, nextCalls };
}

async function callMcp(
  fetcher: PagesAssetFetcher,
  payload: unknown,
  opts: {
    origin?: string;
    method?: string;
    headers?: Record<string, string>;
    bodyRaw?: string;
  } = {},
) {
  const origin = opts.origin ?? "https://example.sorane.dev";
  const { context, nextCalls } = makeContext(`${origin}/_mcp`, fetcher, {
    method: opts.method ?? "POST",
    headers: opts.headers ?? { "Content-Type": "application/json" },
    body:
      opts.bodyRaw ??
      (opts.method === "OPTIONS" || opts.method === "GET" ? undefined : JSON.stringify(payload)),
  });
  const res = await handlePagesRequest(context);
  return { res, nextCalls };
}

describe("Cloudflare Pages Functions adapter (@sorane/core/pages-adapter)", () => {
  test("zero node:* imports so it works without nodejs_compat", () => {
    const src = readFileSync(
      resolve(import.meta.dirname, "../packages/core/src/pages-adapter.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/from\s+["']node:/);
    expect(src).not.toMatch(/import\s+["']node:/);
  });

  test("safeAssetPath blocks traversal, dotfiles, reserved CF files, and allows .well-known", () => {
    expect(safeAssetPath("guide.md")).toBe(true);
    expect(safeAssetPath("assets/search-index.json")).toBe(true);
    expect(safeAssetPath(".well-known/tdmrep.json")).toBe(true);

    expect(safeAssetPath("")).toBe(false);
    expect(safeAssetPath("/guide.md")).toBe(false);
    expect(safeAssetPath("../secret.json")).toBe(false);
    expect(safeAssetPath("a/../b.md")).toBe(false);
    expect(safeAssetPath(".env")).toBe(false);
    expect(safeAssetPath("_headers")).toBe(false);
    expect(safeAssetPath("_redirects")).toBe(false);
    expect(safeAssetPath("_routes.json")).toBe(false);
    expect(safeAssetPath("_worker.js")).toBe(false);
    expect(safeAssetPath("functions/_middleware.ts")).toBe(false);
    expect(safeAssetPath("guide.md?foo=bar")).toBe(false);
  });

  test("planContentNegotiation respects RFC 9110 q-values and wildcard rules", () => {
    const browserPlan = planContentNegotiation(
      "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "guide.html",
    );
    expect(browserPlan.varyAccept).toBe(true);
    expect(browserPlan.candidates).toEqual([]);

    const mdPlan = planContentNegotiation("text/markdown, text/html;q=0.8", "guide.html");
    expect(mdPlan.candidates).toEqual([{ path: "guide.md", mime: "text/markdown; charset=utf-8" }]);

    const indexTtlPlan = planContentNegotiation(
      "text/turtle, application/ld+json;q=0.5",
      "index.html",
    );
    expect(indexTtlPlan.candidates.map((c) => c.path)).toEqual([
      "catalog-dcat.ttl",
      "catalog-dcat.jsonld",
      "catalog.jsonld",
    ]);
  });

  test("mergeVaryHeader and appendLinkHeaders preserve existing headers without duplicates", () => {
    const h = new Headers({
      Vary: "Origin, Accept-Encoding",
      Link: '</policy.odrl.jsonld>; rel="describedby"; type="application/ld+json"',
    });
    mergeVaryHeader(h, "Accept");
    mergeVaryHeader(h, "accept");
    expect(h.get("Vary")).toBe("Origin, Accept-Encoding, Accept");

    appendLinkHeaders(h, [
      '</policy.odrl.jsonld>; rel="describedby"; type="application/ld+json"',
      '<https://example.sorane.dev/_mcp>; rel="service-desc"; type="application/json"; title="MCP"',
    ]);
    const linkHeader = h.get("Link") ?? "";
    expect(linkHeader).toContain('rel="describedby"');
    expect(linkHeader).toContain('rel="service-desc"');
    expect(linkHeader.match(/rel="describedby"/g)?.length).toBe(1);
  });

  test("browser HTML pass-through makes zero extra ASSETS.fetch calls and preserves Link + Vary headers", async () => {
    const { fetcher, fetches } = createMemoryAssets({
      "guide.html": {
        body: "<h1>Guide</h1>",
        headers: {
          Link: '</policy.odrl.jsonld>; rel="describedby"; type="application/ld+json"',
          Vary: "Accept-Encoding",
        },
      },
      "guide.md": { body: "# Guide\n" },
    });
    const middleware = createPagesMiddleware({ contentNegotiation: true, mcp: true });
    const { context, nextCalls } = makeContext("https://example.sorane.dev/guide.html", fetcher, {
      headers: { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
    });

    const res = await middleware(context);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<h1>Guide</h1>");
    expect(nextCalls.length).toBe(1);
    expect(fetches).toEqual(["GET:guide.html"]);
    expect(res.headers.get("Vary")).toBe("Accept-Encoding, Accept");
    const link = res.headers.get("Link") ?? "";
    expect(link).toContain('rel="describedby"');
    expect(link).toContain('<https://example.sorane.dev/_mcp>; rel="service-desc"');
  });

  test("Content Negotiation serves Markdown, Turtle, JSON-LD, llms.txt, and ignores HTML fallback 200", async () => {
    const { fetcher } = createMemoryAssets(
      {
        "index.html": { body: "<h1>Home</h1>" },
        "catalog-dcat.ttl": { body: "@prefix dcat: <http://www.w3.org/ns/dcat#> ." },
        "catalog-dcat.jsonld": { body: '{"@graph":[]}' },
        "catalog.jsonld": { body: '{"dataset":[],"hasPart":[]}' },
        "llms.txt": { body: "# Site\n" },
        "guide.html": { body: "<h1>Guide</h1>" },
        "guide.md": { body: "# Guide\n" },
        "only-html.html": { body: "<h1>Only HTML</h1>" },
      },
      { spaHtmlFallback: true },
    );

    // 1. /guide.html with Accept: text/markdown -> guide.md
    const mdRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/guide.html", fetcher, {
        headers: { Accept: "text/markdown, text/html;q=0.8" },
      }).context,
    );
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(mdRes.headers.get("Content-Location")).toBe("/guide.md");
    expect(mdRes.headers.get("Vary")).toBe("Accept");
    expect(await mdRes.text()).toBe("# Guide\n");

    // 2. HEAD /guide.html with Accept: text/markdown -> empty body
    const headMd = await handlePagesRequest(
      makeContext("https://example.sorane.dev/guide.html", fetcher, {
        method: "HEAD",
        headers: { Accept: "text/markdown" },
      }).context,
    );
    expect(headMd.status).toBe(200);
    expect(headMd.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(await headMd.text()).toBe("");

    // 3. / with Accept: text/turtle -> catalog-dcat.ttl
    const ttlRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/", fetcher, {
        headers: { Accept: "text/turtle" },
      }).context,
    );
    expect(ttlRes.headers.get("Content-Location")).toBe("/catalog-dcat.ttl");
    expect(ttlRes.headers.get("Content-Type")).toBe("text/turtle; charset=utf-8");

    // 4. / with Accept: application/ld+json -> catalog-dcat.jsonld
    const ldRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/", fetcher, {
        headers: { Accept: "application/ld+json" },
      }).context,
    );
    expect(ldRes.headers.get("Content-Location")).toBe("/catalog-dcat.jsonld");

    // 5. / with Accept: text/markdown -> llms.txt
    const llmsRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/", fetcher, {
        headers: { Accept: "text/markdown" },
      }).context,
    );
    expect(llmsRes.headers.get("Content-Location")).toBe("/llms.txt");

    // 6. catalog-dcat.jsonld <-> catalog-dcat.ttl
    const dcatNegotiated = await handlePagesRequest(
      makeContext("https://example.sorane.dev/catalog-dcat.jsonld", fetcher, {
        headers: { Accept: "text/turtle" },
      }).context,
    );
    expect(dcatNegotiated.headers.get("Content-Location")).toBe("/catalog-dcat.ttl");

    // 7. Missing only-html.md with SPA HTML 200 fallback -> must NOT serve HTML as text/markdown!
    const fallbackRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/only-html.html", fetcher, {
        headers: { Accept: "text/markdown, text/html;q=0.5" },
      }).context,
    );
    expect(fallbackRes.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(await fallbackRes.text()).toBe("<h1>Only HTML</h1>");
  });

  test("POST /_contact passes through untouched and /feed.xml emits valid HTTPS WebSub Link", async () => {
    const { fetcher } = createMemoryAssets({
      "feed.xml": { body: "<feed/>" },
    });

    const contactCtx = makeContext("https://example.sorane.dev/_contact", fetcher, {
      method: "POST",
      body: "hello",
    });
    const contactRes = await handlePagesRequest(contactCtx.context);
    expect(contactCtx.nextCalls.length).toBe(1);
    expect(contactRes.status).toBe(404);

    const feedRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/feed.xml", fetcher).context,
      { websubHub: "https://pubsubhubbub.appspot.com/" },
    );
    const feedLinks = feedRes.headers.get("Link") ?? "";
    expect(feedLinks).toContain('<https://pubsubhubbub.appspot.com/>; rel="hub"');
    expect(feedLinks).toContain('<https://example.sorane.dev/feed.xml>; rel="self"');

    const unsafeFeedRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/feed.xml", fetcher).context,
      { websubHub: "http://insecure.example/" },
    );
    expect(unsafeFeedRes.headers.get("Link")).toBe(null);
  });

  test("Remote MCP protocol handling, 5 tools, and resources/list + resources/read", async () => {
    const catalog = {
      url: "https://example.sorane.dev/",
      dataset: [
        {
          "@type": "Dataset",
          url: "https://example.sorane.dev/transit.html",
          name: "Transit Stops",
          description: "Open transit dataset",
          keywords: ["transport", "csv"],
        },
      ],
      hasPart: [
        {
          "@type": "Article",
          url: "https://example.sorane.dev/guide.html",
          name: "Usage Guide",
          description: "How to consume open data",
          keywords: ["docs"],
        },
      ],
    };
    const { fetcher } = createMemoryAssets({
      "catalog.jsonld": { body: JSON.stringify(catalog) },
      "catalog-dcat.jsonld": {
        body: JSON.stringify({
          "dcat:dataset": [{ "@id": "https://example.sorane.dev/transit.html" }],
        }),
      },
      "guide.md": { body: "# Usage Guide\nHello world\n" },
      "transit.md": { body: "# Transit Stops\nCSV download\n" },
      "llms.txt": { body: "# Demo\n" },
      "policy.odrl.jsonld": { body: JSON.stringify({ "@type": "Offer", permission: [] }) },
      ".well-known/tdmrep.json": {
        body: JSON.stringify([{ location: "/*", "tdm-reservation": 0 }]),
      },
      "robots.txt": {
        body: "User-agent: *\nAllow: /\nContent-Signal: ai-train=yes, search=yes, ai-input=yes\n",
      },
      "assets/search-index.json": {
        body: JSON.stringify({
          chunks: [
            {
              url: "transit.html#csv",
              title: "Transit Stops",
              heading_path: "CSV Download",
              doc_type: "dataset",
              tags: "transport csv",
              snippet: "Download GTFS stops in CSV format.",
            },
            {
              url: "guide.html",
              title: "Usage Guide",
              heading_path: "",
              doc_type: "article",
              tags: "docs",
              snippet: "Overview of open data endpoints.",
            },
          ],
        }),
      },
      _headers: { body: "/*\n  X-Frame-Options: DENY\n" },
      ".env": { body: "SECRET=1\n" },
      "huge.json": { body: "x".repeat(200) },
    });

    // OPTIONS & invalid methods/content-type/size/json
    const opt = await callMcp(fetcher, null, { method: "OPTIONS" });
    expect(opt.res.status).toBe(204);
    expect(opt.res.headers.get("Access-Control-Allow-Methods")).toContain("POST");

    const getMethod = await callMcp(fetcher, null, { method: "GET" });
    expect(getMethod.res.status).toBe(405);
    expect(getMethod.res.headers.get("Allow")).toBe("POST, OPTIONS");

    const badCt = await callMcp(
      fetcher,
      { jsonrpc: "2.0", method: "ping" },
      { headers: { "Content-Type": "text/plain" } },
    );
    expect(badCt.res.status).toBe(415);

    const tooBig = await callMcp(fetcher, null, { bodyRaw: "x".repeat(17000) });
    expect(tooBig.res.status).toBe(413);

    const badJson = await callMcp(fetcher, null, { bodyRaw: "{broken" });
    expect(badJson.res.status).toBe(400);

    // initialize / notifications/initialized / ping / tools/list
    const init = await callMcp(fetcher, { jsonrpc: "2.0", id: 1, method: "initialize" });
    const initBody = (await init.res.json()) as { result: { serverInfo: { name: string } } };
    expect(initBody.result.serverInfo.name).toBe("sorane-pages-mcp");

    const notif = await callMcp(fetcher, { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(notif.res.status).toBe(202);

    const toolsRes = await callMcp(fetcher, { jsonrpc: "2.0", id: 2, method: "tools/list" });
    const toolsBody = (await toolsRes.res.json()) as { result: { tools: Array<{ name: string }> } };
    expect(toolsBody.result.tools.map((t) => t.name)).toEqual([
      "list_pages",
      "get_page",
      "list_datasets",
      "get_usage_policy",
      "search_content",
    ]);

    // list_pages with filter
    const listRes = await callMcp(fetcher, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "list_pages", arguments: { type: "dataset", query: "transit" } },
    });
    const listParsed = JSON.parse(
      ((await listRes.res.json()) as { result: { content: Array<{ text: string }> } }).result
        .content[0]!.text,
    ) as { items: Array<{ name: string }> };
    expect(listParsed.items.length).toBe(1);
    expect(listParsed.items[0]!.name).toBe("Transit Stops");

    // get_page (.html -> .md and unsafe path blocked)
    const pageRes = await callMcp(fetcher, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "get_page", arguments: { path: "/guide.html" } },
    });
    const pageJson = (await pageRes.res.json()) as { result: { content: Array<{ text: string }> } };
    expect(pageJson.result.content[0]!.text).toContain("# Usage Guide");

    const traversalRes = await callMcp(fetcher, {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "get_page", arguments: { path: "../_headers" } },
    });
    const traversalJson = (await traversalRes.res.json()) as { result: { isError: boolean } };
    expect(traversalJson.result.isError).toBe(true);

    // list_datasets
    const dsRes = await callMcp(fetcher, {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "list_datasets", arguments: {} },
    });
    const dsJson = (await dsRes.res.json()) as { result: { content: Array<{ text: string }> } };
    expect(dsJson.result.content[0]!.text).toContain("dcat:dataset");

    // get_usage_policy (ODRL + TDMRep + robots.txt Content-Signal)
    const polRes = await callMcp(fetcher, {
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "get_usage_policy", arguments: {} },
    });
    const polParsed = JSON.parse(
      ((await polRes.res.json()) as { result: { content: Array<{ text: string }> } }).result
        .content[0]!.text,
    ) as { odrl: { "@type": string }; tdmrep: unknown[]; contentSignal: string };
    expect(polParsed.odrl["@type"]).toBe("Offer");
    expect(polParsed.tdmrep.length).toBe(1);
    expect(polParsed.contentSignal).toBe("ai-train=yes, search=yes, ai-input=yes");

    // search_content
    const searchRes = await callMcp(fetcher, {
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: { name: "search_content", arguments: { query: "gtfs transit", doc_type: "dataset" } },
    });
    const searchParsed = JSON.parse(
      ((await searchRes.res.json()) as { result: { content: Array<{ text: string }> } }).result
        .content[0]!.text,
    ) as { source: string; hits: Array<{ title: string; score: number }> };
    expect(searchParsed.source).toBe("search-index");
    expect(searchParsed.hits[0]!.title).toBe("Transit Stops");

    // resources/list & resources/read
    const resList = await callMcp(fetcher, { jsonrpc: "2.0", id: 9, method: "resources/list" });
    const resListBody = (await resList.res.json()) as {
      result: { resources: Array<{ uri: string; name: string }> };
    };
    const uris = resListBody.result.resources.map((r) => r.uri);
    expect(uris).toContain("sorane://example.sorane.dev/policy.odrl.jsonld");
    expect(uris).toContain("sorane://example.sorane.dev/guide.md");
    expect(uris).not.toContain("sorane://example.sorane.dev/_headers");

    const resRead = await callMcp(fetcher, {
      jsonrpc: "2.0",
      id: 10,
      method: "resources/read",
      params: { uri: "sorane://example.sorane.dev/guide.md" },
    });
    const resReadBody = (await resRead.res.json()) as {
      result: { contents: Array<{ text: string }> };
    };
    expect(resReadBody.result.contents[0]!.text).toContain("# Usage Guide");

    // Reserved/hidden/oversized blocked
    for (const blocked of ["_headers", ".env", "../secret.json", "missing.md"]) {
      const r = await callMcp(fetcher, {
        jsonrpc: "2.0",
        id: 11,
        method: "resources/read",
        params: { uri: `sorane://example.sorane.dev/${blocked}` },
      });
      const b = (await r.res.json()) as { error?: { code: number } };
      expect(b.error?.code).toBe(-32002);
    }

    // maxAssetBytes guard
    const smallCapRes = await handlePagesRequest(
      makeContext("https://example.sorane.dev/_mcp", fetcher, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 12,
          method: "resources/read",
          params: { uri: "sorane://example.sorane.dev/huge.json" },
        }),
      }).context,
      { maxAssetBytes: 100 },
    );
    const smallCapJson = (await smallCapRes.json()) as { error?: { code: number } };
    expect(smallCapJson.error?.code).toBe(-32002);
  });

  test("end-to-end against real runBuild output serves negotiated assets and MCP tools", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "sorane-pages-e2e-"));
    try {
      const contentDir = join(tmp, "content");
      const distDir = join(tmp, "dist");
      mkdirSync(contentDir, { recursive: true });
      writeFileSync(
        join(contentDir, "index.md"),
        "---\ntype: article\ntitle: Home\nprofile: sorane-okf/0.3\n---\n\nWelcome.\n",
      );
      writeFileSync(
        join(contentDir, "stops.md"),
        `---
type: dataset
title: Bus Stops
description: Municipal transit stops.
resource: https://e2e.sorane.dev/datasets/stops
license: CC-BY-4.0
profile: sorane-okf/0.3
timestamp: 2026-01-01
publisher:
  name: Transit Bureau
  url: https://e2e.sorane.dev
distributions:
  - title: Stops CSV
    format: csv
    accessURL: https://e2e.sorane.dev/stops.csv
---

Stop dataset.
`,
      );

      await runBuild({
        cwd: tmp,
        clean: true,
        config: {
          site: {
            title: "Pages E2E",
            description: "Adapter E2E site",
            base_url: "https://e2e.sorane.dev",
            lang: "ja",
            license: "CC-BY-4.0",
            open_data: { dcat_catalog: true },
            usage_policy: {
              tdm: "allow",
              ai_training: "allow",
              search: "allow",
              attribution: true,
            },
          },
          build: {
            content_dir: "content",
            out_dir: distDir,
            permalink: "{{slug}}.html",
            static_dir: "static",
            outputs: {
              catalog: true,
              llms_txt: true,
              md_alternate: true,
              feed: true,
            },
          },
        },
      });

      const diskAssets: PagesAssetFetcher = {
        async fetch(input, init) {
          const req = input instanceof Request ? input : new Request(String(input), init);
          let rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, "");
          if (!rel || rel.endsWith("/")) rel += "index.html";
          const full = join(distDir, rel);
          if (!existsSync(full)) return new Response("Not Found", { status: 404 });
          const bytes = readFileSync(full);
          return new Response(req.method === "HEAD" ? null : bytes, {
            status: 200,
            headers: {
              "Content-Type": contentTypeForPath(rel),
              "Content-Length": String(bytes.byteLength),
            },
          });
        },
      };

      const mdRes = await handlePagesRequest(
        makeContext("https://e2e.sorane.dev/stops.html", diskAssets, {
          headers: { Accept: "text/markdown" },
        }).context,
      );
      expect(mdRes.status).toBe(200);
      expect(await mdRes.text()).toContain("Bus Stops");

      const ttlRes = await handlePagesRequest(
        makeContext("https://e2e.sorane.dev/", diskAssets, {
          headers: { Accept: "text/turtle" },
        }).context,
      );
      expect(ttlRes.status).toBe(200);
      expect(await ttlRes.text()).toContain("dcat:Dataset");

      const mcpPolicy = await callMcp(
        diskAssets,
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_usage_policy", arguments: {} },
        },
        { origin: "https://e2e.sorane.dev" },
      );
      const mcpPolJson = JSON.parse(
        ((await mcpPolicy.res.json()) as { result: { content: Array<{ text: string }> } }).result
          .content[0]!.text,
      ) as { odrl: unknown; tdmrep: unknown; contentSignal: string };
      expect(mcpPolJson.odrl).not.toBe(null);
      expect(mcpPolJson.tdmrep).not.toBe(null);
      expect(mcpPolJson.contentSignal).toContain("ai-train=yes");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
