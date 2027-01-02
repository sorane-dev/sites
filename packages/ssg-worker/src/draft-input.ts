import { safePath } from "./source-limits.ts";
export type ContentChange = {
  path: string;
  before: string | null;
  text: string | null;
  base64?: string;
};
export type ContentDraft = { schema: 1; repository: string; changes: ContentChange[] };
export const MAX_DRAFT_REQUEST = 196608;
// Fits inside D1 proposal_draft.payload CHECK(length(payload) <= 196608).
export const MAX_OFFICE_FILE_BYTES = 131072;
export const MAX_OFFICE_DRAFT_REQUEST = 196608;
const MAX_ZIP_ENTRIES = 256;
const MAX_ZIP_UNCOMPRESSED_BYTES = 4 * 1024 * 1024;
const MAX_ZIP_RATIO = 50;
const MAX_RELS_BYTES = 262144;
const SHA256 = /^[0-9a-f]{64}$/;
export const OFFICE_EXT = /\.(docx|xlsx|pptx)$/i;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const bytes = (text: string) => new TextEncoder().encode(text);
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
function exact(value: Record<string, unknown>, keys: string[]) {
  if (
    Object.keys(value).length !== keys.length ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw new Error("invalid_content_draft");
}

interface ZipEntryMeta {
  readonly name: string;
  readonly method: number;
  readonly compressedSize: number;
  readonly uncompressedSize: number;
  readonly dataOffset: number;
}

function parseZipEntries(out: Uint8Array): ZipEntryMeta[] {
  if (out.length < 22 || out[0] !== 0x50 || out[1] !== 0x4b || out[2] !== 0x03 || out[3] !== 0x04) {
    throw new Error("invalid_content_draft");
  }
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const minEocd = Math.max(0, out.length - 65557);
  let eocdOffset = -1;
  for (let i = out.length - 22; i >= minEocd; i--) {
    if (
      view.getUint32(i, true) === 0x06054b50 &&
      view.getUint16(i + 20, true) === out.length - i - 22
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("invalid_content_draft");
  const disk = view.getUint16(eocdOffset + 4, true);
  const cdDisk = view.getUint16(eocdOffset + 6, true);
  const entriesOnDisk = view.getUint16(eocdOffset + 8, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (
    disk !== 0 ||
    cdDisk !== 0 ||
    entriesOnDisk !== totalEntries ||
    totalEntries === 0 ||
    totalEntries > MAX_ZIP_ENTRIES ||
    cdOffset + cdSize > eocdOffset
  ) {
    throw new Error("invalid_content_draft");
  }

  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  const entries: ZipEntryMeta[] = [];
  const seenNames = new Set<string>();
  let cursor = cdOffset;
  let totalUncompressed = 0;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > cdOffset + cdSize || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error("invalid_content_draft");
    }
    const versionMadeBy = view.getUint16(cursor + 4, true);
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const externalAttrs = view.getUint32(cursor + 38, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const nameStart = cursor + 46;
    const nextCursor = nameStart + nameLen + extraLen + commentLen;
    if (nextCursor > cdOffset + cdSize) throw new Error("invalid_content_draft");
    // Reject encrypted entries or unsupported compression methods (only stored=0 and deflate=8)
    if ((flags & 0x0001) !== 0 || (method !== 0 && method !== 8)) {
      throw new Error("invalid_content_draft");
    }
    // Reject Unix/macOS symlinks and special file types (FIFO, char/block devices, sockets)
    const hostOs = versionMadeBy >> 8;
    if (hostOs === 3 || hostOs === 19) {
      const unixFileType = (externalAttrs >>> 16) & 0o170000;
      if (
        unixFileType !== 0 &&
        unixFileType !== 0o100000 &&
        (unixFileType !== 0o040000 || uncompressedSize > 0)
      ) {
        throw new Error("invalid_content_draft");
      }
    }
    const nameBytes = out.subarray(nameStart, nameStart + nameLen);
    const name = decoder.decode(nameBytes);
    if (
      !name ||
      name.startsWith("/") ||
      name.includes("\\") ||
      name.includes("\0") ||
      name.includes(":") ||
      name.split("/").some((seg) => seg === "" || seg === "." || seg === "..")
    ) {
      throw new Error("invalid_content_draft");
    }
    const normalizedName = name.toLowerCase();
    if (seenNames.has(normalizedName)) {
      throw new Error("invalid_content_draft");
    }
    seenNames.add(normalizedName);
    if (
      /(?:^|\/)vbaProject\.bin$/i.test(name) ||
      /(?:^|\/)(?:xl\/macrosheets|xl\/dialogsheets|activeX|embeddings)\//i.test(name) ||
      /\.(?:bin|exe|dll|bat|cmd|vbs|vbe|js|jse|wsf|wsh|ps1|sh|scr|com|pif|docm|xlsm|pptm|dotm|xltm|potm)$/i.test(
        name,
      )
    ) {
      throw new Error("invalid_content_draft");
    }
    if (method === 0 && compressedSize !== uncompressedSize) {
      throw new Error("invalid_content_draft");
    }
    if (
      uncompressedSize > MAX_ZIP_UNCOMPRESSED_BYTES ||
      (uncompressedSize > 1024 &&
        (compressedSize === 0 || uncompressedSize / compressedSize > MAX_ZIP_RATIO))
    ) {
      throw new Error("invalid_content_draft");
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error("invalid_content_draft");
    }
    if (
      localHeaderOffset + 30 > cdOffset ||
      view.getUint32(localHeaderOffset, true) !== 0x04034b50
    ) {
      throw new Error("invalid_content_draft");
    }
    const localFlags = view.getUint16(localHeaderOffset + 6, true);
    const localMethod = view.getUint16(localHeaderOffset + 8, true);
    const localCompressedSize = view.getUint32(localHeaderOffset + 18, true);
    const localUncompressedSize = view.getUint32(localHeaderOffset + 22, true);
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    if (localFlags !== flags || localMethod !== method || localNameLen !== nameLen) {
      throw new Error("invalid_content_draft");
    }
    if (
      (flags & 0x0008) === 0 &&
      (localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize)
    ) {
      throw new Error("invalid_content_draft");
    }
    if ((flags & 0x0008) !== 0 && (localCompressedSize !== 0 || localUncompressedSize !== 0)) {
      throw new Error("invalid_content_draft");
    }
    const localNameStart = localHeaderOffset + 30;
    const dataOffset = localNameStart + localNameLen + localExtraLen;
    if (dataOffset + compressedSize > cdOffset) throw new Error("invalid_content_draft");
    for (let i = 0; i < nameLen; i++) {
      if (out[localNameStart + i] !== nameBytes[i]) {
        throw new Error("invalid_content_draft");
      }
    }
    entries.push({ name, method, compressedSize, uncompressedSize, dataOffset });
    cursor = nextCursor;
  }
  const ranges = entries
    .map((e) => ({ start: e.dataOffset, end: e.dataOffset + e.compressedSize }))
    .sort((a, b) => a.start - b.start);
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i]!.start < ranges[i - 1]!.end) {
      throw new Error("invalid_content_draft");
    }
  }
  if (!entries.some((e) => e.name === "[Content_Types].xml")) {
    throw new Error("invalid_content_draft");
  }
  return entries;
}

function decodeXmlEntities(raw: string): string {
  return raw.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|([a-zA-Z]+));/g, (match, hex, dec, named) => {
    if (hex) {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    }
    if (dec) {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    }
    switch (named) {
      case "amp":
        return "&";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "quot":
        return '"';
      case "apos":
        return "'";
      default:
        return match;
    }
  });
}

function hasUtf7XmlPrefix(rawBytes: Uint8Array): boolean {
  if (
    rawBytes.length >= 4 &&
    rawBytes[0] === 0x2b &&
    rawBytes[1] === 0x2f &&
    rawBytes[2] === 0x76
  ) {
    const b3 = rawBytes[3];
    if (b3 === 0x38 || b3 === 0x39 || b3 === 0x2b || b3 === 0x2f) {
      return true;
    }
  }
  let idx = 0;
  const maxScan = Math.min(rawBytes.length, 64);
  while (
    idx < maxScan &&
    (rawBytes[idx] === 0x20 ||
      rawBytes[idx] === 0x09 ||
      rawBytes[idx] === 0x0a ||
      rawBytes[idx] === 0x0d)
  ) {
    idx++;
  }
  if (
    idx + 4 <= rawBytes.length &&
    rawBytes[idx] === 0x2b &&
    rawBytes[idx + 1] === 0x41 &&
    rawBytes[idx + 2] === 0x44
  ) {
    const b3 = rawBytes[idx + 3];
    if (b3 === 0x77 || b3 === 0x78 || b3 === 0x79 || b3 === 0x7a) {
      return true;
    }
  }
  return false;
}

function isExternalOrTraversalUri(raw: string): boolean {
  const decoded = decodeXmlEntities(raw);
  const candidates = [decoded];
  if (decoded.includes("%")) {
    candidates.push(
      decoded.replace(/%([0-9a-fA-F]{2})/g, (m, hex) => {
        const v = Number.parseInt(hex, 16);
        return v <= 0x7f ? String.fromCharCode(v) : m;
      }),
    );
  }
  for (const candidate of candidates) {
    if (/[\x00-\x1f\x7f]/.test(candidate)) return true;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (
      trimmed.startsWith("//") ||
      trimmed.startsWith("/") ||
      trimmed.startsWith("\\") ||
      /^[a-zA-Z]:[\\/]/.test(trimmed) ||
      trimmed.split(/[\\/]/).some((seg) => seg === "..")
    ) {
      return true;
    }
    const compact = trimmed.replace(/[\s\x00-\x1f\x7f]+/g, "");
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(compact)) {
      return true;
    }
  }
  return false;
}

function decodeSafeXmlPart(rawBytes: Uint8Array): string {
  // Reject UTF-7 signatures, UTF-16/UTF-32 BOMs, and embedded NUL bytes (prevents encoding bypass of regex checks)
  if (
    hasUtf7XmlPrefix(rawBytes) ||
    (rawBytes.length >= 2 &&
      ((rawBytes[0] === 0xfe && rawBytes[1] === 0xff) ||
        (rawBytes[0] === 0xff && rawBytes[1] === 0xfe))) ||
    rawBytes.includes(0x00)
  ) {
    throw new Error("invalid_content_draft");
  }
  const xml = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(rawBytes);
  const encMatch = /<\?xml\b[^>]*\bencoding\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(xml.slice(0, 512));
  if (encMatch) {
    const enc = (encMatch[1] ?? encMatch[2] ?? "").trim().toLowerCase();
    if (enc !== "utf-8" && enc !== "utf8" && enc !== "us-ascii" && enc !== "ascii") {
      throw new Error("invalid_content_draft");
    }
  }
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new Error("invalid_content_draft");
  }
  // Reject XInclude namespaces/directives (2001 and legacy 2003) and <?xml-stylesheet?> PIs
  if (
    /http:\/\/www\.w3\.org\/200[13]\/XInclude/i.test(xml) ||
    /<xi:include\b/i.test(xml) ||
    /<\?xml-stylesheet\b/i.test(xml)
  ) {
    throw new Error("invalid_content_draft");
  }
  // Reject external/traversal xml:base attributes
  for (const m of xml.matchAll(/\bxml:base\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const val = m[1] ?? m[2] ?? "";
    if (isExternalOrTraversalUri(val)) {
      throw new Error("invalid_content_draft");
    }
  }
  // Reject active/dangerous XLink attributes
  for (const m of xml.matchAll(/\bxlink:href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const val = decodeXmlEntities(m[1] ?? m[2] ?? "")
      .replace(/[\s\x00-\x1f\x7f]+/g, "")
      .toLowerCase();
    if (
      /^(?:javascript|vbscript|file|data|blob|gopher|php|expect|jar|netdoc|ldap|ldaps|dict|smb):/.test(
        val,
      )
    ) {
      throw new Error("invalid_content_draft");
    }
  }
  if (/\bxlink:(?:actuate\s*=\s*["']\s*onload\s*["']|show\s*=\s*["']\s*embed\s*["'])/i.test(xml)) {
    throw new Error("invalid_content_draft");
  }
  // Reject external/traversal xsi:schemaLocation and xsi:noNamespaceSchemaLocation
  for (const m of xml.matchAll(
    /\b(?:xsi:)?(noNamespaceSchemaLocation|schemaLocation)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
  )) {
    const attrName = (m[1] ?? "").toLowerCase();
    const rawVal = decodeXmlEntities(m[2] ?? m[3] ?? "");
    const tokens = rawVal.trim().split(/\s+/).filter(Boolean);
    const locations =
      attrName === "schemalocation" ? tokens.filter((_, idx) => idx % 2 === 1) : tokens;
    if (locations.some((loc) => isExternalOrTraversalUri(loc))) {
      throw new Error("invalid_content_draft");
    }
  }
  return xml;
}

interface ContentTypesInfo {
  readonly xmlExtensions: ReadonlySet<string>;
  readonly xmlPartNames: ReadonlySet<string>;
  readonly relsExtensions: ReadonlySet<string>;
  readonly relsPartNames: ReadonlySet<string>;
}

const EMPTY_CONTENT_TYPES: ContentTypesInfo = {
  xmlExtensions: new Set(),
  xmlPartNames: new Set(),
  relsExtensions: new Set(),
  relsPartNames: new Set(),
};

const XML_CONTENT_TYPE_RE = /(?:\+xml|\/xml\b|vmlDrawing)/i;
const RELS_CONTENT_TYPE_RE = /openxmlformats-package\.relationships\+xml/i;
const XML_LEADING_RE = /^(?:<\?xml\b|<svg\b|<xml\b|<!doctype\b|<!entity\b)/i;

function parseContentTypesInfo(xml: string): ContentTypesInfo {
  const xmlExtensions = new Set<string>();
  const xmlPartNames = new Set<string>();
  const relsExtensions = new Set<string>();
  const relsPartNames = new Set<string>();

  for (const m of xml.matchAll(/<Default\b([^>]*)\/?>/gi)) {
    const attrs = m[1] ?? "";
    const extMatch = /\bExtension\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const ctMatch = /\bContentType\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const ext = decodeXmlEntities(extMatch?.[1] ?? extMatch?.[2] ?? "")
      .trim()
      .toLowerCase()
      .replace(/^\./, "");
    const ct = decodeXmlEntities(ctMatch?.[1] ?? ctMatch?.[2] ?? "").trim();
    if (!ext || !ct) continue;
    if (XML_CONTENT_TYPE_RE.test(ct)) xmlExtensions.add(ext);
    if (RELS_CONTENT_TYPE_RE.test(ct)) relsExtensions.add(ext);
  }
  for (const m of xml.matchAll(/<Override\b([^>]*)\/?>/gi)) {
    const attrs = m[1] ?? "";
    const partMatch = /\bPartName\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const ctMatch = /\bContentType\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const part = decodeXmlEntities(partMatch?.[1] ?? partMatch?.[2] ?? "")
      .trim()
      .replace(/^\/+/, "")
      .toLowerCase();
    const ct = decodeXmlEntities(ctMatch?.[1] ?? ctMatch?.[2] ?? "").trim();
    if (!part || !ct) continue;
    if (XML_CONTENT_TYPE_RE.test(ct)) xmlPartNames.add(part);
    if (RELS_CONTENT_TYPE_RE.test(ct)) relsPartNames.add(part);
  }
  return { xmlExtensions, xmlPartNames, relsExtensions, relsPartNames };
}

function entryExtension(lowerName: string): string {
  const slash = lowerName.lastIndexOf("/");
  const dot = lowerName.lastIndexOf(".");
  return dot > slash ? lowerName.slice(dot + 1) : "";
}

function classifyXmlEntry(
  lowerName: string,
  ctInfo: ContentTypesInfo,
): {
  readonly isRels: boolean;
  readonly isDeclaredXml: boolean;
} {
  const ext = entryExtension(lowerName);
  const isRels =
    lowerName.endsWith(".rels") ||
    ctInfo.relsPartNames.has(lowerName) ||
    (ext.length > 0 && ctInfo.relsExtensions.has(ext));
  const isDeclaredXml =
    isRels ||
    lowerName.endsWith(".xml") ||
    lowerName.endsWith(".vml") ||
    lowerName.endsWith(".svg") ||
    ctInfo.xmlPartNames.has(lowerName) ||
    (ext.length > 0 && ctInfo.xmlExtensions.has(ext));
  return { isRels, isDeclaredXml };
}

function looksLikeXmlBytes(rawBytes: Uint8Array): boolean {
  if (rawBytes.length === 0) return false;
  if (hasUtf7XmlPrefix(rawBytes)) return true;
  if (
    rawBytes.length >= 2 &&
    ((rawBytes[0] === 0xfe && rawBytes[1] === 0xff) ||
      (rawBytes[0] === 0xff && rawBytes[1] === 0xfe))
  ) {
    const isBe = rawBytes[0] === 0xfe;
    let ascii = "";
    for (let i = 2; i + 1 < rawBytes.length && ascii.length < 32; i += 2) {
      const hi = isBe ? rawBytes[i]! : rawBytes[i + 1]!;
      const lo = isBe ? rawBytes[i + 1]! : rawBytes[i]!;
      if (hi !== 0) break;
      ascii += String.fromCharCode(lo);
    }
    if (XML_LEADING_RE.test(ascii.trimStart())) return true;
  }
  if (rawBytes.length >= 8) {
    let leAscii = "";
    let beAscii = "";
    for (let i = 0; i + 1 < rawBytes.length && leAscii.length < 32; i += 2) {
      if (rawBytes[i + 1] === 0) leAscii += String.fromCharCode(rawBytes[i]!);
      else {
        leAscii = "";
        break;
      }
    }
    for (let i = 0; i + 1 < rawBytes.length && beAscii.length < 32; i += 2) {
      if (rawBytes[i] === 0) beAscii += String.fromCharCode(rawBytes[i + 1]!);
      else {
        beAscii = "";
        break;
      }
    }
    if (
      (leAscii && XML_LEADING_RE.test(leAscii.trimStart())) ||
      (beAscii && XML_LEADING_RE.test(beAscii.trimStart()))
    ) {
      return true;
    }
  }
  let idx =
    rawBytes.length >= 3 && rawBytes[0] === 0xef && rawBytes[1] === 0xbb && rawBytes[2] === 0xbf
      ? 3
      : 0;
  while (
    idx < rawBytes.length &&
    (rawBytes[idx] === 0x20 ||
      rawBytes[idx] === 0x09 ||
      rawBytes[idx] === 0x0a ||
      rawBytes[idx] === 0x0d)
  ) {
    idx++;
  }
  if (idx >= rawBytes.length || rawBytes[idx] !== 0x3c) return false;
  const end = Math.min(rawBytes.length, idx + 32);
  let head = "";
  for (let i = idx; i < end; i++) {
    head += String.fromCharCode(rawBytes[i]!);
  }
  return XML_LEADING_RE.test(head);
}

function concatChunks(chunks: readonly Uint8Array[], totalLength: number): Uint8Array {
  const full = new Uint8Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    full.set(c, offset);
    offset += c.length;
  }
  return full;
}

function checkXmlPart(name: string, rawBytes: Uint8Array, treatAsRels = false): string {
  const xml = decodeSafeXmlPart(rawBytes);
  const lower = name.toLowerCase();
  if (lower === "[content_types].xml") {
    if (
      /(?:macroEnabled|vbaProject|activeX|ms-excel\.sheet\.macroEnabled|ms-word\.document\.macroEnabled|ms-powerpoint\.presentation\.macroEnabled)/i.test(
        xml,
      )
    ) {
      throw new Error("invalid_content_draft");
    }
  }
  if (treatAsRels || lower.endsWith(".rels")) {
    checkRelsXml(xml);
  }
  return xml;
}

function checkRelsXml(xml: string): void {
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new Error("invalid_content_draft");
  }
  const attrRe = /\bTargetMode\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(xml)) !== null) {
    const rawVal = match[1] ?? match[2] ?? match[3] ?? "";
    const decoded = decodeXmlEntities(rawVal)
      .replace(/[\x00-\x20\x7f]+/g, "")
      .toLowerCase();
    if (decoded !== "internal") {
      throw new Error("invalid_content_draft");
    }
  }
  // Defense-in-depth against malformed/unclosed TargetMode attributes
  if (/TargetMode\s*=\s*["']?\s*External/i.test(decodeXmlEntities(xml))) {
    throw new Error("invalid_content_draft");
  }
}

export function decodeOfficeBase64(base64: string): Uint8Array {
  if (!base64 || base64.length % 4 !== 0 || !BASE64.test(base64))
    throw new Error("invalid_content_draft");
  let raw: string;
  try {
    raw = atob(base64);
  } catch {
    throw new Error("invalid_content_draft");
  }
  if (raw.length < 22 || raw.length > MAX_OFFICE_FILE_BYTES)
    throw new Error("invalid_content_draft");
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  const entries = parseZipEntries(out);
  let ctInfo: ContentTypesInfo = EMPTY_CONTENT_TYPES;
  const ctEntry = entries.find((e) => e.name === "[Content_Types].xml");
  if (ctEntry && ctEntry.method === 0) {
    const ctXml = checkXmlPart(
      ctEntry.name,
      out.subarray(ctEntry.dataOffset, ctEntry.dataOffset + ctEntry.compressedSize),
    );
    ctInfo = parseContentTypesInfo(ctXml);
  }
  for (const entry of entries) {
    if (entry === ctEntry && entry.method === 0) continue;
    if (entry.method !== 0) continue;
    const lower = entry.name.toLowerCase();
    const { isRels, isDeclaredXml } = classifyXmlEntry(lower, ctInfo);
    const slice = out.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize);
    if (isDeclaredXml || looksLikeXmlBytes(slice)) {
      if (isRels && entry.compressedSize > MAX_RELS_BYTES) throw new Error("invalid_content_draft");
      checkXmlPart(entry.name, slice, isRels);
    }
  }
  return out;
}

async function inflateEntryBytes(
  bytes: Uint8Array,
  entry: ZipEntryMeta,
  entryLimit: number,
  alwaysBuffer: boolean,
): Promise<{ readonly totalBytes: number; readonly xmlBytes?: Uint8Array }> {
  const slice = bytes.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize);
  if (entry.method === 0) {
    if (slice.byteLength !== entry.uncompressedSize || slice.byteLength > entryLimit) {
      throw new Error("invalid_content_draft");
    }
    const needInspect = alwaysBuffer || looksLikeXmlBytes(slice);
    return { totalBytes: slice.byteLength, ...(needInspect ? { xmlBytes: slice } : {}) };
  }
  if (entryLimit < 0) throw new Error("invalid_content_draft");
  const stream = new Blob([new Uint8Array(slice)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  let chunks: Uint8Array[] | null = [];
  let buffering = alwaysBuffer;
  let sniffDecided = alwaysBuffer;
  let entryTotal = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    entryTotal += value.byteLength;
    if (entryTotal > entryLimit) {
      await reader.cancel();
      throw new Error("invalid_content_draft");
    }
    if (chunks !== null) {
      chunks.push(value);
      if (!sniffDecided) {
        const prefix = concatChunks(chunks, entryTotal);
        // Decide once we have enough non-whitespace bytes or >= 64 bytes buffered
        const hasNonWs = prefix.some(
          (b) =>
            b !== 0x20 &&
            b !== 0x09 &&
            b !== 0x0a &&
            b !== 0x0d &&
            b !== 0xef &&
            b !== 0xbb &&
            b !== 0xbf,
        );
        if ((hasNonWs && entryTotal >= 16) || entryTotal >= 4096) {
          sniffDecided = true;
          if (looksLikeXmlBytes(prefix)) {
            buffering = true;
          } else {
            chunks = null;
          }
        }
      }
    }
  }
  if (entryTotal !== entry.uncompressedSize) {
    throw new Error("invalid_content_draft");
  }
  if (
    entryTotal > 1024 &&
    (entry.compressedSize === 0 || entryTotal / entry.compressedSize > MAX_ZIP_RATIO)
  ) {
    throw new Error("invalid_content_draft");
  }
  if (chunks !== null && chunks.length > 0) {
    const full = concatChunks(chunks, entryTotal);
    if (buffering || looksLikeXmlBytes(full)) {
      return { totalBytes: entryTotal, xmlBytes: full };
    }
  }
  return { totalBytes: entryTotal };
}

export async function assertSafeOfficeArchive(bytes: Uint8Array): Promise<void> {
  const entries = parseZipEntries(bytes);
  let totalInflated = 0;

  // Validate and parse [Content_Types].xml first so XML/rels overrides and extensions apply to all parts.
  const ctEntry = entries.find((e) => e.name === "[Content_Types].xml");
  if (!ctEntry) throw new Error("invalid_content_draft");
  const ctResult = await inflateEntryBytes(bytes, ctEntry, MAX_ZIP_UNCOMPRESSED_BYTES, true);
  totalInflated += ctResult.totalBytes;
  if (totalInflated > MAX_ZIP_UNCOMPRESSED_BYTES || !ctResult.xmlBytes) {
    throw new Error("invalid_content_draft");
  }
  const ctXml = checkXmlPart(ctEntry.name, ctResult.xmlBytes);
  const ctInfo = parseContentTypesInfo(ctXml);

  for (const entry of entries) {
    if (entry === ctEntry) continue;
    const lower = entry.name.toLowerCase();
    const { isRels, isDeclaredXml } = classifyXmlEntry(lower, ctInfo);
    if (isRels && entry.uncompressedSize > MAX_RELS_BYTES) {
      throw new Error("invalid_content_draft");
    }
    const remaining = MAX_ZIP_UNCOMPRESSED_BYTES - totalInflated;
    const entryLimit = isRels ? Math.min(MAX_RELS_BYTES, remaining) : remaining;
    const inflated = await inflateEntryBytes(bytes, entry, entryLimit, isDeclaredXml);
    totalInflated += inflated.totalBytes;
    if (totalInflated > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error("invalid_content_draft");
    }
    if (inflated.xmlBytes) {
      checkXmlPart(entry.name, inflated.xmlBytes, isRels);
    }
  }
}

/** Closed data format, shared by admission and the builder. No authority claims. */
export function contentDraft(value: unknown): ContentDraft {
  if (!object(value)) throw new Error("invalid_content_draft");
  exact(value, ["schema", "repository", "changes"]);
  if (
    value.schema !== 1 ||
    typeof value.repository !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(value.repository) ||
    !Array.isArray(value.changes) ||
    !value.changes.length ||
    value.changes.length > 16
  )
    throw new Error("invalid_content_draft");
  let size = 0;
  const paths = new Set<string>();
  const changes = value.changes
    .map((change): ContentChange => {
      if (!object(change)) throw new Error("invalid_content_draft");
      if (
        typeof change.path !== "string" ||
        !safePath(change.path) ||
        paths.has(change.path) ||
        !(
          change.before === null ||
          (typeof change.before === "string" && SHA256.test(change.before))
        )
      )
        throw new Error("invalid_content_draft");
      const isMd = change.path.endsWith(".md"),
        isOffice = OFFICE_EXT.test(change.path);
      if (!isMd && !isOffice) throw new Error("invalid_content_draft");
      paths.add(change.path);
      if (isMd) {
        exact(change, ["path", "before", "text"]);
        if (
          !(change.text === null || typeof change.text === "string") ||
          (change.before === null && change.text === null)
        )
          throw new Error("invalid_content_draft");
        if (change.text !== null) {
          const encoded = bytes(change.text);
          // Reject NUL and unpaired surrogates instead of silently replacing input.
          if (
            change.text.includes("\0") ||
            new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(encoded) !==
              change.text ||
            encoded.length > 65536
          )
            throw new Error("invalid_content_draft");
          size += encoded.length;
        }
        if (size > 524288) throw new Error("invalid_content_draft");
        return { path: change.path, before: change.before, text: change.text };
      }
      if (change.base64 !== undefined) {
        exact(change, ["path", "before", "text", "base64"]);
        if (change.text !== null || typeof change.base64 !== "string")
          throw new Error("invalid_content_draft");
        const decoded = decodeOfficeBase64(change.base64);
        size += decoded.length;
        if (size > 524288) throw new Error("invalid_content_draft");
        return { path: change.path, before: change.before, text: null, base64: change.base64 };
      }
      exact(change, ["path", "before", "text"]);
      if (change.text !== null || change.before === null) throw new Error("invalid_content_draft");
      return { path: change.path, before: change.before, text: null };
    })
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { schema: 1, repository: value.repository, changes };
}
export async function draftDigest(draft: ContentDraft): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes(JSON.stringify(draft)));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
