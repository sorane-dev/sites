import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, posix, resolve } from "node:path";
import type { OkfConcept } from "@sorane/okf";
import type { SlideDeckConfig, SlidesViewerConfig, SoraneConfig } from "../config/config.ts";
import { resolveConfinedProjectFile } from "../diagrams/compile-native-fences.ts";
import { resolveSafeUnderDir } from "../security/safe-path.ts";
import type { ValidateFinding } from "../validate/validate-site.ts";

export const SLIDES_VIEWER_ASSETS_SUBDIR = "assets/slides-viewer";

export interface ResolvedSlidesViewerConfig {
  readonly enabled: boolean;
  readonly theme?: string;
  readonly extra_stylesheets: readonly string[];
  readonly decks: readonly SlideDeckConfig[];
}

export interface RenderedSlideDeckBundle {
  readonly title: string;
  readonly lang: string;
  readonly slide_count: number;
  readonly html: string;
  readonly css: string;
  readonly js: string;
}

export interface EmittedSlideDeckInfo {
  readonly outRel: string;
  readonly title: string;
  readonly slideCount: number;
}

/** Return true when a page's frontmatter selects the built-in Strict-CSP 16:9 slide viewer. */
export function isSlideViewerView(frontmatter: Record<string, unknown>): boolean {
  return frontmatter.view === "slides";
}

/** Validate a toolbar or stylesheet URL used inside a Strict-CSP slide deck. */
export function isValidSlideLinkUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n\x00-\x1f\x7f"'<>\\]/.test(trimmed)) return false;
  if (trimmed.startsWith("//")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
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
  return true;
}

export function isValidSlideOutPath(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n\x00-\x1f\x7f\\]/.test(trimmed)) return false;
  if (isAbsolute(trimmed) || trimmed.startsWith("/")) return false;
  const normalized = posix.normalize(trimmed);
  if (normalized === "." || normalized === ".." || normalized.startsWith("../")) {
    return false;
  }
  return normalized.toLowerCase().endsWith(".html");
}

function normalizeExtraStylesheets(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is string => typeof entry === "string")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function resolveSlidesViewerConfig(
  build: Pick<SoraneConfig["build"], "viewer"> | undefined,
): ResolvedSlidesViewerConfig {
  const raw = build?.viewer?.slides;
  if (!raw) {
    return { enabled: false, extra_stylesheets: [], decks: [] };
  }
  if (raw === true) {
    return { enabled: true, extra_stylesheets: [], decks: [] };
  }
  const cfg = raw as SlidesViewerConfig;
  return {
    enabled: cfg.enabled !== false,
    ...(typeof cfg.theme === "string" && cfg.theme.trim().length > 0
      ? { theme: cfg.theme.trim() }
      : {}),
    extra_stylesheets: normalizeExtraStylesheets(cfg.extra_stylesheets),
    decks: Array.isArray(cfg.decks) ? cfg.decks : [],
  };
}

function rootPrefixForOutRel(outRel: string): string {
  const depth = outRel.replace(/\\/g, "/").split("/").length - 1;
  return depth > 0 ? "../".repeat(depth) : "./";
}

function resolveStylesheetHref(rootPrefix: string, raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    return trimmed;
  }
  return `${rootPrefix}${trimmed.replace(/^\.\//, "")}`;
}

function stringOption(args: string[], flag: string, value: string | undefined): void {
  if (typeof value === "string" && value.trim().length > 0) {
    args.push(flag, value.trim());
  }
}

export interface CompileSlideDeckOptions {
  readonly cwd: string;
  readonly source: string;
  readonly outRel: string;
  readonly theme?: string;
  readonly extraStylesheets?: readonly string[];
  readonly brand?: string;
  readonly docId?: string;
  readonly classification?: string;
  readonly status?: string;
  readonly draft?: boolean;
  readonly homeHref?: string;
  readonly homeLabel?: string;
  readonly docHref?: string;
  readonly docLabel?: string;
  readonly editHref?: string;
  readonly editLabel?: string;
  readonly pdfHref?: string;
  readonly pdfLabel?: string;
}

/** Compile a Marp-compatible Markdown deck via `sorane-render --slides-json -`. */
export async function compileSlideDeckWithMark(
  opts: CompileSlideDeckOptions,
): Promise<RenderedSlideDeckBundle> {
  const rootPrefix = rootPrefixForOutRel(opts.outRel);
  const args: string[] = [
    "--no-config",
    "--slides-json",
    "--slides-css-href",
    `${rootPrefix}${SLIDES_VIEWER_ASSETS_SUBDIR}/slides.css`,
    "--slides-js-href",
    `${rootPrefix}${SLIDES_VIEWER_ASSETS_SUBDIR}/slides.js`,
  ];

  for (const href of opts.extraStylesheets ?? []) {
    if (!isValidSlideLinkUrl(href)) {
      throw new Error(`unsafe slide stylesheet URL: ${href}`);
    }
    args.push("--slides-extra-css", resolveStylesheetHref(rootPrefix, href));
  }

  const rawTheme = opts.theme?.trim() ?? "";
  if (rawTheme && rawTheme.toLowerCase() !== "dads") {
    const lower = rawTheme.toLowerCase();
    if (lower === "light" || lower === "dark") {
      args.push("--theme", lower);
    } else {
      args.push(
        "--theme",
        resolveConfinedProjectFile(opts.cwd, rawTheme, "build.viewer.slides.theme"),
      );
    }
  }

  stringOption(args, "--slides-brand", opts.brand);
  stringOption(args, "--slides-doc-id", opts.docId);
  stringOption(args, "--slides-classification", opts.classification);
  stringOption(args, "--slides-status", opts.status);
  if (opts.draft === true) args.push("--slides-draft");

  for (const [hrefFlag, labelFlag, href, label] of [
    ["--slides-home-href", "--slides-home-label", opts.homeHref, opts.homeLabel],
    ["--slides-doc-href", "--slides-doc-label", opts.docHref, opts.docLabel],
    ["--slides-edit-href", "--slides-edit-label", opts.editHref, opts.editLabel],
    ["--slides-pdf-href", "--slides-pdf-label", opts.pdfHref, opts.pdfLabel],
  ] as const) {
    if (typeof href === "string" && href.trim().length > 0) {
      if (!isValidSlideLinkUrl(href)) {
        throw new Error(`unsafe slide link URL for ${hrefFlag}: ${href}`);
      }
      args.push(hrefFlag, href.trim());
      stringOption(args, labelFlag, label);
    }
  }

  args.push("-");

  const binary = process.env.SORANE_MARKUP_BIN || "sorane-render";
  const output = await new Promise<string>((resolvePromise, reject) => {
    const child = execFile(
      binary,
      args,
      {
        encoding: "utf8",
        timeout: 15_000,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = stderr?.trim() ? `: ${stderr.trim()}` : "";
          reject(
            new Error(`sorane-render --slides-json failed: ${error.message}${detail}`, {
              cause: error,
            }),
          );
        } else {
          resolvePromise(stdout);
        }
      },
    );
    child.stdin?.on("error", reject);
    child.stdin?.end(opts.source);
  });

  const parsed = JSON.parse(output) as Partial<RenderedSlideDeckBundle>;
  if (
    typeof parsed.html !== "string" ||
    typeof parsed.css !== "string" ||
    typeof parsed.js !== "string" ||
    typeof parsed.slide_count !== "number"
  ) {
    throw new Error("sorane-render --slides-json returned an unexpected payload");
  }
  return {
    title: typeof parsed.title === "string" ? parsed.title : "",
    lang: typeof parsed.lang === "string" ? parsed.lang : "ja",
    slide_count: parsed.slide_count,
    html: parsed.html,
    css: parsed.css,
    js: parsed.js,
  };
}

let emittedSlidesAssetsDir: string | undefined;

export function emitSlidesViewerAssets(outDir: string, css: string, js: string): void {
  const targetDir = join(outDir, SLIDES_VIEWER_ASSETS_SUBDIR);
  mkdirSync(targetDir, { recursive: true });
  writeFileSync(join(targetDir, "slides.css"), css, "utf8");
  writeFileSync(join(targetDir, "slides.js"), js, "utf8");
  emittedSlidesAssetsDir = targetDir;
}

export function resetSlidesViewerEmitCache(): void {
  emittedSlidesAssetsDir = undefined;
}

function fmString(fm: Record<string, unknown>, key: string): string | undefined {
  const v = fm[key];
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;
}

function buildSourceWithFrontmatter(concept: OkfConcept, defaultTheme?: string): string {
  const fm = concept.frontmatter;
  const lines: string[] = ["---"];
  lines.push(`title: ${JSON.stringify(concept.title)}`);
  const lang = fmString(fm, "lang");
  if (lang) lines.push(`lang: ${JSON.stringify(lang)}`);
  const subtitle = fmString(fm, "subtitle");
  if (subtitle) lines.push(`subtitle: ${JSON.stringify(subtitle)}`);
  lines.push("marp: true");
  const theme = fmString(fm, "theme") ?? defaultTheme;
  if (theme) lines.push(`theme: ${JSON.stringify(theme)}`);
  if (typeof fm.paginate === "boolean") lines.push(`paginate: ${fm.paginate}`);
  const footer = fmString(fm, "footer");
  if (footer) lines.push(`footer: ${JSON.stringify(footer)}`);
  const header = fmString(fm, "header");
  if (header) lines.push(`header: ${JSON.stringify(header)}`);
  if (fm.draft === true) lines.push("draft: true");
  const classification = fmString(fm, "classification");
  if (classification) lines.push(`classification: ${JSON.stringify(classification)}`);
  lines.push("---", "");
  lines.push(concept.body);
  return lines.join("\n");
}

export async function renderSlideViewerPage(opts: {
  readonly cwd: string;
  readonly outDir: string;
  readonly outRel: string;
  readonly concept: OkfConcept;
  readonly config: SoraneConfig;
}): Promise<EmittedSlideDeckInfo> {
  const resolved = resolveSlidesViewerConfig(opts.config.build);
  const fm = opts.concept.frontmatter;
  const sourcePath = fmString(fm, "slides_source");
  const source = sourcePath
    ? readFileSync(
        resolveConfinedProjectFile(opts.cwd, sourcePath, "frontmatter.slides_source"),
        "utf8",
      )
    : buildSourceWithFrontmatter(opts.concept, resolved.theme);

  const pageExtraCss = Array.isArray(fm.extra_stylesheets)
    ? normalizeExtraStylesheets(fm.extra_stylesheets)
    : resolved.extra_stylesheets;

  const rendered = await compileSlideDeckWithMark({
    cwd: opts.cwd,
    source,
    outRel: opts.outRel,
    theme: fmString(fm, "slides_theme") ?? resolved.theme,
    extraStylesheets: pageExtraCss,
    brand: fmString(fm, "brand"),
    docId: fmString(fm, "doc_id"),
    classification: fmString(fm, "classification"),
    status: fmString(fm, "status"),
    draft: fm.draft === true,
    homeHref: fmString(fm, "home_href"),
    homeLabel: fmString(fm, "home_label"),
    docHref: fmString(fm, "doc_href") ?? fmString(fm, "document_href"),
    docLabel: fmString(fm, "doc_label") ?? fmString(fm, "document_label"),
    editHref: fmString(fm, "edit_href"),
    editLabel: fmString(fm, "edit_label"),
    pdfHref: fmString(fm, "pdf_href"),
    pdfLabel: fmString(fm, "pdf_label"),
  });

  if (emittedSlidesAssetsDir !== join(opts.outDir, SLIDES_VIEWER_ASSETS_SUBDIR)) {
    emitSlidesViewerAssets(opts.outDir, rendered.css, rendered.js);
  }
  const outAbs = resolveSafeUnderDir(opts.outDir, opts.outRel, "slide deck output");
  mkdirSync(dirname(outAbs), { recursive: true });
  writeFileSync(outAbs, rendered.html, "utf8");

  return {
    outRel: opts.outRel,
    title: rendered.title || opts.concept.title,
    slideCount: rendered.slide_count,
  };
}

export async function emitConfiguredSlideDecks(opts: {
  readonly cwd: string;
  readonly outDir: string;
  readonly config: SoraneConfig;
  readonly authoredOutRels: ReadonlySet<string>;
}): Promise<EmittedSlideDeckInfo[]> {
  const resolved = resolveSlidesViewerConfig(opts.config.build);
  if (!resolved.enabled || resolved.decks.length === 0) {
    return [];
  }

  const emitted: EmittedSlideDeckInfo[] = [];
  const seenOut = new Set<string>();
  let assetsWritten = false;

  for (const deck of resolved.decks) {
    if (!isValidSlideOutPath(deck.out_path)) {
      throw new Error(`invalid build.viewer.slides.decks out_path: ${deck.out_path}`);
    }
    const outRel = posix.normalize(deck.out_path.trim());
    if (seenOut.has(outRel)) {
      throw new Error(`duplicate build.viewer.slides.decks out_path: ${outRel}`);
    }
    if (opts.authoredOutRels.has(outRel)) {
      throw new Error(`slide deck out_path collides with authored page: ${outRel}`);
    }
    seenOut.add(outRel);

    const sourceAbs = resolveConfinedProjectFile(
      opts.cwd,
      deck.source,
      "build.viewer.slides.decks.source",
    );
    const source = readFileSync(sourceAbs, "utf8");
    const extraStylesheets = deck.extra_stylesheets
      ? normalizeExtraStylesheets(deck.extra_stylesheets)
      : resolved.extra_stylesheets;

    const rendered = await compileSlideDeckWithMark({
      cwd: opts.cwd,
      source,
      outRel,
      theme: deck.theme ?? resolved.theme,
      extraStylesheets,
      brand: deck.brand,
      docId: deck.doc_id,
      classification: deck.classification,
      status: deck.status,
      draft: deck.draft,
      homeHref: deck.home_href,
      homeLabel: deck.home_label,
      docHref: deck.doc_href,
      docLabel: deck.doc_label,
      editHref: deck.edit_href,
      editLabel: deck.edit_label,
      pdfHref: deck.pdf_href,
      pdfLabel: deck.pdf_label,
    });

    if (!assetsWritten) {
      emitSlidesViewerAssets(opts.outDir, rendered.css, rendered.js);
      assetsWritten = true;
    }

    const outAbs = resolveSafeUnderDir(opts.outDir, outRel, "slide deck output");
    mkdirSync(dirname(outAbs), { recursive: true });
    writeFileSync(outAbs, rendered.html, "utf8");
    emitted.push({
      outRel,
      title: deck.title ?? rendered.title,
      slideCount: rendered.slide_count,
    });
  }

  return emitted;
}

/** Validate `build.viewer.slides` configuration paths and URLs. */
export function validateSlidesViewerConfig(opts: {
  readonly cwd: string;
  readonly config: SoraneConfig;
}): ValidateFinding[] {
  const findings: ValidateFinding[] = [];
  const resolved = resolveSlidesViewerConfig(opts.config.build);
  if (!resolved.enabled) return findings;

  for (const href of resolved.extra_stylesheets) {
    if (!isValidSlideLinkUrl(href)) {
      findings.push({
        severity: "error",
        category: "config",
        message: `build.viewer.slides.extra_stylesheets contains unsafe URL: ${href}`,
      });
    }
  }

  const seenOut = new Set<string>();
  for (const [idx, deck] of resolved.decks.entries()) {
    const label = `build.viewer.slides.decks[${idx}]`;
    try {
      resolveConfinedProjectFile(opts.cwd, deck.source, `${label}.source`);
    } catch (error) {
      findings.push({
        severity: "error",
        category: "config",
        message: error instanceof Error ? error.message : String(error),
      });
    }

    if (!isValidSlideOutPath(deck.out_path)) {
      findings.push({
        severity: "error",
        category: "config",
        message: `${label}.out_path must be a relative .html path inside build.out_dir: ${deck.out_path}`,
      });
    } else {
      const normalized = posix.normalize(deck.out_path.trim());
      if (seenOut.has(normalized)) {
        findings.push({
          severity: "error",
          category: "config",
          message: `duplicate ${label}.out_path: ${normalized}`,
        });
      }
      seenOut.add(normalized);
    }

    for (const key of ["home_href", "doc_href", "edit_href", "pdf_href"] as const) {
      const val = deck[key];
      if (typeof val === "string" && val.trim().length > 0 && !isValidSlideLinkUrl(val)) {
        findings.push({
          severity: "error",
          category: "config",
          message: `${label}.${key} contains unsafe URL: ${val}`,
        });
      }
    }

    for (const href of normalizeExtraStylesheets(deck.extra_stylesheets)) {
      if (!isValidSlideLinkUrl(href)) {
        findings.push({
          severity: "error",
          category: "config",
          message: `${label}.extra_stylesheets contains unsafe URL: ${href}`,
        });
      }
    }
  }

  return findings;
}
