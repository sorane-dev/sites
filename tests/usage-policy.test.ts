import { describe, expect, test } from "./_expect.ts";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildOdrlPolicyJsonLd,
  buildRobotsTxt,
  buildTdmRepJson,
  formatContentSignal,
  mergeConfig,
  resolveEffectivePagePolicy,
  resolveSiteUsagePolicy,
  runBuild,
  validateSiteContent,
  validateUsagePolicyConfig,
} from "../packages/core/src/index.ts";
import { buildSecurityHeadersFile } from "../packages/core/src/security/security-headers.ts";

describe("usage-policy IR & projectors", () => {
  test("resolves ODRL 2.2 Offer, W3C TDMRep, and Content-Signal", () => {
    const config = mergeConfig({
      site: {
        title: "Gov Portal",
        description: "Open data",
        base_url: "https://gov.example",
        lang: "ja",
        organization: { name: "Example Agency", url: "https://gov.example" },
        usage_policy: {
          tdm: "deny",
          ai_training: "deny",
          ai_input: "allow",
          search: "allow",
          commercial: "allow",
          attribution: true,
          rules: [
            {
              location: "/datasets/*",
              tdm: "allow",
              ai_training: "allow",
              attribution: true,
            },
          ],
        },
      },
    });

    const sitePolicy = resolveSiteUsagePolicy(config.site);
    expect(sitePolicy.enabled).toBe(true);
    expect(formatContentSignal(sitePolicy.site)).toBe("ai-train=no, search=yes, ai-input=yes");

    const odrl = JSON.parse(
      buildOdrlPolicyJsonLd({
        baseUrl: "https://gov.example",
        sitePolicy,
        pageEntries: [
          {
            slug: "special",
            outRel: "special.html",
            pageUrl: "https://gov.example/special.html",
            effective: {
              directives: {
                tdm: "deny",
                ai_training: "deny",
                ai_input: "deny",
                search: "allow",
                commercial: "deny",
                attribution: true,
              },
              overridden: true,
              warnings: [],
            },
          },
        ],
      }),
    ) as { "@graph": Record<string, unknown>[] };

    expect(odrl["@graph"].length).toBe(3);
    const siteOffer = odrl["@graph"][0]!;
    expect(siteOffer["@type"]).toBe("odrl:Offer");
    expect(siteOffer["odrl:uid"]).toBe("https://gov.example/policy.odrl.jsonld#site-policy");
    expect(JSON.stringify(siteOffer["odrl:prohibition"])).toContain("tdm:mine");
    expect(JSON.stringify(siteOffer["odrl:prohibition"])).toContain("dpv-ai:Training");
    expect(JSON.stringify(siteOffer["odrl:permission"])).toContain("dpv-ai:Inference");
    expect(JSON.stringify(siteOffer["odrl:permission"])).toContain("odrl:index");
    expect(JSON.stringify(siteOffer["odrl:permission"])).toContain("odrl:attribute");

    const tdmrep = JSON.parse(
      buildTdmRepJson({
        baseUrl: "https://gov.example",
        sitePolicy,
        pageEntries: [
          {
            slug: "special",
            outRel: "special.html",
            pageUrl: "https://gov.example/special.html",
            effective: {
              directives: {
                tdm: "deny",
                ai_training: "deny",
                ai_input: "deny",
                search: "allow",
              },
              overridden: true,
              warnings: [],
            },
          },
        ],
      }),
    ) as Array<Record<string, unknown>>;

    expect(tdmrep.map((r) => r.location)).toEqual(["/special.html", "/datasets/*", "/*"]);
    expect(tdmrep[0]!["tdm-reservation"]).toBe(1);
    expect(tdmrep[0]!["tdm-policy"]).toBe("https://gov.example/policy.odrl.jsonld#page-special");
    expect(tdmrep[1]!["tdm-reservation"]).toBe(0);
    expect(tdmrep[1]!["tdm-policy"]).toBe(undefined);
    expect(tdmrep[2]!["tdm-reservation"]).toBe(1);
    expect(tdmrep[2]!["tdm-policy"]).toBe("https://gov.example/policy.odrl.jsonld#site-policy");
  });

  test("enforces P0-1 trust boundaries on frontmatter overrides", () => {
    const baseCfg = mergeConfig({
      site: {
        title: "Trust Site",
        description: "desc",
        base_url: "https://trust.example",
        lang: "en",
        usage_policy: {
          tdm: "deny",
          ai_training: "deny",
          search: "allow",
          attribution: true,
        },
      },
    });

    const restrictPolicy = resolveSiteUsagePolicy(baseCfg.site);
    const attemptedLoosen = resolveEffectivePagePolicy(restrictPolicy, "post.html", {
      tdm: "allow",
      ai_training: "allow",
      search: "deny",
      attribution: false,
    });
    expect(attemptedLoosen.directives.tdm).toBe("deny");
    expect(attemptedLoosen.directives.ai_training).toBe("deny");
    expect(attemptedLoosen.directives.search).toBe("deny");
    expect(attemptedLoosen.directives.attribution).toBe(true);
    expect(attemptedLoosen.warnings.length).toBe(3);

    const disabledCfg = mergeConfig({
      site: {
        ...baseCfg.site,
        usage_policy: {
          ...baseCfg.site.usage_policy,
          frontmatter_override: "disabled",
        },
      },
    });
    const disabledRes = resolveEffectivePagePolicy(
      resolveSiteUsagePolicy(disabledCfg.site),
      "post.html",
      { search: "deny" },
    );
    expect(disabledRes.directives.search).toBe("allow");
    expect(disabledRes.warnings[0]).toContain("disabled");

    const allowCfg = mergeConfig({
      site: {
        ...baseCfg.site,
        usage_policy: {
          ...baseCfg.site.usage_policy,
          frontmatter_override: "allow-override",
        },
      },
    });
    const allowRes = resolveEffectivePagePolicy(
      resolveSiteUsagePolicy(allowCfg.site),
      "post.html",
      { tdm: "allow" },
    );
    expect(allowRes.directives.tdm).toBe("allow");
    expect(allowRes.warnings.length).toBe(0);
  });

  test("validates usage_policy config and sanitizes robots/headers", () => {
    const badCfg = mergeConfig({
      site: {
        title: "Bad",
        description: "desc",
        base_url: "https://bad.example",
        lang: "en",
        usage_policy: {
          policy_url: "http://insecure.example/policy",
          rules: [{ location: "no-leading-slash", tdm: "deny" }],
        },
      },
    });
    const findings = validateUsagePolicyConfig(badCfg.site);
    expect(findings.length).toBe(2);
    expect(findings[0]!.severity).toBe("error");

    const robots = buildRobotsTxt("https://ex.dev", {
      contentSignal: "ai-train=no, search=yes\r\nEvil: injected",
    });
    expect(robots).toContain("Content-Signal: ai-train=no, search=yesEvil: injected");
    expect(robots).not.toContain("\r");

    const defaultHeaders = buildSecurityHeadersFile({});
    expect(defaultHeaders).not.toContain("TDM-Reservation");
    expect(defaultHeaders).not.toContain("Content-Signal");

    const policyHeaders = buildSecurityHeadersFile(
      { csp_profile: "strict" },
      {
        tdmReservation: 1,
        tdmPolicy: "https://ex.dev/policy.odrl.jsonld#site-policy",
        contentSignal: "ai-train=no, search=yes",
        odrlPolicyUrl: "https://ex.dev/policy.odrl.jsonld",
        pathPolicies: [
          { location: "/datasets/*", tdmReservation: 0, contentSignal: "ai-train=yes" },
        ],
      },
    );
    expect(policyHeaders).toContain("  TDM-Reservation: 1");
    expect(policyHeaders).toContain("  TDM-Policy: https://ex.dev/policy.odrl.jsonld#site-policy");
    expect(policyHeaders).toContain("  Content-Signal: ai-train=no, search=yes");
    expect(policyHeaders).toContain(
      '  Link: <https://ex.dev/policy.odrl.jsonld>; rel="describedby"; type="application/ld+json"',
    );
    expect(policyHeaders).toContain(
      "/datasets/*\n  TDM-Reservation: 0\n  Content-Signal: ai-train=yes",
    );
  });
});

describe("end-to-end build with DCAT + ODRL + TDMRep", () => {
  test("emits all protocol outputs and links when configured, and omits them when unconfigured", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-policy-e2e-"));
    try {
      mkdirSync(join(dir, "content"), { recursive: true });
      writeFileSync(
        join(dir, "content/index.md"),
        "---\ntype: index\ntitle: Portal\nprofile: sorane-okf/0.3\n---\n\nWelcome.\n",
      );
      writeFileSync(
        join(dir, "content/dataset.md"),
        "---\ntype: dataset\ntitle: City Data\ndescription: Metrics\nresource: https://ex.dev/data/city\nlicense: CC-BY-4.0\nprofile: sorane-okf/0.3\npublisher:\n  name: City\n  email: data@ex.dev\ndistributions:\n  - title: CSV\n    format: csv\n    accessURL: https://ex.dev/static/city.csv\n    checksum: sha256:abcdef0123456789\nusage_policy:\n  ai_input: deny\n---\n\nDataset body.\n",
      );
      writeFileSync(
        join(dir, "content/article.md"),
        "---\ntype: article\ntitle: Note\nprofile: sorane-okf/0.3\nusage_policy:\n  tdm: allow\n---\n\nAttempted loosen.\n",
      );

      const config = mergeConfig({
        preset: "gov",
        site: {
          title: "Portal",
          description: "Open portal",
          base_url: "https://ex.dev",
          lang: "en",
          organization: { name: "City", url: "https://ex.dev" },
          open_data: { dcat_catalog: true },
          usage_policy: {
            tdm: "deny",
            ai_training: "deny",
            ai_input: "allow",
            search: "allow",
          },
        },
      });

      const report = validateSiteContent(dir, config);
      expect(report.ok).toBe(true);
      expect(
        report.files.some((f) =>
          f.findings.some((x) => x.category === "policy" && x.message.includes("cannot loosen")),
        ),
      ).toBe(true);

      await runBuild({ cwd: dir, config, clean: true });

      const out = join(dir, "dist");
      expect(existsSync(join(out, "catalog-dcat.jsonld"))).toBe(true);
      expect(existsSync(join(out, "catalog-dcat.ttl"))).toBe(true);
      expect(existsSync(join(out, "policy.odrl.jsonld"))).toBe(true);
      expect(existsSync(join(out, ".well-known/tdmrep.json"))).toBe(true);

      const html = readFileSync(join(out, "dataset.html"), "utf8");
      expect(html).toContain('<meta name="tdm-reservation" content="1">');
      expect(html).toContain(
        '<meta name="tdm-policy" content="https://ex.dev/policy.odrl.jsonld#page-dataset">',
      );
      expect(html).toContain(
        '<link rel="describedby" type="application/ld+json" href="./policy.odrl.jsonld">',
      );
      expect(html).toContain(
        '<link rel="alternate" type="text/turtle" title="DCAT Catalog (Turtle)" href="./catalog-dcat.ttl">',
      );

      const llms = readFileSync(join(out, "llms.txt"), "utf8");
      expect(llms).toContain("catalog-dcat.ttl");
      expect(llms).toContain("## Usage policy");
      expect(llms).toContain("policy.odrl.jsonld");
      expect(llms).toContain(".well-known/tdmrep.json");

      const catalog = readFileSync(join(out, "catalog.jsonld"), "utf8");
      expect(catalog).toContain('"usageInfo": "https://ex.dev/policy.odrl.jsonld#site-policy"');
      expect(catalog).toContain('"usageInfo": "https://ex.dev/policy.odrl.jsonld#page-dataset"');

      const dcatTtl = readFileSync(join(out, "catalog-dcat.ttl"), "utf8");
      expect(dcatTtl).toContain("odrl:hasPolicy <https://ex.dev/policy.odrl.jsonld#page-dataset>");

      const headers = readFileSync(join(out, "_headers"), "utf8");
      expect(headers).toContain("TDM-Reservation: 1");
      expect(headers).toContain("Content-Signal: ai-train=no, search=yes, ai-input=yes");

      const robots = readFileSync(join(out, "robots.txt"), "utf8");
      expect(robots).toContain("Content-Signal: ai-train=no, search=yes, ai-input=yes");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("supports ODRL research_exception, temporal/spatial constraints, and show_badge footer (5B)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-policy-5b-"));
    try {
      mkdirSync(join(dir, "content"), { recursive: true });
      writeFileSync(
        join(dir, "content/index.md"),
        "---\ntype: index\ntitle: Research Portal\nprofile: sorane-okf/0.3\n---\n\nHome.\n",
      );
      writeFileSync(
        join(dir, "content/note.md"),
        "---\ntype: article\ntitle: Note\nprofile: sorane-okf/0.3\n---\n\nContent.\n",
      );

      const badDateCfg = mergeConfig({
        site: {
          title: "Bad Dates",
          description: "d",
          base_url: "https://ex.dev",
          lang: "ja",
          usage_policy: {
            valid_from: "2027-01-01",
            valid_until: "2026-01-01",
          },
        },
      });
      expect(validateUsagePolicyConfig(badDateCfg.site).some((f) => f.severity === "error")).toBe(
        true,
      );

      const config = mergeConfig({
        preset: "okf-site",
        site: {
          title: "Research Portal",
          description: "Research",
          base_url: "https://ex.dev",
          lang: "ja",
          usage_policy: {
            tdm: "deny",
            ai_training: "deny",
            research_exception: "allow",
            attribution: true,
            valid_from: "2026-01-01",
            valid_until: "2028-12-31",
            spatial: "JP",
            show_badge: true,
          },
        },
      });

      const report = validateSiteContent(dir, config);
      expect(report.ok).toBe(true);
      await runBuild({ cwd: dir, config, clean: true });

      const odrl = JSON.parse(readFileSync(join(dir, "dist/policy.odrl.jsonld"), "utf8")) as {
        "@graph": Record<string, unknown>[];
      };
      const perms = JSON.stringify(odrl["@graph"][0]!["odrl:permission"]);
      expect(perms).toContain("dpv:AcademicResearch");
      expect(perms).toContain("odrl:dateTime");
      expect(perms).toContain("2026-01-01");
      expect(perms).toContain("odrl:spatial");
      expect(perms).toContain('"JP"');

      const html = readFileSync(join(dir, "dist/note.html"), "utf8");
      expect(html).toContain('class="site-footer-policy"');
      expect(html).toContain("学術研究: 許可");
      expect(html).toContain('rel="describedby"');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("sorane policy CLI inspects site defaults, page overrides, P0-1 clamping, C2PA, and IPTC mappings", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-policy-cli-"));
    try {
      mkdirSync(join(dir, "content"), { recursive: true });
      writeFileSync(
        join(dir, "sorane.yaml"),
        `site:
  title: Policy CLI Site
  description: Demo
  base_url: https://cli.example
  lang: ja
  usage_policy:
    tdm: deny
    ai_training: deny
    ai_input: allow
    search: allow
    rules:
      - location: /open*
        tdm: allow
        ai_training: allow
`,
        "utf8",
      );
      writeFileSync(
        join(dir, "content/locked.md"),
        `---
type: article
title: Locked Article
profile: sorane-okf/0.3
usage_policy:
  ai_training: allow
  commercial: deny
---

Body.
`,
        "utf8",
      );
      writeFileSync(
        join(dir, "content/open-page.md"),
        `---
type: article
title: Open Article
profile: sorane-okf/0.3
---

Open body.
`,
        "utf8",
      );

      const cliMain = new URL("../packages/cli/src/main.ts", import.meta.url).pathname;
      const siteRaw = execFileSync(process.execPath, [cliMain, "policy", "--cwd", dir, "--json"], {
        encoding: "utf8",
      });
      const siteJson = JSON.parse(siteRaw) as {
        enabled: boolean;
        iptcDataMiningUri: string;
        c2paManifestConfig: {
          assertions: Array<{ label: string; data: { entries: Record<string, { use: string }> } }>;
        };
        overriddenPages: Array<{
          path: string;
          warnings: string[];
          directives: Record<string, unknown>;
        }>;
      };
      expect(siteJson.enabled).toBe(true);
      expect(siteJson.iptcDataMiningUri).toBe(
        "http://ns.useplus.org/ldf/vocab/DMI-PROHIBITED-EXCEPTSEARCHENGINEINDEXING",
      );
      expect(siteJson.c2paManifestConfig.assertions[0]!.label).toBe("c2pa.training-mining");
      expect(siteJson.c2paManifestConfig.assertions[0]!.data.entries["c2pa.ai_training"]!.use).toBe(
        "notAllowed",
      );
      const lockedOverride = siteJson.overriddenPages.find((p) => p.path === "/locked.html");
      expect(lockedOverride).not.toBe(undefined);
      expect(lockedOverride!.directives.ai_training).toBe("deny");
      expect(lockedOverride!.directives.commercial).toBe("deny");
      expect(lockedOverride!.warnings.length > 0).toBe(true);

      const pageRaw = execFileSync(
        process.execPath,
        [cliMain, "policy", "--cwd", dir, "--path", "/open-page.html", "--json"],
        { encoding: "utf8" },
      );
      const pageJson = JSON.parse(pageRaw) as {
        matchedFile: string;
        directives: Record<string, unknown>;
        headers: { tdmReservation?: number; contentSignal?: string };
        iptcDataMiningUri: string;
      };
      expect(pageJson.matchedFile).toBe("open-page.md");
      expect(pageJson.directives.tdm).toBe("allow");
      expect(pageJson.headers.tdmReservation).toBe(0);
      expect(pageJson.headers.contentSignal).toBe("ai-train=yes, search=yes, ai-input=yes");
      expect(pageJson.iptcDataMiningUri).toBe("http://ns.useplus.org/ldf/vocab/DMI-ALLOWED");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
