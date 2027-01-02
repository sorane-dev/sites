import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseYaml, resolveDigitalSourceType } from "@sorane/okf";
import { resolveSafeUnderDir } from "../security/safe-path.ts";

export interface AssetAiSystemEntry {
  readonly name: string;
  readonly version?: string;
  readonly provider?: string;
}

export type AssetIngredientRelationship = "parentOf" | "componentOf" | "inputTo";

export interface AssetIngredientEntry {
  readonly path?: string;
  readonly url?: string;
  readonly title?: string;
  readonly sha384?: string;
  readonly relationship?: AssetIngredientRelationship;
}

export interface AssetProvenanceEntry {
  readonly title?: string;
  readonly author?: string;
  readonly sourceUrl?: string;
  readonly sourceTitle?: string;
  readonly license?: string;
  readonly digitalSourceType?: string;
  readonly aiDisclosureNote?: string;
  readonly createIntent?: string;
  readonly aiSystems?: readonly AssetAiSystemEntry[];
  readonly ingredients?: readonly AssetIngredientEntry[];
}

export type AssetProvenanceMap = Readonly<Record<string, AssetProvenanceEntry>>;

const DEFAULT_MANIFEST_REL = "asset-provenance.yaml";
const ALLOWED_INGREDIENT_RELS = new Set<AssetIngredientRelationship>([
  "parentOf",
  "componentOf",
  "inputTo",
]);

function parseOptionalString(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseOptionalHttpUrl(raw: unknown): string | undefined {
  const s = parseOptionalString(raw);
  if (!s) return undefined;
  return /^https?:\/\//i.test(s) ? s : undefined;
}

function parseAssetAiSystems(raw: unknown): readonly AssetAiSystemEntry[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: AssetAiSystemEntry[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    if (name.length === 0) continue;
    out.push({
      name,
      version: typeof row.version === "string" ? row.version : undefined,
      provider: typeof row.provider === "string" ? row.provider : undefined,
    });
  }
  return out.length > 0 ? out : undefined;
}

function parseAssetIngredients(raw: unknown): readonly AssetIngredientEntry[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: AssetIngredientEntry[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const path = parseOptionalString(row.path);
    const url = parseOptionalHttpUrl(row.url);
    const title = parseOptionalString(row.title);
    const sha384 = parseOptionalString(row.sha384);
    const rawRel = parseOptionalString(row.relationship) as AssetIngredientRelationship | undefined;
    const relationship = rawRel && ALLOWED_INGREDIENT_RELS.has(rawRel) ? rawRel : undefined;
    if (!path && !url && !title) continue;
    out.push({
      ...(path ? { path } : {}),
      ...(url ? { url } : {}),
      ...(title ? { title } : {}),
      ...(sha384 ? { sha384 } : {}),
      ...(relationship ? { relationship } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

function normalizeAssetKey(key: string): string {
  return key.replace(/\\/g, "/").replace(/^\.\//, "");
}

/** `content/asset-provenance.yaml` を読み込む（無ければ空）。 */
export function loadAssetProvenance(
  contentDir: string,
  manifestRel = DEFAULT_MANIFEST_REL,
): AssetProvenanceMap {
  const path = resolveSafeUnderDir(contentDir, manifestRel, "image_metadata.manifest");
  if (!existsSync(path)) return {};
  const raw = parseYaml(readFileSync(path, "utf8"));
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
  const assets = (raw as Record<string, unknown>).assets;
  if (assets === null || typeof assets !== "object" || Array.isArray(assets)) return {};

  const out: Record<string, AssetProvenanceEntry> = Object.create(null);
  for (const [key, value] of Object.entries(assets as Record<string, unknown>)) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) continue;
    const entry = value as Record<string, unknown>;
    const title = parseOptionalString(entry.title);
    const author = parseOptionalString(entry.author);
    const sourceUrl = parseOptionalHttpUrl(entry.sourceUrl ?? entry.source_url);
    const sourceTitle = parseOptionalString(entry.sourceTitle ?? entry.source_title);
    const license = parseOptionalString(entry.license);
    const dst = typeof entry.digitalSourceType === "string" ? entry.digitalSourceType : undefined;
    const note = typeof entry.aiDisclosureNote === "string" ? entry.aiDisclosureNote : undefined;
    const createIntent = typeof entry.createIntent === "string" ? entry.createIntent : undefined;
    const aiSystems = parseAssetAiSystems(entry.aiSystems);
    const ingredients = parseAssetIngredients(entry.ingredients);
    out[normalizeAssetKey(key)] = {
      ...(title ? { title } : {}),
      ...(author ? { author } : {}),
      ...(sourceUrl ? { sourceUrl } : {}),
      ...(sourceTitle ? { sourceTitle } : {}),
      ...(license ? { license } : {}),
      digitalSourceType: dst,
      aiDisclosureNote: note,
      createIntent,
      aiSystems,
      ...(ingredients ? { ingredients } : {}),
    };
  }
  return out;
}

export interface ProvenanceLookupHints {
  readonly staticRel?: string;
  readonly markdownPath?: string;
  readonly publicPath?: string;
  readonly contentRel?: string;
  readonly sourceMdRel?: string;
}

function provenanceCandidates(hints: ProvenanceLookupHints): string[] {
  const out: string[] = [];
  const push = (value: string | undefined) => {
    if (!value) return;
    const key = normalizeAssetKey(value);
    if (key.length > 0 && !out.includes(key)) out.push(key);
  };

  push(hints.staticRel);
  push(hints.markdownPath);
  push(hints.publicPath);
  push(hints.contentRel);
  // External hotlink keys may be stored with or without trailing slash / http vs https
  if (hints.markdownPath?.startsWith("http")) {
    push(hints.markdownPath.replace(/\/$/, ""));
    if (hints.markdownPath.startsWith("https://")) {
      push(`http://${hints.markdownPath.slice("https://".length)}`);
    } else if (hints.markdownPath.startsWith("http://")) {
      push(`https://${hints.markdownPath.slice("http://".length)}`);
    }
  }
  if (hints.staticRel) push(join("static", hints.staticRel).replace(/\\/g, "/"));
  if (hints.publicPath?.startsWith("static/")) {
    push(hints.publicPath.slice("static/".length));
  }
  if (hints.sourceMdRel && hints.markdownPath && !hints.markdownPath.startsWith("http")) {
    const sourceDir = hints.sourceMdRel.includes("/")
      ? hints.sourceMdRel.replace(/\/[^/]+$/, "")
      : "";
    push(sourceDir.length > 0 ? `${sourceDir}/${hints.markdownPath}` : hints.markdownPath);
  }
  return out;
}

export function lookupAssetProvenance(
  map: AssetProvenanceMap,
  hints: string | ProvenanceLookupHints,
): AssetProvenanceEntry | undefined {
  const keys =
    typeof hints === "string"
      ? provenanceCandidates({ staticRel: hints })
      : provenanceCandidates(hints);
  for (const key of keys) {
    if (!Object.hasOwn(map, key)) continue;
    const entry = map[key];
    if (entry) return entry;
  }
  return undefined;
}

const ALLOWED_CREATE_INTENTS = new Set([
  "digitalCapture",
  "trainedAlgorithmicMedia",
  "compositeWithTrainedAlgorithmicMedia",
]);

/** C2PA `--create` に渡す IPTC 短コードを解決する。 */
export function resolveC2paCreateIntent(
  entry: AssetProvenanceEntry | undefined,
  fallback = "digitalCapture",
): string {
  if (entry?.createIntent) {
    if (
      !ALLOWED_CREATE_INTENTS.has(entry.createIntent) &&
      !/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/.test(entry.createIntent)
    ) {
      throw new Error(`unsafe C2PA createIntent: ${entry.createIntent}`);
    }
    return entry.createIntent;
  }
  const dst = entry?.digitalSourceType;
  if (!dst) return fallback;
  const resolved = resolveDigitalSourceType(dst);
  if (!resolved) return fallback;
  const code = resolved.code;
  if (code === "trainedAlgorithmicMedia" || code === "compositeWithTrainedAlgorithmicMedia") {
    return code;
  }
  if (code === "digitalCreation" || code === "humanEdits") return "digitalCapture";
  return fallback;
}
