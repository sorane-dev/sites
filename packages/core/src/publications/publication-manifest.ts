import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { extract, parseYaml } from "@sorane/okf";
import type { SoraneConfig, WebPubPublicationConfig } from "../config/config.ts";
import { resolveSafeUnderDir } from "../security/safe-path.ts";
import { sanitizePublicationMountPath } from "./webpub-reader.ts";

export type CmsArtifactKind =
  "webpub" | "pdf" | "epub" | "slides_web" | "slides_pdf" | "spec_ir" | "sarif" | "c2pa";

export interface CmsPublicationManifestArtifact {
  readonly kind: CmsArtifactKind;
  readonly label: string;
  readonly href: string;
  readonly format?: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly verified?: boolean;
}

export interface CmsPublicationManifestEntry {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly version: string;
  readonly status: "draft" | "review" | "stable" | "living" | "deprecated";
  readonly tlp: "CLEAR" | "GREEN" | "AMBER" | "AMBER+STRICT" | "RED";
  readonly lang: string;
  readonly scope: string;
  readonly landing_path: string;
  readonly mount_path: string;
  readonly source_env: string;
  readonly source_subdir: string;
  readonly artifacts: readonly CmsPublicationManifestArtifact[];
  readonly bundle_digest: string;
}

export interface CmsPublicationReleaseManifest {
  readonly schema_version: 1;
  readonly generated_at: string;
  readonly site_base_url: string;
  readonly count: number;
  readonly publications: readonly CmsPublicationManifestEntry[];
}

const VALID_STATUSES = new Set(["draft", "review", "stable", "living", "deprecated"]);
const VALID_TLPS = new Set(["CLEAR", "GREEN", "AMBER", "AMBER+STRICT", "RED"]);

function sha256File(absPath: string): { sha256: string; bytes: number } {
  const buf = readFileSync(absPath);
  return {
    sha256: createHash("sha256").update(buf).digest("hex"),
    bytes: buf.byteLength,
  };
}

function readJsonObj(absPath: string): Record<string, unknown> | null {
  if (!existsSync(absPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(absPath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function readLandingPublicationFrontmatter(
  cwd: string,
  contentDir: string,
  landingHref?: string,
): { landingPath: string; fm: Record<string, unknown> | null } {
  if (!landingHref || !landingHref.startsWith("/")) {
    return { landingPath: "", fm: null };
  }
  const slug = landingHref.replace(/^\//, "").replace(/\.html$/, "");
  if (!slug || slug.includes("..") || slug.includes("\\")) {
    return { landingPath: "", fm: null };
  }
  let trimmedContentDir = contentDir;
  while (trimmedContentDir.endsWith("/")) {
    trimmedContentDir = trimmedContentDir.slice(0, -1);
  }
  const relPath = `${trimmedContentDir}/${slug}.md`;
  const absPath = resolve(cwd, relPath);
  if (!existsSync(absPath)) {
    return { landingPath: "", fm: null };
  }
  try {
    const raw = readFileSync(absPath, "utf8");
    const parts = extract(raw);
    if (!parts.frontmatter) return { landingPath: relPath, fm: null };
    const parsed = parseYaml(parts.frontmatter);
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      typeof (parsed as Record<string, unknown>).publication === "object" &&
      (parsed as Record<string, unknown>).publication !== null
    ) {
      return {
        landingPath: relPath,
        fm: (parsed as Record<string, unknown>).publication as Record<string, unknown>,
      };
    }
    return { landingPath: relPath, fm: null };
  } catch {
    return { landingPath: relPath, fm: null };
  }
}

function computeCanonicalBundleDigest(
  entry: Omit<CmsPublicationManifestEntry, "bundle_digest">,
): string {
  const canonicalArtifacts = [...entry.artifacts]
    .map((a) => ({
      kind: a.kind,
      label: a.label,
      href: a.href,
      format: a.format ?? "",
      group: "",
      description: "",
      badge: "",
      sha256: a.sha256,
      bytes: a.bytes,
      verified: a.verified ?? null,
    }))
    .sort((a, b) =>
      a.kind !== b.kind
        ? a.kind.localeCompare(b.kind)
        : a.href !== b.href
          ? a.href.localeCompare(b.href)
          : a.label.localeCompare(b.label),
    );
  const canonical = JSON.stringify({
    schema: 1,
    id: entry.id,
    code: entry.code,
    title: entry.title,
    version: entry.version,
    status: entry.status,
    tlp: entry.tlp,
    lang: entry.lang,
    scope: entry.scope,
    landing_path: entry.landing_path,
    mount_path: entry.mount_path,
    source_env: entry.source_env,
    source_subdir: entry.source_subdir,
    artifacts: canonicalArtifacts,
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function strOr(v: unknown, fallback = ""): string {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : fallback;
}

function discoverBundleArtifacts(
  mountDir: string,
  mountPath: string,
  lang: string,
): CmsPublicationManifestArtifact[] {
  const artifacts: CmsPublicationManifestArtifact[] = [];
  const entries = readdirSync(mountDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const isJa = lang.toLowerCase().startsWith("ja");

  const addFile = (
    kind: CmsArtifactKind,
    label: string,
    relHref: string,
    absPath: string,
    format: string,
    verified?: boolean,
  ) => {
    if (!existsSync(absPath) || !statSync(absPath).isFile()) return;
    const { sha256, bytes } = sha256File(absPath);
    artifacts.push({
      kind,
      label,
      href: `/${mountPath}/${relHref}`,
      format,
      sha256,
      bytes,
      ...(verified !== undefined ? { verified } : {}),
    });
  };

  addFile(
    "webpub",
    isJa ? "オンライン HTML 版・目次" : "Online HTML Edition & Table of Contents",
    "toc.html",
    join(mountDir, "toc.html"),
    isJa ? "WebPub · JA" : "WebPub · EN",
    true,
  );

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const name = entry.name;
    const abs = join(mountDir, name);
    if (name.endsWith(".pdf")) {
      addFile(
        "pdf",
        isJa ? "アーカイブ PDF 版" : "Tagged Archival PDF Edition",
        name,
        abs,
        "PDF/A-3b + UA-1",
      );
    } else if (name.endsWith(".epub")) {
      addFile(
        "epub",
        isJa ? "EPUB 3.3 電子書籍版" : "Deterministic Ebook Edition",
        name,
        abs,
        "EPUB 3.3",
      );
    } else if (name === "spec-ir.json") {
      addFile("spec_ir", "Specification IR (JSON)", name, abs, "JSON");
    } else if (name.endsWith(".sarif") || name.endsWith(".sarif.json")) {
      addFile("sarif", `SARIF Report (${name})`, name, abs, "SARIF 2.1.0");
    } else if (
      name.endsWith(".c2pa") ||
      name.endsWith(".c2pa.json") ||
      name === "c2pa-manifest.json"
    ) {
      addFile("c2pa", `C2PA Provenance (${name})`, name, abs, "C2PA");
    }
  }

  const slidesDir = join(mountDir, "slides");
  if (existsSync(slidesDir) && statSync(slidesDir).isDirectory()) {
    const slidesIndex = join(slidesDir, "index.html");
    if (existsSync(slidesIndex)) {
      addFile(
        "slides_web",
        isJa ? "インタラクティブ Web スライド" : "Interactive Web Slide Deck",
        "slides/",
        slidesIndex,
        "HTML Slides",
      );
    }
    for (const sEntry of readdirSync(slidesDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      if (sEntry.isFile() && sEntry.name.endsWith(".pdf")) {
        addFile(
          "slides_pdf",
          isJa ? "16:9 PDF スライド" : "Widescreen PDF Slide Deck",
          `slides/${sEntry.name}`,
          join(slidesDir, sEntry.name),
          "PDF/A-3b",
        );
      }
    }
  }

  return artifacts;
}

/**
 * Inspect a built `sorane-sites` output directory (`outDir`) against `config.build.publications`
 * and produce a verifiable SHA-256 release manifest compatible with `POST /api/sites/:id/cms/publications`.
 */
export function buildCmsPublicationManifest(opts: {
  readonly cwd: string;
  readonly outDir: string;
  readonly config: SoraneConfig;
  readonly generatedAt?: string;
}): CmsPublicationReleaseManifest {
  const pubs: readonly WebPubPublicationConfig[] = opts.config.build.publications ?? [];
  const entries: CmsPublicationManifestEntry[] = [];

  for (const pub of pubs) {
    const mountPath = sanitizePublicationMountPath(pub.mount_path ?? pub.id);
    const mountDir = resolveSafeUnderDir(opts.outDir, mountPath, "publication manifest mount");
    if (!existsSync(join(mountDir, "toc.html"))) continue;

    const webpubJson = readJsonObj(join(mountDir, "publication.json"));
    const specIr = readJsonObj(join(mountDir, "spec-ir.json"));
    const { landingPath, fm } = readLandingPublicationFrontmatter(
      opts.cwd,
      opts.config.build.content_dir,
      pub.landing_href,
    );

    const lang = strOr(
      webpubJson?.inLanguage,
      pub.source_subdir === "ja" ? "ja" : opts.config.site.lang,
    );
    const code = strOr(pub.code, strOr(specIr?.suite_id, strOr(fm?.code, "")));
    const title = strOr(pub.title, strOr(webpubJson?.name, strOr(specIr?.title, pub.id)));
    const version = strOr(pub.version, strOr(specIr?.version, strOr(fm?.version, "0.1.0")));
    const rawStatus = strOr(pub.status, strOr(fm?.status, "draft")).toLowerCase();
    const status = (
      VALID_STATUSES.has(rawStatus) ? rawStatus : "draft"
    ) as CmsPublicationManifestEntry["status"];
    const rawTlp = strOr(pub.tlp, strOr(fm?.tlp, "CLEAR")).toUpperCase().replace(/^TLP:/, "");
    const tlp = (VALID_TLPS.has(rawTlp) ? rawTlp : "CLEAR") as CmsPublicationManifestEntry["tlp"];
    const scope = strOr(fm?.scope, "");

    const artifacts = discoverBundleArtifacts(mountDir, mountPath, lang);
    if (artifacts.length === 0) continue;

    const baseEntry: Omit<CmsPublicationManifestEntry, "bundle_digest"> = {
      id: pub.id,
      code,
      title,
      version,
      status,
      tlp,
      lang,
      scope,
      landing_path: landingPath,
      mount_path: mountPath,
      source_env: pub.source_env ?? "",
      source_subdir: pub.source_subdir ?? "",
      artifacts,
    };
    entries.push({
      ...baseEntry,
      bundle_digest: computeCanonicalBundleDigest(baseEntry),
    });
  }

  return {
    schema_version: 1,
    generated_at: opts.generatedAt ?? new Date().toISOString(),
    site_base_url: opts.config.site.base_url,
    count: entries.length,
    publications: entries,
  };
}
