import { describe, expect, test } from "./_expect.ts";
import {
  buildDiscoveryLinks,
  negotiateFilePath,
} from "../packages/public-worker/src/negotiate.ts";
import type { Manifest } from "../packages/ssg-worker/src/manifest.ts";

function makeFiles(paths: string[]): Manifest["files"] {
  return paths.map((path) => ({
    path,
    digest: "0".repeat(64),
    bytes: 100,
    type: "application/octet-stream",
  }));
}

function makeManifest(paths: string[], overrides: Partial<Manifest> = {}): Manifest {
  return {
    schema: 1,
    policy: "sorane-workers-content-v1",
    engine: "sorane-sites",
    repository: "sorane-dev/test",
    commit: "a".repeat(40),
    tree: "b".repeat(40),
    baseUrl: "https://example.org/",
    files: makeFiles(paths),
    ...overrides,
  };
}

describe("public-worker negotiateFilePath", () => {
  test("index.html negotiates Turtle, DCAT JSON-LD, catalog.jsonld, llms.txt, and index.md", () => {
    const fullFiles = makeFiles([
      "index.html",
      "catalog-dcat.ttl",
      "catalog-dcat.jsonld",
      "llms.txt",
    ]);
    expect(negotiateFilePath("text/turtle", "index.html", fullFiles)).toEqual({
      path: "catalog-dcat.ttl",
      varyAccept: true,
    });
    expect(negotiateFilePath("application/ld+json", "index.html", fullFiles)).toEqual({
      path: "catalog-dcat.jsonld",
      varyAccept: true,
    });
    expect(negotiateFilePath("text/markdown", "index.html", fullFiles)).toEqual({
      path: "llms.txt",
      varyAccept: true,
    });
    expect(negotiateFilePath("text/html, text/markdown;q=0.5", "index.html", fullFiles)).toEqual({
      path: "index.html",
      varyAccept: true,
    });
    expect(
      negotiateFilePath("text/turtle;q=0.6, application/ld+json;q=0.9", "index.html", fullFiles),
    ).toEqual({
      path: "catalog-dcat.jsonld",
      varyAccept: true,
    });

    const fallbackFiles = makeFiles(["index.html", "catalog.jsonld", "index.md"]);
    expect(negotiateFilePath("application/ld+json", "index.html", fallbackFiles)).toEqual({
      path: "catalog.jsonld",
      varyAccept: true,
    });
    expect(negotiateFilePath("text/markdown", "index.html", fallbackFiles)).toEqual({
      path: "index.md",
      varyAccept: true,
    });

    const htmlOnly = makeFiles(["index.html"]);
    expect(negotiateFilePath("text/markdown", "index.html", htmlOnly)).toEqual({
      path: "index.html",
      varyAccept: false,
    });
  });

  test("article .html negotiates sibling .md only when present and preferred over html", () => {
    const files = makeFiles(["guide.html", "guide.md", "plain.html"]);
    expect(negotiateFilePath("text/markdown", "guide.html", files)).toEqual({
      path: "guide.md",
      varyAccept: true,
    });
    expect(negotiateFilePath("text/html, text/markdown;q=0.4", "guide.html", files)).toEqual({
      path: "guide.html",
      varyAccept: true,
    });
    expect(negotiateFilePath("text/markdown", "plain.html", files)).toEqual({
      path: "plain.html",
      varyAccept: false,
    });
  });

  test("catalog-dcat.jsonld and catalog-dcat.ttl negotiate reciprocally and non-negotiable paths pass through", () => {
    const files = makeFiles(["catalog-dcat.jsonld", "catalog-dcat.ttl", "assets/main.css"]);
    expect(negotiateFilePath("text/turtle", "catalog-dcat.jsonld", files)).toEqual({
      path: "catalog-dcat.ttl",
      varyAccept: true,
    });
    expect(negotiateFilePath("application/ld+json", "catalog-dcat.jsonld", files)).toEqual({
      path: "catalog-dcat.jsonld",
      varyAccept: true,
    });
    expect(negotiateFilePath("application/ld+json", "catalog-dcat.ttl", files)).toEqual({
      path: "catalog-dcat.jsonld",
      varyAccept: true,
    });
    expect(negotiateFilePath("text/turtle", "catalog-dcat.ttl", files)).toEqual({
      path: "catalog-dcat.ttl",
      varyAccept: true,
    });
    expect(negotiateFilePath("text/css", "assets/main.css", files)).toEqual({
      path: "assets/main.css",
      varyAccept: false,
    });
  });
});

describe("public-worker buildDiscoveryLinks", () => {
  test("builds RFC 8288 Link headers for HTML alternates, ODRL policy, MCP, and WebSub feed", () => {
    const manifest = makeManifest(
      [
        "docs/a b.html",
        "docs/a b.md",
        "catalog.jsonld",
        "catalog-dcat.ttl",
        "policy.odrl.jsonld",
        "feed.xml",
      ],
      {
        usagePolicy: { schema: 1, odrlPath: "policy.odrl.jsonld" },
        mcp: { schema: 1, enabled: true },
        websubHub: "https://hub.example.org/websub",
      },
    );

    const htmlLinks = buildDiscoveryLinks("docs/a b.html", manifest);
    expect(htmlLinks).toContain(
      '<https://example.org/docs/a%20b.md>; rel="alternate"; type="text/markdown"',
    );
    expect(htmlLinks).toContain(
      '<https://example.org/catalog.jsonld>; rel="alternate"; type="application/ld+json"',
    );
    expect(htmlLinks).toContain(
      '<https://example.org/catalog-dcat.ttl>; rel="alternate"; type="text/turtle"',
    );
    expect(htmlLinks).toContain(
      '<https://example.org/policy.odrl.jsonld>; rel="describedby"; type="application/ld+json"',
    );
    expect(htmlLinks).toContain(
      '<https://example.org/_mcp>; rel="service-desc"; type="application/json"; title="MCP"',
    );

    const feedLinks = buildDiscoveryLinks("feed.xml", manifest);
    expect(feedLinks).toContain('<https://hub.example.org/websub>; rel="hub"');
    expect(feedLinks).toContain('<https://example.org/feed.xml>; rel="self"');
  });

  test("omits unsafe non-https discovery links", () => {
    const manifest = makeManifest(["index.html", "index.md", "feed.xml"], {
      baseUrl: "http://insecure.example/",
      websubHub: "http://insecure.example/hub",
    });
    expect(buildDiscoveryLinks("index.html", manifest)).toEqual([]);
    expect(buildDiscoveryLinks("feed.xml", manifest)).toEqual([]);
  });
});
