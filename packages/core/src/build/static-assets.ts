import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import {
  loadAssetProvenance,
  lookupAssetProvenance,
  resolveC2paCreateIntent,
} from "../opendata/asset-provenance.ts";
import {
  c2patoolAvailable,
  inspectC2paManifest,
  isC2paRasterPath,
  isC2paSupportedPath,
  resolveC2paCredentials,
  signRasterWithC2pa,
  validateC2paCredentialsNetwork,
  type C2paCredentials,
  type C2paSiteMetadata,
} from "../opendata/c2pa-pass.ts";
import {
  embedIptcXmp,
  exiftoolAvailable,
  hasImageMetadataFields,
  isImageMetadataPath,
} from "../opendata/iptc-xmp-pass.ts";
import type { MarkdownImageRef } from "../render/markdown-image-refs.ts";
import type { C2paConfig, ImageMetadataConfig, SecurityConfig } from "../config/config.ts";
import { resolveSecurityConfig } from "../config/config.ts";
import {
  buildSiteProvenanceManifest,
  type ProvenanceAssetRecord,
} from "../opendata/provenance-manifest.ts";
import { assertBinaryAllowed } from "../validate/validate-config-security.ts";
import { assertFileConfined, isPathInside, resolveSafeUnderDir } from "../security/safe-path.ts";
import type { UsagePolicyDirectives } from "../opendata/usage-policy.ts";
import { computeSha256Hex, computeSha384Sri } from "../viewer/viewer-integrity.ts";

export interface StaticAssetPassOptions {
  readonly cwd: string;
  readonly staticSrc: string;
  readonly outDir: string;
  readonly staticDirName: string;
  readonly contentDir: string;
  readonly c2pa?: C2paConfig;
  readonly imageMetadata?: ImageMetadataConfig;
  readonly security?: SecurityConfig;
  readonly siteMetadata?: C2paSiteMetadata;
  readonly skipC2pa?: boolean;
  readonly inlineImages?: readonly MarkdownImageRef[];
  readonly usagePolicy?: UsagePolicyDirectives;
  readonly usagePolicyBySource?: ReadonlyMap<string, UsagePolicyDirectives>;
  readonly onWarning?: (message: string) => void;
  readonly onProgress?: (message: string) => void;
}

export interface StaticAssetPassResult {
  readonly rasterSigned: number;
  readonly rasterCopied: number;
  readonly metadataEmbedded: number;
  readonly inlineImagesCopied: number;
  readonly provenanceManifestPath?: string;
  readonly provenanceManifestSha384?: string;
}

interface ConfinedStaticFile {
  readonly abs: string;
  readonly realSrc: string;
}

function collectConfinedStaticFiles(
  staticSrc: string,
  staticRootReal: string,
): ConfinedStaticFile[] {
  const out: ConfinedStaticFile[] = [];
  const visitedDirs = new Set<string>([staticRootReal]);

  function visit(dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      const lst = lstatSync(abs);
      if (lst.isSymbolicLink()) {
        if (
          !existsSync(abs) ||
          !isPathInside(staticRootReal, abs, { realpath: true, allowEqual: false })
        ) {
          throw new Error(`static asset symlink escapes static_dir: ${abs}`);
        }
        const targetReal = realpathSync(abs);
        const targetStat = statSync(targetReal);
        if (targetStat.isDirectory()) {
          if (visitedDirs.has(targetReal)) {
            throw new Error(`static asset symlink loop detected: ${abs}`);
          }
          visitedDirs.add(targetReal);
          visit(abs);
        } else if (targetStat.isFile()) {
          out.push({ abs, realSrc: targetReal });
        }
        continue;
      }
      if (lst.isDirectory()) {
        const dirReal = realpathSync(abs);
        if (!isPathInside(staticRootReal, dirReal, { allowEqual: false })) {
          throw new Error(`static asset directory escapes static_dir: ${abs}`);
        }
        if (visitedDirs.has(dirReal)) continue;
        visitedDirs.add(dirReal);
        visit(abs);
      } else if (lst.isFile()) {
        out.push({ abs, realSrc: realpathSync(abs) });
      }
    }
  }

  visit(staticSrc);
  return out;
}

export async function processStaticAssets(
  opts: StaticAssetPassOptions,
): Promise<StaticAssetPassResult> {
  const warn = opts.onWarning ?? (() => {});
  const log = opts.onProgress ?? (() => {});

  const outRoot = resolveSafeUnderDir(opts.outDir, opts.staticDirName, "build.static_dir");
  let staticFiles: ConfinedStaticFile[] = [];
  if (existsSync(opts.staticSrc)) {
    const staticRootReal = realpathSync(opts.staticSrc);
    staticFiles = collectConfinedStaticFiles(opts.staticSrc, staticRootReal);
    for (const entry of staticFiles) {
      const rel = relative(opts.staticSrc, entry.abs);
      const dest = resolveSafeUnderDir(outRoot, rel, "static asset output");
      const currentReal = assertFileConfined(staticRootReal, entry.abs, "static asset");
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(currentReal, dest);
    }
  }

  const provenance = loadAssetProvenance(opts.contentDir, opts.imageMetadata?.manifest);

  const imageMetadataConfig = opts.imageMetadata;
  const imageMetadataEnabled = imageMetadataConfig?.enabled === true;
  const exiftoolBinary = imageMetadataConfig?.exiftool ?? "exiftool";
  const configShim = {
    build: {
      security: resolveSecurityConfig({ build: { security: opts.security } } as Parameters<
        typeof resolveSecurityConfig
      >[0]),
    },
  };
  if (imageMetadataEnabled) {
    assertBinaryAllowed(configShim, "build.image_metadata.exiftool", exiftoolBinary, ["exiftool"]);
  }
  let exiftoolReady = false;
  if (imageMetadataEnabled) {
    if (exiftoolAvailable(exiftoolBinary)) {
      exiftoolReady = true;
    } else {
      warn(
        `image_metadata.enabled but ${exiftoolBinary} not found on PATH; static images copied without XMP`,
      );
    }
  }

  const c2paConfig = opts.c2pa;
  const skipC2pa = opts.skipC2pa === true;
  const failOnC2paError = c2paConfig?.fail_on_error === true;
  const emitProvenanceManifest = c2paConfig?.emit_manifest === true;
  let credentials: C2paCredentials | null = null;
  let c2paBinary = c2paConfig?.binary ?? "c2patool";

  if (c2paConfig?.enabled === true && !skipC2pa) {
    assertBinaryAllowed(configShim, "build.c2pa.binary", c2paBinary, ["c2patool"]);
    credentials = resolveC2paCredentials(c2paConfig, opts.cwd);
    if (!credentials) {
      const msg =
        "c2pa.enabled but signing credentials missing (set certificate_path/private_key_path or SORANE_C2PA_CERT/SORANE_C2PA_KEY); static images copied unsigned";
      if (failOnC2paError) throw new Error(msg);
      warn(msg);
    } else if (!c2patoolAvailable(c2paBinary)) {
      const msg = `c2pa.enabled but ${c2paBinary} not found on PATH; static images copied unsigned`;
      if (failOnC2paError) throw new Error(msg);
      warn(msg);
      credentials = null;
    } else {
      await validateC2paCredentialsNetwork(credentials);
    }
  }

  let rasterSigned = 0;
  let rasterCopied = 0;
  let metadataEmbedded = 0;
  let inlineImagesCopied = 0;
  const provenanceAssets: Record<string, ProvenanceAssetRecord> = {};

  async function tagRaster(outAbs: string, hints: Parameters<typeof lookupAssetProvenance>[1]) {
    const entry = lookupAssetProvenance(provenance, hints);
    const sourceMdKey =
      typeof hints === "object" && hints.sourceMdRel
        ? hints.sourceMdRel.replace(/\\/g, "/")
        : undefined;
    const effectiveUsagePolicy =
      (sourceMdKey ? opts.usagePolicyBySource?.get(sourceMdKey) : undefined) ?? opts.usagePolicy;
    const relForLog =
      typeof hints === "string"
        ? hints
        : (hints.publicPath ?? hints.staticRel ?? hints.markdownPath ?? "image");

    if (
      exiftoolReady &&
      isImageMetadataPath(outAbs) &&
      hasImageMetadataFields(entry, effectiveUsagePolicy)
    ) {
      const embedded = embedIptcXmp(outAbs, entry, {
        binary: exiftoolBinary,
        usagePolicy: effectiveUsagePolicy,
      });
      if (embedded.ok) {
        metadataEmbedded += 1;
        log(`iptc-xmp: embedded metadata in ${relForLog}`);
      } else {
        warn(`iptc-xmp: failed to embed ${relForLog}: ${embedded.message ?? "unknown error"}`);
      }
    }

    const relPath = typeof hints === "string" ? hints : hints.staticRel;
    const isC2paCandidate = Boolean(
      relPath &&
        (c2paConfig?.enabled === true
          ? isC2paSupportedPath(relPath, c2paConfig.formats)
          : isC2paRasterPath(relPath)),
    );
    let c2paRecord: ProvenanceAssetRecord["c2pa"];

    if (isC2paCandidate) {
      rasterCopied += 1;
      if (credentials) {
        const createIntent = resolveC2paCreateIntent(entry);
        const inputFile = existsSync(outAbs) ? outAbs : join(opts.staticSrc, relPath!);
        const preSignSha384 = existsSync(inputFile)
          ? computeSha384Sri(new Uint8Array(readFileSync(inputFile)))
          : undefined;
        const resolvedIngredients = entry?.ingredients
          ?.filter(
            (ing): ing is typeof ing & { readonly path: string } =>
              typeof ing.path === "string" && ing.path.length > 0,
          )
          .flatMap((ing) => {
            try {
              const absIng = resolveSafeUnderDir(opts.cwd, ing.path, "c2pa.ingredient");
              if (!existsSync(absIng)) return [];
              return [{ path: absIng, title: ing.title, relationship: ing.relationship }];
            } catch {
              return [];
            }
          });
        const signed = signRasterWithC2pa(inputFile, outAbs, {
          binary: c2paBinary,
          embed: c2paConfig?.embed !== false,
          createIntent,
          credentials,
          usagePolicy: effectiveUsagePolicy,
          manifestContext: {
            entry,
            site: opts.siteMetadata,
            assetPath: relForLog,
            assetSha384: preSignSha384,
            createIntent,
            claimGenerator: c2paConfig?.claim_generator,
            resolvedIngredients,
          },
        });
        if (signed.ok) {
          rasterSigned += 1;
          log(`c2pa: signed ${relForLog} (${createIntent})`);
          if (emitProvenanceManifest) {
            const inspected = inspectC2paManifest(outAbs, c2paBinary);
            c2paRecord = {
              signed: true,
              embedded: c2paConfig?.embed !== false,
              algorithm: inspected.algorithm ?? credentials.algorithm ?? "es256",
              create_intent: createIntent,
              ...(inspected.activeManifest ? { active_manifest: inspected.activeManifest } : {}),
              cnsa20_compliant: inspected.cnsa20Compliant,
              pqc_ready: inspected.pqcReady,
            };
          }
        } else {
          const msg = `c2pa: failed to sign ${relForLog}: ${signed.message ?? "unknown error"}`;
          if (failOnC2paError) throw new Error(msg);
          warn(msg);
        }
      }
    }

    if (emitProvenanceManifest && existsSync(outAbs) && (isC2paCandidate || entry !== undefined)) {
      const distRel = relative(opts.outDir, outAbs).replace(/\\/g, "/");
      const finalBytes = new Uint8Array(readFileSync(outAbs));
      provenanceAssets[distRel] = {
        bytes: finalBytes.byteLength,
        sha384: computeSha384Sri(finalBytes),
        sha256: computeSha256Hex(finalBytes),
        ...(entry?.title ? { title: entry.title } : {}),
        ...(entry?.author ? { author: entry.author } : {}),
        ...(entry?.sourceUrl ? { source_url: entry.sourceUrl } : {}),
        ...(entry?.sourceTitle ? { source_title: entry.sourceTitle } : {}),
        ...(entry?.license ? { license: entry.license } : {}),
        ...(entry?.digitalSourceType ? { digital_source_type: entry.digitalSourceType } : {}),
        ...(entry?.aiDisclosureNote ? { ai_disclosure_note: entry.aiDisclosureNote } : {}),
        ...(entry?.aiSystems ? { ai_systems: entry.aiSystems } : {}),
        ...(entry?.ingredients ? { ingredients: entry.ingredients } : {}),
        ...(effectiveUsagePolicy ? { usage_policy: effectiveUsagePolicy } : {}),
        ...(c2paRecord
          ? { c2pa: c2paRecord }
          : isC2paCandidate
            ? { c2pa: { signed: false, embedded: c2paConfig?.embed !== false } }
            : {}),
      };
    }
  }

  const contentRootReal = existsSync(opts.contentDir)
    ? realpathSync(opts.contentDir)
    : resolve(opts.contentDir);
  for (const ref of opts.inlineImages ?? []) {
    if (ref.kind !== "content") continue;
    const outAbs = resolveSafeUnderDir(opts.outDir, ref.outRel, "inline image output");
    const safeSrc = assertFileConfined(contentRootReal, ref.srcAbs, "inline image source");
    mkdirSync(dirname(outAbs), { recursive: true });
    copyFileSync(safeSrc, outAbs);
    inlineImagesCopied += 1;
    await tagRaster(outAbs, {
      staticRel: ref.outRel,
      markdownPath: ref.markdownPath,
      publicPath: ref.publicPath,
      contentRel: ref.publicPath,
      sourceMdRel: ref.sourceMdRel,
    });
  }

  if (existsSync(opts.staticSrc)) {
    const inlineHintsBySrc = new Map<string, MarkdownImageRef>();
    for (const ref of opts.inlineImages ?? []) {
      if (!inlineHintsBySrc.has(ref.srcAbs)) inlineHintsBySrc.set(ref.srcAbs, ref);
    }

    for (const entry of staticFiles) {
      const rel = relative(opts.staticSrc, entry.abs).replace(/\\/g, "/");
      const outPath = resolveSafeUnderDir(outRoot, rel, "static asset output");
      const inline = inlineHintsBySrc.get(entry.abs);
      await tagRaster(outPath, {
        staticRel: rel,
        publicPath: `${opts.staticDirName}/${rel}`,
        markdownPath: inline?.markdownPath,
        sourceMdRel: inline?.sourceMdRel,
        contentRel: inline?.publicPath,
      });
    }
  }

  let provenanceManifestPath: string | undefined;
  let provenanceManifestSha384: string | undefined;
  if (emitProvenanceManifest && Object.keys(provenanceAssets).length > 0) {
    const built = buildSiteProvenanceManifest({
      assets: provenanceAssets,
      site: opts.siteMetadata,
      generator: c2paConfig?.claim_generator,
    });
    const manifestOut = resolveSafeUnderDir(
      opts.outDir,
      "provenance-manifest.json",
      "provenance manifest output",
    );
    writeFileSync(manifestOut, built.json, "utf8");
    provenanceManifestPath = "provenance-manifest.json";
    provenanceManifestSha384 = built.sha384;
    log(
      `provenance: ${Object.keys(provenanceAssets).length} asset(s) → provenance-manifest.json (${built.sha384})`,
    );
  }

  if (metadataEmbedded > 0) {
    log(`iptc-xmp: ${metadataEmbedded} image(s) tagged`);
  }
  if (rasterSigned > 0) {
    log(`c2pa: ${rasterSigned} raster asset(s) signed`);
  }

  return {
    rasterSigned,
    rasterCopied,
    metadataEmbedded,
    inlineImagesCopied,
    ...(provenanceManifestPath ? { provenanceManifestPath } : {}),
    ...(provenanceManifestSha384 ? { provenanceManifestSha384 } : {}),
  };
}
