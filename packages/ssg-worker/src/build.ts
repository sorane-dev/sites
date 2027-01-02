import {
  mkdirSync,
  writeFileSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  existsSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  mergeConfig,
  normalizeOkfConfig,
  ODRL_POLICY_FILENAME,
  formatContentSignal,
  resolveContact,
  resolveExplicitPolicyUrl,
  resolveSiteUsagePolicy,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
  runBuild,
  validateSiteContent,
  type MergeConfigInput,
} from "@sorane/core/ssg-runtime";
import { validHttpsLinkUrl } from "@sorane/core/workers";
import { extract, parseYaml } from "@sorane/okf";
import { safePath, sha256, type Source } from "./artifacts.ts";
import { isolated } from "./safe-fs.ts";
import {
  POLICY,
  type Manifest,
  type ManifestPathPolicy,
  type ManifestUsagePolicy,
} from "./manifest.ts";
import { contentType } from "./content-type.ts";
export { contentType } from "./content-type.ts";
import { applyDraft } from "./draft.ts";
import {
  assertSafeOfficeArchive,
  decodeOfficeBase64,
  draftDigest,
  OFFICE_EXT,
  type ContentDraft,
} from "./draft-input.ts";

declare const SORANE_ENGINE_ID: string;
export const ENGINE_ID = SORANE_ENGINE_ID;
const MAX_OUTPUT_BYTES = 8388608,
  MAX_OUTPUT_FILE = 1048576,
  MAX_OUTPUT_FILES = 256,
  MAX_MANIFEST_BYTES = 262144;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const UNSAFE_HDR = /[\r\n\x00-\x1f\x7f]/;
const RESERVED_STATIC_DIRS = new Set(["dist", "assets", "okf", "data", "archive", "tag", "page"]);
const ACTIVE_STATIC_EXT = /\.(?:html?|xhtml|m?js|cjs|svgz?|xml|xslt?|swf)$/i;
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
const UTF8_ENCODER = new TextEncoder();

function boundedHeader(v: string | undefined): string | undefined {
  if (!v || v.length > 512 || UNSAFE_HDR.test(v)) return undefined;
  return v;
}

function parseBaseConfiguration(source: Source, baseUrl: string) {
  const file = source.files.find((f) => f.path === "sorane.yaml");
  let raw: unknown;
  try {
    raw = file ? parseYaml(UTF8_DECODER.decode(file.bytes)) : {};
  } catch {
    throw new Error("invalid_sorane_configuration");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("invalid_sorane_configuration");
  let config: ReturnType<typeof mergeConfig>;
  try {
    const rawConfig = raw as MergeConfigInput;
    const okf = normalizeOkfConfig(rawConfig.okf);
    config = mergeConfig({ ...rawConfig, ...(okf !== undefined ? { okf } : {}) });
  } catch {
    throw new Error("invalid_sorane_configuration");
  }
  if (
    config.fonts.enabled ||
    config.build.c2pa?.enabled ||
    config.build.image_metadata?.enabled ||
    config.build.diagrams?.enabled ||
    config.build.outputs?.okfc ||
    config.build.pwa ||
    config.search.webmcp ||
    config.build.redirects?.length ||
    config.build.viewer?.gov_xml ||
    config.site.google_analytics_id
  )
    throw new Error("feature_requires_linux_build_profile");
  for (const path of [config.build.content_dir, config.build.static_dir ?? "static"]) {
    if (!safePath(path) || path === "dist" || path.startsWith("dist/"))
      throw new Error("invalid_build_directory");
  }
  const contentDir = config.build.content_dir;
  const staticDir = config.build.static_dir ?? "static";
  const staticTop = staticDir.split("/")[0]!;
  if (
    RESERVED_STATIC_DIRS.has(staticDir) ||
    RESERVED_STATIC_DIRS.has(staticTop) ||
    staticDir === contentDir ||
    staticDir.startsWith(`${contentDir}/`) ||
    contentDir.startsWith(`${staticDir}/`)
  ) {
    throw new Error("invalid_build_directory");
  }
  if (config.build.out_dir !== "dist" || config.build.permalink !== "{{slug}}.html")
    throw new Error("unsupported_output_layout");
  return {
    ...config,
    site: { ...config.site, base_url: baseUrl },
    build: {
      ...config.build,
      security: {
        ...config.build.security,
        strict_html: true,
        allow_embeds: false,
        allow_custom_binaries: false,
        csp_profile: "strict" as const,
        link_scheme_check: "error" as const,
      },
    },
  };
}

function validateSourceFiles(source: Source, config: ReturnType<typeof parseBaseConfiguration>) {
  if (
    source.files.some(
      (f) =>
        f.path.endsWith(".okfc") ||
        f.path === config.search.index ||
        f.path === "templates" ||
        f.path.startsWith("templates/"),
    )
  ) {
    throw new Error("feature_requires_linux_build_profile");
  }
  const staticPrefix = `${config.build.static_dir ?? "static"}/`;
  if (source.files.some((f) => f.path.startsWith(staticPrefix) && ACTIVE_STATIC_EXT.test(f.path))) {
    throw new Error("active_static_asset_disallowed");
  }
  for (const file of source.files) {
    if (!file.path.endsWith(".md")) continue;
    let metadata: unknown;
    try {
      const { frontmatter } = extract(UTF8_DECODER.decode(file.bytes));
      metadata = frontmatter ? parseYaml(frontmatter) : null;
    } catch {
      throw new Error("invalid_source_content");
    }
    if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
      const fm = metadata as Record<string, unknown>;
      if (fm.slug !== undefined && (typeof fm.slug !== "string" || !safePath(fm.slug)))
        throw new Error("invalid_content_slug");
      if (fm.redirect !== undefined) throw new Error("redirect_requires_static_assets_profile");
    }
  }
}

export function configuration(source: Source, baseUrl: string) {
  const config = parseBaseConfiguration(source, baseUrl);
  validateSourceFiles(source, config);
  return config;
}

/** Run the trusted engine on data only, in a request-scoped, confined VFS. */
export async function buildSource(
  source: Source,
  commit: string,
  proposalId: string,
  baseUrl: string,
  bucket: R2Bucket,
  draft?: ContentDraft,
) {
  if (!UUID.test(proposalId)) throw new Error("invalid_source_content");
  const config = parseBaseConfiguration(source, baseUrl);
  if (draft) {
    for (const change of draft.changes) {
      if (change.base64 !== undefined) {
        await assertSafeOfficeArchive(decodeOfficeBase64(change.base64));
      }
    }
    source = applyDraft(
      source,
      draft,
      config.build.content_dir,
      config.build.static_dir ?? "static",
    );
  }
  validateSourceFiles(source, config);
  for (const file of source.files) {
    if (OFFICE_EXT.test(file.path)) {
      await assertSafeOfficeArchive(file.bytes);
    }
  }
  const cwd = `/tmp/sorane-${proposalId}-${crypto.randomUUID()}`;
  return isolated(cwd, async () => {
    try {
      mkdirSync(cwd, { recursive: true });
      for (const file of source.files) {
        const path = join(cwd, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.bytes);
      }
      if (!existsSync(join(cwd, config.build.content_dir)))
        throw new Error("missing_content_directory");
      let report: ReturnType<typeof validateSiteContent>;
      try {
        report = validateSiteContent(cwd, config);
      } catch {
        throw new Error("invalid_source_content");
      }
      if (!report.ok) return { ok: false as const, error: "validation_failed", report };
      const buildResult = await runBuild({
        cwd,
        config,
        clean: true,
        skipC2pa: true,
        offlineSearch: false,
      });
      const outputs: { path: string; data: Uint8Array }[] = [];
      let total = 0;
      function visit(path: string, prefix = "") {
        for (const name of readdirSync(path).sort()) {
          const rel = prefix + name,
            absolute = join(path, name),
            info = statSync(absolute);
          if (!safePath(rel)) throw new Error("invalid_output_path");
          if (info.isDirectory()) visit(absolute, rel + "/");
          else {
            if (
              !info.isFile() ||
              outputs.length >= MAX_OUTPUT_FILES ||
              info.size > MAX_OUTPUT_FILE ||
              total + info.size > MAX_OUTPUT_BYTES
            )
              throw new Error("output_size_limit");
            total += info.size;
            outputs.push({ path: rel, data: new Uint8Array(readFileSync(absolute)) });
          }
        }
      }
      visit(join(cwd, "dist"));
      if (!outputs.some((f) => f.path === "index.html")) throw new Error("missing_site_index");
      const contact =
        config.site.contact?.form?.enabled === true &&
        (config.site.contact.form.transport ?? "native") === "native"
          ? resolveContact(config)
          : undefined;
      const siteUsagePolicy = resolveSiteUsagePolicy(config.site);
      let usagePolicy: ManifestUsagePolicy | undefined;
      if (siteUsagePolicy.enabled) {
        const normalizedBase = baseUrl.replace(/\/$/, "");
        const tdmReservation = siteUsagePolicy.emitTdmrep
          ? resolveTdmReservation(siteUsagePolicy.site)
          : undefined;
        const tdmPolicy = boundedHeader(
          siteUsagePolicy.emitTdmrep
            ? resolveTdmPolicyUrl(normalizedBase, siteUsagePolicy, {
                directives: siteUsagePolicy.site,
                overridden: false,
                warnings: [],
              })
            : undefined,
        );
        const contentSignal = boundedHeader(
          siteUsagePolicy.emitContentSignal ? formatContentSignal(siteUsagePolicy.site) : undefined,
        );
        const odrlPath =
          siteUsagePolicy.emitOdrl && outputs.some((f) => f.path === ODRL_POLICY_FILENAME)
            ? ODRL_POLICY_FILENAME
            : undefined;
        const explicitPolicy = !odrlPath
          ? resolveExplicitPolicyUrl(normalizedBase, siteUsagePolicy.policyUrl)
          : undefined;
        const pathPolicies: ManifestPathPolicy[] = (buildResult.pathPolicies ?? [])
          .filter(
            (p) =>
              p.location.startsWith("/") &&
              p.location.length <= 256 &&
              !p.location.includes("..") &&
              !UNSAFE_HDR.test(p.location),
          )
          .slice(0, 64)
          .map((p) => {
            const pPolicy = boundedHeader(p.tdmPolicy);
            const pSignal = boundedHeader(p.contentSignal);
            return {
              location: p.location,
              ...(p.tdmReservation !== undefined ? { tdmReservation: p.tdmReservation } : {}),
              ...(pPolicy ? { tdmPolicy: pPolicy } : {}),
              ...(pSignal ? { contentSignal: pSignal } : {}),
            };
          });
        if (
          tdmReservation !== undefined ||
          tdmPolicy !== undefined ||
          contentSignal !== undefined ||
          odrlPath !== undefined ||
          explicitPolicy !== undefined ||
          pathPolicies.length > 0
        ) {
          usagePolicy = {
            schema: 1 as const,
            ...(tdmReservation !== undefined ? { tdmReservation } : {}),
            ...(tdmPolicy ? { tdmPolicy } : {}),
            ...(contentSignal ? { contentSignal } : {}),
            ...(odrlPath ? { odrlPath } : {}),
            ...(pathPolicies.length > 0 ? { pathPolicies } : {}),
          };
        }
      }
      const mcp =
        config.site.mcp?.enabled === true
          ? { schema: 1 as const, enabled: true as const }
          : undefined;
      let websubHub: string | undefined;
      if (typeof config.site.websub_hub === "string" && !UNSAFE_HDR.test(config.site.websub_hub)) {
        const safeHub = validHttpsLinkUrl(config.site.websub_hub);
        if (safeHub && safeHub.length <= 512) {
          websubHub = safeHub;
        }
      }
      const hashedOutputs = outputs.map((f) => ({
        path: f.path,
        data: f.data,
        digest: sha256(f.data),
      }));
      const manifest: Manifest = {
        schema: 1,
        policy: POLICY,
        engine: ENGINE_ID,
        repository: source.repositoryId,
        commit,
        tree: source.treeHash,
        baseUrl,
        ...(draft ? { draft: { schema: 1 as const, digest: await draftDigest(draft) } } : {}),
        ...(contact ? { contact: { schema: 1 as const, page: contact.page } } : {}),
        ...(usagePolicy ? { usagePolicy } : {}),
        ...(mcp ? { mcp } : {}),
        ...(websubHub ? { websubHub } : {}),
        files: hashedOutputs.map((f) => ({
          path: f.path,
          digest: f.digest,
          bytes: f.data.length,
          type: contentType(f.path),
        })),
      };
      const manifestBytes = JSON.stringify(manifest),
        digest = sha256(manifestBytes);
      if (UTF8_ENCODER.encode(manifestBytes).byteLength > MAX_MANIFEST_BYTES) {
        throw new Error("output_size_limit");
      }
      // Content-addressed objects and the final manifest are immutable app writes.
      // A partial upload never gets a ready D1 receipt or public pointer.
      for (const file of hashedOutputs) await bucket.put(`blobs/${file.digest}`, file.data);
      await bucket.put(`manifests/${digest}`, manifestBytes, {
        httpMetadata: { contentType: "application/json" },
      });
      return { ok: true as const, digest, manifest, report, totalBytes: total };
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
}
