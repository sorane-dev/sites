import type { Manifest } from "../../ssg-worker/src/manifest.ts";
import {
  exactQForType,
  parseAcceptHeader,
  qForType,
  validHttpsLinkUrl,
} from "../../core/src/accept-negotiate.ts";

export interface NegotiatedTarget {
  readonly path: string;
  readonly varyAccept: boolean;
}

/**
 * Negotiate representation based on RFC 9110 `Accept` while preserving HTML for browsers.
 */
export function negotiateFilePath(
  acceptHeader: string | null,
  requestedPath: string,
  files: Manifest["files"] | ReadonlyMap<string, Manifest["files"][number]>,
): NegotiatedTarget {
  const hasFile = Array.isArray(files)
    ? (p: string) => files.some((f) => f.path === p)
    : (p: string) => files.has(p);
  const candidates = parseAcceptHeader(acceptHeader);

  if (requestedPath === "index.html") {
    const alternates: { mime: string; path: string }[] = [];
    if (hasFile("catalog-dcat.ttl")) {
      alternates.push({ mime: "text/turtle", path: "catalog-dcat.ttl" });
    }
    if (hasFile("catalog-dcat.jsonld")) {
      alternates.push({ mime: "application/ld+json", path: "catalog-dcat.jsonld" });
    } else if (hasFile("catalog.jsonld")) {
      alternates.push({ mime: "application/ld+json", path: "catalog.jsonld" });
    }
    if (hasFile("llms.txt")) {
      alternates.push({ mime: "text/markdown", path: "llms.txt" });
    } else if (hasFile("index.md")) {
      alternates.push({ mime: "text/markdown", path: "index.md" });
    }
    if (alternates.length === 0) {
      return { path: requestedPath, varyAccept: false };
    }
    const htmlQ = qForType(candidates, "text/html");
    let chosen: { path: string; q: number } | undefined;
    for (const alt of alternates) {
      const altQ = exactQForType(candidates, alt.mime);
      if (altQ > 0 && altQ > htmlQ && (!chosen || altQ > chosen.q)) {
        chosen = { path: alt.path, q: altQ };
      }
    }
    return { path: chosen ? chosen.path : requestedPath, varyAccept: true };
  }

  if (requestedPath.endsWith(".html")) {
    const mdPath = requestedPath.replace(/\.html$/, ".md");
    if (!hasFile(mdPath)) {
      return { path: requestedPath, varyAccept: false };
    }
    const htmlQ = qForType(candidates, "text/html");
    const mdQ = exactQForType(candidates, "text/markdown");
    return {
      path: mdQ > 0 && mdQ > htmlQ ? mdPath : requestedPath,
      varyAccept: true,
    };
  }

  if (requestedPath === "catalog-dcat.jsonld" && hasFile("catalog-dcat.ttl")) {
    const jsonQ = qForType(candidates, "application/ld+json");
    const ttlQ = exactQForType(candidates, "text/turtle");
    return {
      path: ttlQ > 0 && ttlQ > jsonQ ? "catalog-dcat.ttl" : requestedPath,
      varyAccept: true,
    };
  }

  if (requestedPath === "catalog-dcat.ttl" && hasFile("catalog-dcat.jsonld")) {
    const ttlQ = qForType(candidates, "text/turtle");
    const jsonQ = exactQForType(candidates, "application/ld+json");
    return {
      path: jsonQ > 0 && jsonQ > ttlQ ? "catalog-dcat.jsonld" : requestedPath,
      varyAccept: true,
    };
  }

  return { path: requestedPath, varyAccept: false };
}

function encodeSafeUrlPath(relPath: string): string {
  return relPath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

/** Build RFC 8288 `Link` header entries for published HTML/alternate discovery. */
export function buildDiscoveryLinks(
  requestedPath: string,
  manifest: Manifest,
  filesByPath?: ReadonlyMap<string, Manifest["files"][number]>,
): string[] {
  const links: string[] = [];
  const hasFile = filesByPath
    ? (p: string) => filesByPath.has(p)
    : (p: string) => manifest.files.some((f) => f.path === p);
  const safeRelativeLink = (relPath: string): string | undefined =>
    validHttpsLinkUrl(`${manifest.baseUrl}${encodeSafeUrlPath(relPath)}`);

  if (requestedPath.endsWith(".html")) {
    const mdPath = requestedPath.replace(/\.html$/, ".md");
    if (hasFile(mdPath)) {
      const mdUrl = safeRelativeLink(mdPath);
      if (mdUrl) links.push(`<${mdUrl}>; rel="alternate"; type="text/markdown"`);
    }
    if (hasFile("catalog.jsonld")) {
      const catUrl = safeRelativeLink("catalog.jsonld");
      if (catUrl) links.push(`<${catUrl}>; rel="alternate"; type="application/ld+json"`);
    }
    if (hasFile("catalog-dcat.ttl")) {
      const ttlUrl = safeRelativeLink("catalog-dcat.ttl");
      if (ttlUrl) links.push(`<${ttlUrl}>; rel="alternate"; type="text/turtle"`);
    }
  }
  if (manifest.usagePolicy?.odrlPath && hasFile(manifest.usagePolicy.odrlPath)) {
    const odrlUrl = safeRelativeLink(manifest.usagePolicy.odrlPath);
    if (odrlUrl) {
      links.push(`<${odrlUrl}>; rel="describedby"; type="application/ld+json"`);
    }
  }
  if (manifest.mcp?.enabled === true) {
    const mcpUrl = safeRelativeLink("_mcp");
    if (mcpUrl) links.push(`<${mcpUrl}>; rel="service-desc"; type="application/json"; title="MCP"`);
  }
  if (requestedPath === "feed.xml" && manifest.websubHub) {
    const safeHub = validHttpsLinkUrl(manifest.websubHub);
    const selfUrl = safeRelativeLink("feed.xml");
    if (safeHub && selfUrl) {
      links.push(`<${safeHub}>; rel="hub"`);
      links.push(`<${selfUrl}>; rel="self"`);
    }
  }
  return links;
}
