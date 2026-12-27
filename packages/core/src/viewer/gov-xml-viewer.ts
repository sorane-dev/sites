import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { GovXmlViewerConfig, SoraneConfig, ViewerConfig } from "../config.ts";
import {
  resolveConfinedProjectDir,
  resolveGovXmlConfig,
} from "../diagrams/compile-gov-xml.ts";
import { resolveConfinedProjectFile } from "../diagrams/compile-native-fences.ts";
import { escapeHtml } from "../render.ts";
import { assertFileConfined } from "../safe-path.ts";
import type { ValidateFinding } from "../validate-site.ts";
import { sanitizeEmbedOrigin, sanitizeMountSubdir, sanitizeSameOriginEndpoint } from "./strict-viewer.ts";

export const DEFAULT_VIEWER_DOCS_URL = "https://docs.sorane.dev/";
export const GOV_XML_VIEWER_ASSETS_SUBDIR = "assets/gov-xml-viewer";

function bundledAssetsDir(): string {
  return fileURLToPath(
    new URL("../../assets/gov-xml-viewer", import.meta.url).href,
  );
}

const MAX_VIEW_JSON_BYTES = 2 * 1024 * 1024;

export interface ResolvedGovXmlViewerConfig {
  readonly enabled: boolean;
  readonly views_dir?: string;
  readonly views: readonly string[];
  readonly wasm_dir?: string;
  readonly docs_url: string | false;
}

/** Return true when a page's frontmatter selects the built-in official XML / ZIP viewer view. */
export function isGovXmlViewerView(frontmatter: Record<string, unknown>): boolean {
  return frontmatter.view === "gov-xml-viewer";
}

/** Return true when a `gov-xml-viewer` page opts into embedding the Strict-CSP split viewer bundle. */
export function isStrictEmbedViewerMode(frontmatter: Record<string, unknown>): boolean {
  return frontmatter.embed_mode === "strict-embed";
}

function normalizeDocsUrl(raw: unknown): string | false {
  if (raw === false) return false;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    return trimmed;
  }
  return DEFAULT_VIEWER_DOCS_URL;
}

export function isValidViewerDocsUrl(raw: string): boolean {
  if (/[\r\n\x00-\x1f\x7f]/.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function resolveGovXmlViewerConfig(
  build: Pick<SoraneConfig["build"], "viewer" | "diagrams"> | undefined,
): ResolvedGovXmlViewerConfig {
  const rawViewer: ViewerConfig | undefined = build?.viewer;
  const raw = rawViewer?.gov_xml;
  const fallbackDiagrams = resolveGovXmlConfig(build?.diagrams);

  if (raw === false) {
    return { enabled: false, views: [], docs_url: DEFAULT_VIEWER_DOCS_URL };
  }
  if (raw === true) {
    return {
      enabled: true,
      ...(fallbackDiagrams.views_dir ? { views_dir: fallbackDiagrams.views_dir } : {}),
      views: fallbackDiagrams.views,
      docs_url: DEFAULT_VIEWER_DOCS_URL,
    };
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const cfg = raw as GovXmlViewerConfig;
    const views = Array.isArray(cfg.views)
      ? cfg.views.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      : fallbackDiagrams.views;
    return {
      enabled: cfg.enabled !== false,
      ...(cfg.views_dir !== undefined
        ? { views_dir: cfg.views_dir }
        : fallbackDiagrams.views_dir
          ? { views_dir: fallbackDiagrams.views_dir }
          : {}),
      views,
      ...(cfg.wasm_dir !== undefined ? { wasm_dir: cfg.wasm_dir } : {}),
      docs_url: normalizeDocsUrl(cfg.docs_url),
    };
  }
  return {
    enabled: false,
    ...(fallbackDiagrams.views_dir ? { views_dir: fallbackDiagrams.views_dir } : {}),
    views: fallbackDiagrams.views,
    docs_url: DEFAULT_VIEWER_DOCS_URL,
  };
}

export interface BuildGovXmlViewerMountOptions {
  readonly lang?: string;
  readonly hasBundledViews?: boolean;
  readonly docsUrl?: string | false;
  readonly standaloneViewerUrl?: string;
}

/** Build the semantic, CSP-safe mount container for the client-side `@sorane/xml` Wasm viewer. */
export function buildGovXmlViewerMount(
  rootPrefix: string,
  opts: BuildGovXmlViewerMountOptions = {},
): string {
  const lang = opts.lang ?? "ja";
  const ja = !lang.toLowerCase().startsWith("en");
  const baseAssetUrl = `${rootPrefix}${GOV_XML_VIEWER_ASSETS_SUBDIR}`;
  const loaderUrl = `${baseAssetUrl}/wasm/loader.mjs`;
  const viewsUrl = opts.hasBundledViews ? `${baseAssetUrl}/views.json` : "";
  const docsUrl =
    typeof opts.docsUrl === "string" && isValidViewerDocsUrl(opts.docsUrl)
      ? opts.docsUrl
      : "";
  const standaloneViewerUrl =
    typeof opts.standaloneViewerUrl === "string" &&
    opts.standaloneViewerUrl.trim().length > 0 &&
    !/[\r\n\x00-\x1f\x7f]/.test(opts.standaloneViewerUrl) &&
    !/^[a-z][a-z0-9+.-]*:/i.test(opts.standaloneViewerUrl.trim()) &&
    !opts.standaloneViewerUrl.trim().startsWith("//")
      ? opts.standaloneViewerUrl.trim()
      : "";

  const privacyBadge = ja ? "完全ローカル処理（サーバー送信なし）" : "100% local in-browser processing";
  const privacyNote = ja
    ? "読み込んだ公文書 XML / SVG / ZIP はブラウザ内の WebAssembly（@sorane/xml）だけで解析・静的監査・無害化（CDR）され、外部サーバーへ送信されません。"
    : "Files are parsed, audited, and disarmed (CDR) strictly inside your browser using @sorane/xml WebAssembly and are never uploaded to any server.";
  const dropHeading = ja
    ? "XML / SVG / ZIP / XSL ファイルをここにドロップ、または選択"
    : "Drop XML, SVG, ZIP, or XSL files here, or choose files";
  const dropHint = ja
    ? "対応例: e-Gov 公文書 ZIP/XML、e-Tax (.xtx)・控除証明書、登記・法務局地図 XML、マイナポータル CDA、PMDA 添付文書、JP PINT/UBL、EDINET XBRL/iXBRL、法令・気象庁 XML、PLATEAU/基盤地図 GML・LandXML・KML/GPX・ボーリング、CycloneDX/SPDX/JVN/SCAP・JATS/EPUB/TEI・IFCXML・DCAT・SAML/XACML・RSS/Atom・SVG、カスタム xml_view JSON"
    : "Supports e-Gov ZIP/XML, e-Tax (.xtx), tax deduction certs, MOJ registration & cadastral map XML, MynaPortal CDA, PMDA XML, JP PINT/UBL, EDINET XBRL/iXBRL, Law/JMA XML, PLATEAU/GSI GML, LandXML, KML/GPX, boring logs, CycloneDX/SPDX/JVN/SCAP, JATS/EPUB/TEI, IFCXML, DCAT, SAML/XACML, RSS/Atom, SVG, and custom xml_view JSON";
  const pickBtn = ja ? "ファイルを選択" : "Choose files";
  const noscriptMsg = ja
    ? "このビューアはブラウザ内の WebAssembly を使用するため JavaScript を有効にしてください。"
    : "Enable JavaScript to run the in-browser WebAssembly XML viewer.";

  const attrs = [
    `data-sorane-gov-xml-viewer="true"`,
    `data-lang="${ja ? "ja" : "en"}"`,
    `data-loader-url="${escapeHtml(loaderUrl)}"`,
    ...(viewsUrl ? [`data-views-url="${escapeHtml(viewsUrl)}"`] : []),
    ...(docsUrl ? [`data-docs-url="${escapeHtml(docsUrl)}"`] : []),
    ...(standaloneViewerUrl
      ? [`data-standalone-viewer-url="${escapeHtml(standaloneViewerUrl)}"`]
      : []),
  ].join(" ");

  return (
    `<section class="gxv-root" ${attrs} aria-label="${ja ? "公文書 XML / ZIP ビューア" : "Official XML / ZIP Viewer"}">` +
    `<div class="gxv-privacy" role="note">` +
    `<span class="gxv-privacy-badge">${escapeHtml(privacyBadge)}</span>` +
    `<p class="gxv-privacy-text">${escapeHtml(privacyNote)}</p>` +
    `</div>` +
    `<div class="gxv-dropzone" data-gxv-dropzone tabindex="0" role="region" aria-label="${escapeHtml(dropHeading)}">` +
    `<p class="gxv-drop-title">${escapeHtml(dropHeading)}</p>` +
    `<p class="gxv-drop-hint">${escapeHtml(dropHint)}</p>` +
    `<div class="gxv-drop-actions">` +
    `<label class="gxv-btn gxv-btn-primary">` +
    `<span>${escapeHtml(pickBtn)}</span>` +
    `<input type="file" data-gxv-file-input multiple accept=".xml,.xtx,.xbrl,.gml,.landxml,.kml,.gpx,.rdf,.opf,.ifcxml,.rss,.atom,.svg,.htm,.html,.zip,.xsl,.xslt,.json,application/xml,text/xml,image/svg+xml,application/zip,application/json" hidden>` +
    `</label>` +
    `</div>` +
    `</div>` +
    `<div class="gxv-samples" data-gxv-samples></div>` +
    `<div class="gxv-drawers" data-gxv-drawers></div>` +
    `<div class="gxv-status" data-gxv-status role="status" aria-live="polite"></div>` +
    `<div class="gxv-notice" data-gxv-notice hidden></div>` +
    `<div class="gxv-workspace" data-gxv-workspace hidden></div>` +
    `<noscript><p class="gxv-noscript">${escapeHtml(noscriptMsg)}</p></noscript>` +
    `</section>`
  );
}

export interface BuildStrictEmbedViewerMountOptions {
  /** Site-relative mount subdirectory for the Strict-CSP viewer (e.g. `"viewer-strict"`). */
  readonly strictViewerMountPath: string;
  readonly lang?: string;
}

/**
 * Build a zero-`unsafe-inline`, Strict-CSP-compatible same-origin `<iframe>` mount that embeds
 * a deployed `@sorane/xml` `viewer-strict` bundle inside a `view: gov-xml-viewer` page
 * (`embed_mode: strict-embed`).
 */
export function buildStrictEmbedViewerMount(
  rootPrefix: string,
  opts: BuildStrictEmbedViewerMountOptions,
): string {
  const lang = opts.lang ?? "ja";
  const ja = !lang.toLowerCase().startsWith("en");
  const mountPath = sanitizeMountSubdir(opts.strictViewerMountPath, "viewer-strict");
  const iframeSrc = `${rootPrefix}${mountPath}/index.html`;
  const heading = ja ? "Strict-CSP 公文書ビューア（完全ローカル処理）" : "Strict-CSP Official Document Viewer (100% local)";
  const openTabLabel = ja ? "ビューアを単独タブで開く" : "Open viewer in standalone tab";
  const frameTitle = ja ? "公文書 XML / ZIP / PDF ビューア (Strict-CSP)" : "Official XML / ZIP / PDF Viewer (Strict-CSP)";

  return (
    `<section class="gxv-strict-embed" data-sorane-strict-embed="true" data-strict-viewer-src="${escapeHtml(iframeSrc)}" aria-label="${escapeHtml(heading)}">` +
    `<div class="gxv-strict-embed-bar">` +
    `<span class="gxv-privacy-badge">${escapeHtml(heading)}</span>` +
    `<a class="gxv-btn" href="${escapeHtml(iframeSrc)}" target="_blank" rel="noopener noreferrer">${escapeHtml(openTabLabel)}</a>` +
    `</div>` +
    `<iframe class="gxv-strict-embed-frame" src="${escapeHtml(iframeSrc)}" title="${escapeHtml(frameTitle)}" loading="eager"></iframe>` +
    `</section>`
  );
}

/** Build `<head>` tags for the client-side `@sorane/xml` viewer page. */
export function buildGovXmlViewerHead(rootPrefix: string): readonly string[] {
  const base = `${rootPrefix}${GOV_XML_VIEWER_ASSETS_SUBDIR}`;
  return [
    `<link rel="stylesheet" href="${escapeHtml(base)}/gov-xml-viewer.css">`,
    `<script type="module" src="${escapeHtml(base)}/gov-xml-viewer.mjs"></script>`,
  ];
}

function collectBundledViewObjects(
  cwd: string,
  config: ResolvedGovXmlViewerConfig,
): unknown[] {
  const filePaths: string[] = [];
  if (config.views_dir?.trim()) {
    const dirAbs = resolveConfinedProjectDir(
      cwd,
      config.views_dir,
      "build.viewer.gov_xml.views_dir",
    );
    const rootReal = realpathSync(resolve(cwd));
    for (const entry of readdirSync(dirAbs).sort()) {
      if (!entry.toLowerCase().endsWith(".json")) continue;
      const full = join(dirAbs, entry);
      if (statSync(full, { throwIfNoEntry: false })?.isFile()) {
        filePaths.push(assertFileConfined(rootReal, full, "build.viewer.gov_xml.views_dir"));
      }
    }
  }
  for (const viewPath of config.views) {
    filePaths.push(
      resolveConfinedProjectFile(cwd, viewPath, "build.viewer.gov_xml.views"),
    );
  }

  const out: unknown[] = [];
  for (const file of filePaths) {
    const st = statSync(file);
    if (st.size > MAX_VIEW_JSON_BYTES) {
      throw new Error(`gov-xml viewer view file exceeds 2 MiB limit: ${file}`);
    }
    const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
    if (Array.isArray(parsed)) {
      out.push(...parsed);
    } else if (parsed && typeof parsed === "object") {
      out.push(parsed);
    } else {
      throw new Error(`gov-xml viewer view file must be a JSON object or array: ${file}`);
    }
  }
  return out;
}

export interface EmitGovXmlViewerAssetsOptions {
  readonly cwd: string;
  readonly outDir: string;
  readonly config: ResolvedGovXmlViewerConfig;
}

export interface EmitGovXmlViewerAssetsResult {
  readonly assetDir: string;
  readonly hasBundledViews: boolean;
  readonly bundledViewCount: number;
}

/** Copy viewer UI scripts, CSS, `@sorane/xml` Wasm runtime, and optional bundled views into `dist/`. */
export function emitGovXmlViewerAssets(
  opts: EmitGovXmlViewerAssetsOptions,
): EmitGovXmlViewerAssetsResult {
  const destRoot = join(opts.outDir, GOV_XML_VIEWER_ASSETS_SUBDIR);
  const destWasm = join(destRoot, "wasm");
  const destWasmFull = join(destWasm, "full");
  mkdirSync(destWasmFull, { recursive: true });

  const bundledDir = bundledAssetsDir();

  // Copy UI assets from bundled package directory.
  for (const file of ["gov-xml-viewer.mjs", "gov-xml-viewer.css"]) {
    copyFileSync(join(bundledDir, file), join(destRoot, file));
  }

  // Copy Wasm runtime (bundled by default, or from project-confined `wasm_dir`).
  const wasmSrcRoot = opts.config.wasm_dir?.trim()
    ? resolveConfinedProjectDir(
        opts.cwd,
        opts.config.wasm_dir,
        "build.viewer.gov_xml.wasm_dir",
      )
    : join(bundledDir, "wasm");

  const resolveWasmRuntimeFiles = (wasmDir: string): readonly [string, string][] | null => {
    const candidates: readonly (readonly [string, string])[] = [
      ["full/sorane_xml.js", "full/sorane_xml_bg.wasm"],
      ["full/sorane_gov_xml.js", "full/sorane_gov_xml_bg.wasm"],
    ];
    for (const [jsRel, wasmRel] of candidates) {
      if (existsSync(join(wasmDir, jsRel)) && existsSync(join(wasmDir, wasmRel))) {
        return [
          ["loader.mjs", join(destWasm, "loader.mjs")],
          [jsRel, join(destWasm, jsRel)],
          [wasmRel, join(destWasm, wasmRel)],
        ];
      }
    }
    return null;
  };

  const requiredWasmFiles = resolveWasmRuntimeFiles(wasmSrcRoot);
  if (!requiredWasmFiles || !existsSync(join(wasmSrcRoot, "loader.mjs"))) {
    throw new Error(
      `gov-xml viewer Wasm assets not found (expected loader.mjs and full/sorane_xml.{js,_bg.wasm} in ${wasmSrcRoot})`,
    );
  }
  const wasmConfineRoot = realpathSync(wasmSrcRoot);
  for (const [rel, dest] of requiredWasmFiles) {
    const src = assertFileConfined(wasmConfineRoot, join(wasmSrcRoot, rel), "build.viewer.gov_xml.wasm_dir");
    copyFileSync(src, dest);
  }
  for (const licenseFile of ["LICENSE-MIT", "LICENSE-APACHE"]) {
    const candidate = join(wasmSrcRoot, licenseFile);
    if (existsSync(candidate)) {
      const src = assertFileConfined(wasmConfineRoot, candidate, "build.viewer.gov_xml.wasm_dir");
      copyFileSync(src, join(destWasm, licenseFile));
    }
  }

  const views = collectBundledViewObjects(opts.cwd, opts.config);
  const hasBundledViews = views.length > 0;
  if (hasBundledViews) {
    writeFileSync(
      join(destRoot, "views.json"),
      `${JSON.stringify(views, null, 2)}\n`,
      "utf8",
    );
  }

  return {
    assetDir: destRoot,
    hasBundledViews,
    bundledViewCount: views.length,
  };
}

/** Validate `build.viewer.gov_xml` configuration (path confinement, JSON syntax, docs_url). */
export function validateGovXmlViewerConfig(opts: {
  readonly cwd: string;
  readonly config: SoraneConfig;
}): readonly ValidateFinding[] {
  const raw = opts.config.build.viewer?.gov_xml;
  if (raw === undefined || raw === false) return [];

  const findings: ValidateFinding[] = [];
  const resolved = resolveGovXmlViewerConfig(opts.config.build);

  if (typeof resolved.docs_url === "string" && !isValidViewerDocsUrl(resolved.docs_url)) {
    findings.push({
      severity: "error",
      category: "gov_xml",
      message: "build.viewer.gov_xml.docs_url must be a valid https:// URL",
    });
  }

  if (resolved.wasm_dir?.trim()) {
    try {
      const wasmDir = resolveConfinedProjectDir(
        opts.cwd,
        resolved.wasm_dir,
        "build.viewer.gov_xml.wasm_dir",
      );
      if (!existsSync(join(wasmDir, "loader.mjs"))) {
        findings.push({
          severity: "error",
          category: "gov_xml",
          message: "build.viewer.gov_xml.wasm_dir is missing required asset: loader.mjs",
        });
      }
      const hasNew =
        existsSync(join(wasmDir, "full/sorane_xml.js")) &&
        existsSync(join(wasmDir, "full/sorane_xml_bg.wasm"));
      const hasLegacy =
        existsSync(join(wasmDir, "full/sorane_gov_xml.js")) &&
        existsSync(join(wasmDir, "full/sorane_gov_xml_bg.wasm"));
      if (!hasNew && !hasLegacy) {
        for (const rel of ["full/sorane_xml.js", "full/sorane_xml_bg.wasm"]) {
          if (!existsSync(join(wasmDir, rel))) {
            findings.push({
              severity: "error",
              category: "gov_xml",
              message: `build.viewer.gov_xml.wasm_dir is missing required asset: ${rel}`,
            });
          }
        }
      }
    } catch (err) {
      findings.push({
        severity: "error",
        category: "gov_xml",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (resolved.views_dir?.trim() || resolved.views.length > 0) {
    try {
      collectBundledViewObjects(opts.cwd, resolved);
    } catch (err) {
      findings.push({
        severity: "error",
        category: "gov_xml",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    const cfg = raw as GovXmlViewerConfig;
    if (cfg.xsl_catalog) {
      try {
        resolveConfinedProjectDir(opts.cwd, cfg.xsl_catalog.source_dir, "build.viewer.gov_xml.xsl_catalog.source_dir");
        sanitizeMountSubdir(cfg.xsl_catalog.out_dir, "api/xsl-catalog");
      } catch (err) {
        findings.push({
          severity: "error",
          category: "gov_xml",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
    if (cfg.font_bundle) {
      try {
        const fontDir = resolveConfinedProjectDir(opts.cwd, cfg.font_bundle.source_dir, "build.viewer.gov_xml.font_bundle.source_dir");
        sanitizeMountSubdir(cfg.font_bundle.out_dir, "fonts/bunsen");
        if (!existsSync(join(fontDir, "bunsen-manifest.json")) && !existsSync(join(fontDir, "manifest.json"))) {
          findings.push({
            severity: "error",
            category: "gov_xml",
            message: "build.viewer.gov_xml.font_bundle.source_dir must contain bunsen-manifest.json or manifest.json",
          });
        }
      } catch (err) {
        findings.push({
          severity: "error",
          category: "gov_xml",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
    if (typeof cfg.strict_viewer === "object" && cfg.strict_viewer !== null && cfg.strict_viewer.enabled !== false) {
      const sv = cfg.strict_viewer;
      try {
        if (!sv.source_dir) {
          throw new Error("build.viewer.gov_xml.strict_viewer.source_dir is required");
        }
        const svDir = resolveConfinedProjectDir(opts.cwd, sv.source_dir, "build.viewer.gov_xml.strict_viewer.source_dir");
        if (!existsSync(join(svDir, "index.html"))) {
          throw new Error("build.viewer.gov_xml.strict_viewer.source_dir is missing index.html");
        }
        sanitizeMountSubdir(sv.mount_path, "viewer-strict");
        sanitizeSameOriginEndpoint(sv.revocation_proxy, "build.viewer.gov_xml.strict_viewer.revocation_proxy");
        sanitizeSameOriginEndpoint(sv.tsa_proxy, "build.viewer.gov_xml.strict_viewer.tsa_proxy");
        sanitizeSameOriginEndpoint(sv.font_bundle, "build.viewer.gov_xml.strict_viewer.font_bundle");
        sanitizeSameOriginEndpoint(sv.font_proxy, "build.viewer.gov_xml.strict_viewer.font_proxy");
        sanitizeSameOriginEndpoint(sv.xsl_catalog, "build.viewer.gov_xml.strict_viewer.xsl_catalog");
        sanitizeSameOriginEndpoint(sv.audit_telemetry, "build.viewer.gov_xml.strict_viewer.audit_telemetry");
        sanitizeEmbedOrigin(sv.embed_parent_origin);
      } catch (err) {
        findings.push({
          severity: "error",
          category: "gov_xml",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return findings;
}
