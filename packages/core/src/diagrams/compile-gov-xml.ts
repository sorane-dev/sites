import { execFile, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Code, Root } from "mdast";
import { visit } from "unist-util-visit";
import type { DiagramsConfig, SecurityConfig } from "../config/config.ts";
import { escapeHtml, renderMarkdownDocument } from "../render/render.ts";
import { assertBinaryAllowed } from "../validate/validate-config-security.ts";
import { assertFileConfined } from "../security/safe-path.ts";
import type { ValidateFinding } from "../validate/validate-site.ts";
import { resolveConfinedProjectFile } from "./compile-native-fences.ts";

/** Built-in fence languages recognized by `sorane-xml` (v1.1.0). */
export const GOV_XML_FENCE_LANGUAGES: readonly string[] = [
  "gov-xml",
  "egov-xml",
  "egov-notice",
  "etax",
  "eltax",
  "tax-cert",
  "etax-poa",
  "tax-deduction",
  "kojo-xml",
  "crs-xml",
  "cbcr-xml",
  "oecd-tax-xml",
  "moj-touki",
  "touki-xml",
  "moj-map",
  "chizu-xml",
  "myna-xml",
  "fhir-xml",
  "jp-fhir",
  "jp-clins",
  "pmda-xml",
  "packins-xml",
  "e2b-r3",
  "icsr-xml",
  "pmda-icsr",
  "seijishikin",
  "political-funds",
  "jp-pint",
  "peppol-ubl",
  "ubl-xml",
  "cii-xml",
  "xrechnung-cii",
  "facturx-xml",
  "eforms-xml",
  "ted-eforms",
  "jma-xml",
  "l-alert",
  "cap-xml",
  "egov-law-xml",
  "law-xml",
  "akn-xml",
  "akoma-ntoso",
  "legaldocml",
  "jpo-xml",
  "edinet-xbrl",
  "xbrl-xml",
  "ixbrl",
  "iso20022",
  "zengin-xml",
  "boring-xml",
  "kunijiban",
  "cals-xml",
  "landxml",
  "j-landxml",
  "gsi-gml",
  "fgd-gml",
  "ksj-gml",
  "shakensho-xml",
  "oss-xml",
  "citygml",
  "plateau-gml",
  "kml",
  "kml-xml",
  "gpx-xml",
  "sdmx-xml",
  "estat-xml",
  "eegs-xml",
  "ontai-xml",
  "ghg-xml",
  "cyclonedx-xml",
  "spdx-xml",
  "jvn-xml",
  "scap-xml",
  "oval-xml",
  "xccdf-xml",
  "jats-xml",
  "epub-opf",
  "tei-xml",
  "ifc-xml",
  "ifcxml",
  "dcndl",
  "dcndl-xml",
  "ndl-rdf",
  "dcat-xml",
  "saml-xml",
  "xacml-xml",
  "ooxml-xml",
  "odf-xml",
  "rss-xml",
  "atom-xml",
  "nenkin-xml",
  "hellowork-xml",
  "shaho-xml",
  "nta-houjin",
  "nta-invoice-api",
  "houjin-bango",
  "geps-xml",
  "jacic-bid",
  "jp-procurement",
  "naccs-xml",
  "wco-xml",
  "ephyto-xml",
  "ectd-xml",
  "pmda-ectd",
  "myna-record",
  "myna-self-info",
  "kakenhi-xml",
  "kaigo-life",
  "election-xml",
  "bridge-inspection",
  "waterml-xml",
  "aixm-xml",
  "iwxxm-xml",
  "icba-xml",
  "kenchiku-kakunin",
  "prtr-xml",
  "jwnet-xml",
  "radiation-xml",
  "diet-xml",
  "jpcoar-xml",
  "oai-pmh",
  "ead-xml",
];

const BUILTIN_LANGUAGE_SET = new Set<string>(GOV_XML_FENCE_LANGUAGES);

export interface ResolvedGovXmlConfig {
  readonly enabled: boolean;
  readonly binary?: string;
  readonly views_dir?: string;
  readonly views: readonly string[];
}

export function resolveGovXmlConfig(config?: DiagramsConfig): ResolvedGovXmlConfig {
  if (!config || config.enabled === false) {
    return { enabled: false, views: [] };
  }
  const raw = config.gov_xml;
  if (raw === true) {
    return { enabled: true, views: [] };
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const views = Array.isArray(raw.views)
      ? raw.views.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      : [];
    return {
      enabled: raw.enabled !== false,
      ...(raw.binary !== undefined ? { binary: raw.binary } : {}),
      ...(raw.views_dir !== undefined ? { views_dir: raw.views_dir } : {}),
      views,
    };
  }
  return { enabled: false, views: [] };
}

export function isGovXmlEnabled(config?: DiagramsConfig): boolean {
  return resolveGovXmlConfig(config).enabled;
}

export function resolveGovXmlBinary(override?: string): string {
  return (
    override?.trim() ||
    process.env.SORANE_XML_BIN?.trim() ||
    process.env.SORANE_GOV_XML_BIN?.trim() ||
    "sorane-xml"
  );
}

function inside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

/** Resolve a project-relative directory path and reject escapes outside `cwd`. */
export function resolveConfinedProjectDir(
  cwd: string,
  rawPath: string,
  label: string,
): string {
  const trimmed = typeof rawPath === "string" ? rawPath.trim() : "";
  if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed) || isAbsolute(trimmed)) {
    throw new Error(`${label} must be a project-relative directory path`);
  }
  const root = realpathSync(resolve(cwd));
  const candidate = resolve(root, trimmed);
  if (!inside(root, candidate)) {
    throw new Error(`${label} must resolve inside the project`);
  }
  const stat = statSync(candidate, { throwIfNoEntry: false });
  if (!stat?.isDirectory()) {
    throw new Error(`${label} directory not found: ${trimmed}`);
  }
  const actual = realpathSync(candidate);
  if (!inside(root, actual) || !statSync(actual).isDirectory()) {
    throw new Error(`${label} must resolve to a directory inside the project`);
  }
  return actual;
}

export interface ResolvedGovXmlViews {
  readonly cliArgs: readonly string[];
  readonly validatePaths: readonly string[];
  readonly viewFiles: readonly string[];
}

/** Resolve confined `--views-dir` and `--view` paths for `sorane-xml`. */
export function resolveGovXmlViews(
  config: ResolvedGovXmlConfig,
  cwd?: string,
): ResolvedGovXmlViews {
  const cliArgs: string[] = [];
  const validatePaths: string[] = [];
  const viewFiles: string[] = [];
  const hasViewsDir = Boolean(config.views_dir?.trim());
  const hasViews = config.views.length > 0;
  if (!hasViewsDir && !hasViews) {
    return { cliArgs, validatePaths, viewFiles };
  }
  if (!cwd) {
    throw new Error("build.diagrams.gov_xml views_dir/views require cwd");
  }
  if (hasViewsDir) {
    const dirAbs = resolveConfinedProjectDir(
      cwd,
      config.views_dir!,
      "build.diagrams.gov_xml.views_dir",
    );
    cliArgs.push("--views-dir", dirAbs);
    validatePaths.push(dirAbs);
    const rootReal = realpathSync(resolve(cwd));
    for (const entry of readdirSync(dirAbs).sort()) {
      if (!entry.toLowerCase().endsWith(".json")) continue;
      const full = join(dirAbs, entry);
      if (statSync(full, { throwIfNoEntry: false })?.isFile()) {
        viewFiles.push(assertFileConfined(rootReal, full, "build.diagrams.gov_xml.views_dir"));
      }
    }
  }
  for (const viewPath of config.views) {
    const fileAbs = resolveConfinedProjectFile(
      cwd,
      viewPath,
      "build.diagrams.gov_xml.views",
    );
    cliArgs.push("--view", fileAbs);
    validatePaths.push(fileAbs);
    viewFiles.push(fileAbs);
  }
  return { cliArgs, validatePaths, viewFiles };
}

const MAX_VIEW_JSON_BYTES = 2 * 1024 * 1024;

function collectCustomFenceLanguages(viewFiles: readonly string[]): ReadonlySet<string> {
  const langs = new Set<string>();
  for (const file of viewFiles) {
    try {
      const st = statSync(file, { throwIfNoEntry: false });
      if (!st?.isFile() || st.size > MAX_VIEW_JSON_BYTES) continue;
      const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const fenceLanguages = (item as { fence_languages?: unknown }).fence_languages;
        if (!Array.isArray(fenceLanguages)) continue;
        for (const lang of fenceLanguages) {
          if (typeof lang === "string" && lang.trim().length > 0) {
            langs.add(lang.trim().toLowerCase());
          }
        }
      }
    } catch {
      // Malformed JSON views are reported by `sorane-xml` / `validate-view`.
    }
  }
  return langs;
}

/** Parse `key=value`, `key="value"`, or `key='value'` from a fence info string. */
export function parseGovXmlFenceAttr(info: string, key: string): string | undefined {
  const re = /(?:^|\s)([a-zA-Z0-9_-]+)=(?:"([^"]*)"|'([^']*)'|([^\s"']+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(info)) !== null) {
    if (match[1] === key) {
      return match[2] ?? match[3] ?? match[4] ?? "";
    }
  }
  return undefined;
}

/** Extract a relative `href` from a prolog `<?xml-stylesheet ...?>` processing instruction. */
export function extractXmlStylesheetHref(xml: string): string | undefined {
  const rootStart = xml.search(/<[a-zA-Z_]/);
  const prolog = rootStart >= 0 ? xml.slice(0, rootStart) : xml.slice(0, 4096);
  const piMatch = /<\?xml-stylesheet\b([\s\S]*?)\?>/i.exec(prolog);
  if (!piMatch) return undefined;
  const hrefMatch = /\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(piMatch[1] ?? "");
  const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? "").trim();
  if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) {
    return undefined;
  }
  return href;
}

/** Build a sandboxed `<iframe class="sorane-gov-form" sandbox="" srcdoc="...">` tag. */
export function buildGovXmlFormIframe(sanitizedHtml: string, title: string): string {
  const safeTitle = escapeHtml(title.trim() || "公文書フォーム");
  const safeSrcdoc = escapeHtml(sanitizedHtml);
  return `<iframe class="sorane-gov-form" sandbox="" title="${safeTitle}" srcdoc="${safeSrcdoc}"></iframe>`;
}

function runGovXmlExec(binary: string, args: readonly string[]): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    execFile(
      binary,
      [...args],
      {
        encoding: "utf8",
        timeout: 15_000,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = stderr?.trim();
          reject(
            new Error(
              detail
                ? `sorane-xml failed: ${detail}`
                : `sorane-xml failed: ${error.message}`,
              { cause: error },
            ),
          );
        } else {
          resolvePromise(stdout);
        }
      },
    );
  });
}

export interface CompileGovXmlFencesOptions {
  readonly cwd?: string;
  readonly warn?: (message: string) => void;
  /** True only when `build.security.strict_html === false && allow_embeds === true`. */
  readonly allowFormIframe?: boolean;
  readonly security?: SecurityConfig;
}

/**
 * Compile `sorane-xml` code fences in an mdast tree into pre-rendered HTML fragments
 * injected post-sanitization by `rehypeNativeFences`.
 */
export async function compileGovXmlFences(
  tree: Root,
  diagramConfig: DiagramsConfig,
  opts: CompileGovXmlFencesOptions = {},
): Promise<ReadonlyMap<string, string>> {
  const govConfig = resolveGovXmlConfig(diagramConfig);
  if (!govConfig.enabled) return new Map();

  const resolvedViews = resolveGovXmlViews(govConfig, opts.cwd);
  const customLangs = collectCustomFenceLanguages(resolvedViews.viewFiles);

  const fences: Code[] = [];
  visit(tree, "code", (node) => {
    const lang = node.lang?.trim().toLowerCase();
    if (!lang || lang === "sorane-native") return;
    if (BUILTIN_LANGUAGE_SET.has(lang) || customLangs.has(lang)) {
      fences.push(node);
    }
  });
  if (fences.length === 0) return new Map();

  if (govConfig.binary) {
    assertBinaryAllowed(
      { build: { security: opts.security } },
      "build.diagrams.gov_xml.binary",
      govConfig.binary,
      ["sorane-xml", "sorane-gov-xml"],
    );
  }
  const binary = resolveGovXmlBinary(govConfig.binary);
  const compiled = new Map<string, string>();
  const workDir = mkdtempSync(join(tmpdir(), "sorane-gov-xml-"));
  try {
    for (const [index, fence] of fences.entries()) {
      const info = fence.meta ? `${fence.lang} ${fence.meta}` : (fence.lang ?? "");
      const requestedLayout = (parseGovXmlFenceAttr(info, "layout") ?? "table").toLowerCase();
      const includeSource = parseGovXmlFenceAttr(info, "source")?.toLowerCase() === "full";

      let effectiveLayout = requestedLayout;
      if (effectiveLayout === "form" && opts.allowFormIframe !== true) {
        opts.warn?.(
          "gov-xml: layout=form requires build.security.strict_html: false and allow_embeds: true; falling back to layout=table",
        );
        effectiveLayout = "table";
      }

      if (!["table", "svg", "markdown", "form", "source"].includes(effectiveLayout)) {
        opts.warn?.(
          `gov-xml: unsupported layout '${effectiveLayout}' (expected table, svg, markdown, form, or source)`,
        );
        continue;
      }

      let html: string;
      if (effectiveLayout === "source") {
        html = `<pre class="sorane-gov-source"><code class="language-xml">${escapeHtml(fence.value)}</code></pre>`;
      } else {
        const xmlFile = join(workDir, `fence-${index}.xml`);
        writeFileSync(xmlFile, fence.value, "utf8");
        try {
          if (effectiveLayout === "table") {
            const out = await runGovXmlExec(binary, [
              "inspect",
              xmlFile,
              "--html",
              ...resolvedViews.cliArgs,
            ]);
            html = out.trim();
          } else if (effectiveLayout === "svg") {
            const out = await runGovXmlExec(binary, [
              "inspect",
              xmlFile,
              "--svg",
              ...resolvedViews.cliArgs,
            ]);
            html = `<figure class="sorane-gov-svg">${out.trim()}</figure>`;
          } else if (effectiveLayout === "markdown") {
            const md = await runGovXmlExec(binary, [
              "inspect",
              xmlFile,
              "--markdown",
              ...resolvedViews.cliArgs,
            ]);
            html = renderMarkdownDocument(md, { sanitize: { strictHtml: true } }).html.trim();
          } else {
            // layout === "form" (only reachable when allowFormIframe === true)
            const xslRel =
              parseGovXmlFenceAttr(info, "xsl") ?? extractXmlStylesheetHref(fence.value);
            if (!xslRel) {
              const out = await runGovXmlExec(binary, [
                "inspect",
                xmlFile,
                "--html",
                ...resolvedViews.cliArgs,
              ]);
              html = out.trim();
            } else {
              if (!opts.cwd) {
                throw new Error("gov-xml layout=form with xsl requires cwd");
              }
              const xslAbs = resolveConfinedProjectFile(opts.cwd, xslRel, "gov-xml xsl");
              const formHtml = await runGovXmlExec(binary, [
                "render",
                xmlFile,
                "--xsl",
                xslAbs,
                ...resolvedViews.cliArgs,
              ]);
              let title = "公文書フォーム";
              try {
                const inspected = JSON.parse(
                  await runGovXmlExec(binary, [
                    "inspect",
                    xmlFile,
                    "--json",
                    ...resolvedViews.cliArgs,
                  ]),
                ) as { title?: unknown };
                if (typeof inspected.title === "string" && inspected.title.trim()) {
                  title = inspected.title.trim();
                }
              } catch {
                // Keep default title when metadata lookup fails.
              }
              html = buildGovXmlFormIframe(formHtml.trim(), title);
            }
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          opts.warn?.(`gov-xml: ${message}`);
          continue;
        }
      }

      if (includeSource && effectiveLayout !== "source") {
        html += `<details class="sorane-gov-source-disclosure"><summary>Source (XML)</summary><pre><code class="language-xml">${escapeHtml(fence.value)}</code></pre></details>`;
      }

      const marker = `sorane-gov-xml-fence-${randomUUID()}`;
      fence.value = marker;
      fence.lang = "sorane-native";
      compiled.set(marker, html);
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  return compiled;
}

/** Validate configured `sorane-xml` `xml_view` JSON definitions via `validate-view`. */
export function validateGovXmlViews(opts: {
  readonly cwd: string;
  readonly diagrams?: DiagramsConfig;
  readonly security?: SecurityConfig;
}): readonly ValidateFinding[] {
  const govConfig = resolveGovXmlConfig(opts.diagrams);
  if (!govConfig.enabled) return [];

  try {
    assertBinaryAllowed(
      { build: { security: opts.security } },
      "build.diagrams.gov_xml.binary",
      govConfig.binary,
      ["sorane-xml", "sorane-gov-xml"],
    );
  } catch (err) {
    return [
      {
        severity: "error",
        category: "gov_xml",
        message: err instanceof Error ? err.message : String(err),
      },
    ];
  }

  let resolvedViews: ResolvedGovXmlViews;
  try {
    resolvedViews = resolveGovXmlViews(govConfig, opts.cwd);
  } catch (err) {
    return [
      {
        severity: "error",
        category: "gov_xml",
        message: err instanceof Error ? err.message : String(err),
      },
    ];
  }

  if (resolvedViews.validatePaths.length === 0) return [];

  const binary = resolveGovXmlBinary(govConfig.binary);
  const proc = spawnSync(binary, ["validate-view", ...resolvedViews.validatePaths], {
    encoding: "utf8",
    timeout: 15_000,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
  });

  if (proc.error) {
    return [
      {
        severity: "error",
        category: "gov_xml",
        message: `sorane-xml validate-view failed: ${proc.error.message}`,
      },
    ];
  }

  if (proc.status !== 0) {
    const detail = (proc.stderr ?? "").trim() || (proc.stdout ?? "").trim();
    return [
      {
        severity: "error",
        category: "gov_xml",
        message: detail
          ? `[sorane-xml/validate-view] ${detail}`
          : `[sorane-xml/validate-view] exited with status ${proc.status ?? "unknown"}`,
      },
    ];
  }

  return [];
}
