import { SaxesParser } from "saxes";

export interface FeedEntry {
  externalId: string;
  title: string;
  url: string;
  sourceAt: string | null;
}

export function calendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(value + "T00:00:00Z");
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === value;
}

export function japanDate(utc: string): string {
  return new Date(Date.parse(utc) + 9 * 3600000).toISOString().slice(0, 10);
}

export function webUrl(value: string, base?: string): URL | null {
  if (!value || value.length > 2048) return null;
  try {
    const url = new URL(value, base);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

export function feedUrl(value: string, allowedOrigins: string): URL | null {
  const url = webUrl(value);
  if (!url || url.protocol !== "https:" || url.hash) return null;
  return allowedOrigins.split(",").some((origin) => origin.trim() === url.origin) ? url : null;
}

export async function boundedFeed(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("empty_feed_response");
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let text = "",
    bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 1024 * 1024) throw new Error("feed_too_large");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

export function parseFeed(xml: string, url: string): FeedEntry[] {
  const parser = new SaxesParser({ xmlns: true });
  const entries = new Map<string, FeedEntry>();
  const path: string[] = [];
  let kind: "atom" | "rss" | undefined;
  let item: { depth: number; fields: Record<string, string>; alternate?: string } | undefined;

  parser.on("doctype", () => {
    throw new Error("feed_doctype_not_supported");
  });
  parser.on("opentag", (tag) => {
    path.push(tag.local);
    if (path.length === 1) {
      if (tag.local === "feed") kind = "atom";
      if (tag.local === "rss") kind = "rss";
      if (!kind) throw new Error("unsupported_feed");
    }
    if (
      (kind === "atom" && path.length === 2 && tag.local === "entry") ||
      (kind === "rss" && path.join("/") === "rss/channel/item")
    ) {
      item = { depth: path.length, fields: Object.create(null) as Record<string, string> };
    }
    if (kind === "atom" && item && path.length === item.depth + 1 && tag.local === "link") {
      const attrs = Object.values(tag.attributes);
      const rel = attrs.find((attr) => attr.name === "rel")?.value;
      if (!rel || rel === "alternate")
        item.alternate ??= attrs.find((attr) => attr.name === "href")?.value;
    }
  });
  function capture(value: string) {
    if (!item || path.length <= item.depth) return;
    const key = path[item.depth];
    if (!["title", "id", "guid", "link", "published", "updated", "pubDate"].includes(key)) return;
    item.fields[key] = ((item.fields[key] ?? "") + value).slice(0, 2048);
  }
  parser.on("text", capture);
  parser.on("cdata", capture);
  parser.on("closetag", () => {
    if (item && path.length === item.depth) {
      const fields = item.fields;
      const title = fields.title?.replace(/\s+/g, " ").trim().slice(0, 300);
      const link = webUrl((item.alternate ?? fields.link ?? "").trim(), url);
      const externalId = (fields.id ?? fields.guid ?? link?.href ?? "").trim();
      const date = Date.parse(fields.updated ?? fields.published ?? fields.pubDate ?? "");
      if (title && link && externalId && entries.size < 40 && !entries.has(externalId)) {
        entries.set(externalId, {
          title,
          url: link.href,
          externalId,
          sourceAt: Number.isFinite(date) ? new Date(date).toISOString() : null,
        });
      }
      item = undefined;
    }
    path.pop();
  });
  parser.write(xml).close();
  if (!kind) throw new Error("unsupported_feed");
  return [...entries.values()];
}
