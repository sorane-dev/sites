import type { Manifest } from "../../ssg-worker/src/manifest.ts";

interface AcceptCandidate {
  readonly type: string;
  readonly q: number;
  readonly specificity: number;
}

function parseAccept(header: string | null): AcceptCandidate[] {
  if (!header) return [];
  const out: AcceptCandidate[] = [];
  for (const part of header.split(",")) {
    const segments = part.trim().split(";");
    const type = segments[0]?.trim().toLowerCase() ?? "";
    if (!type || !type.includes("/")) continue;
    let q = 1;
    for (let i = 1; i < segments.length; i++) {
      const m = /^q\s*=\s*([0-9]+(?:\.[0-9]+)?)$/i.exec(segments[i]!.trim());
      if (m) {
        const parsed = Number(m[1]);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) q = parsed;
      }
    }
    const [major, minor] = type.split("/");
    const specificity = major === "*" ? 0 : minor === "*" ? 1 : 2;
    out.push({ type, q, specificity });
  }
  return out;
}

function qForType(candidates: readonly AcceptCandidate[], mime: string): number {
  const [targetMajor, targetMinor] = mime.toLowerCase().split("/");
  let bestSpec = -1;
  let bestQ = 0;
  for (const c of candidates) {
    const [cMajor, cMinor] = c.type.split("/");
    const matches =
      c.type === "*/*" ||
      (cMajor === targetMajor && (cMinor === "*" || cMinor === targetMinor));
    if (!matches) continue;
    if (c.specificity > bestSpec || (c.specificity === bestSpec && c.q > bestQ)) {
      bestSpec = c.specificity;
      bestQ = c.q;
    }
  }
  return bestSpec >= 0 ? bestQ : 0;
}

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
  files: Manifest["files"],
): NegotiatedTarget {
  const hasFile = (p: string) => files.some((f) => f.path === p);
  const candidates = parseAccept(acceptHeader);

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
      // Only consider explicit non-wildcard match (or exact subtype) strictly beating HTML.
      const exactMatches = candidates.filter((c) => c.type === alt.mime);
      if (exactMatches.length === 0) continue;
      const altQ = Math.max(...exactMatches.map((c) => c.q));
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
    const exactMd = candidates.filter((c) => c.type === "text/markdown");
    const mdQ = exactMd.length > 0 ? Math.max(...exactMd.map((c) => c.q)) : 0;
    return {
      path: mdQ > 0 && mdQ > htmlQ ? mdPath : requestedPath,
      varyAccept: true,
    };
  }

  if (requestedPath === "catalog-dcat.jsonld" && hasFile("catalog-dcat.ttl")) {
    const jsonQ = qForType(candidates, "application/ld+json");
    const exactTtl = candidates.filter((c) => c.type === "text/turtle");
    const ttlQ = exactTtl.length > 0 ? Math.max(...exactTtl.map((c) => c.q)) : 0;
    return {
      path: ttlQ > 0 && ttlQ > jsonQ ? "catalog-dcat.ttl" : requestedPath,
      varyAccept: true,
    };
  }

  if (requestedPath === "catalog-dcat.ttl" && hasFile("catalog-dcat.jsonld")) {
    const ttlQ = qForType(candidates, "text/turtle");
    const exactJson = candidates.filter((c) => c.type === "application/ld+json");
    const jsonQ = exactJson.length > 0 ? Math.max(...exactJson.map((c) => c.q)) : 0;
    return {
      path: jsonQ > 0 && jsonQ > ttlQ ? "catalog-dcat.jsonld" : requestedPath,
      varyAccept: true,
    };
  }

  return { path: requestedPath, varyAccept: false };
}

/** Build RFC 8288 `Link` header entries for published HTML/alternate discovery. */
export function buildDiscoveryLinks(
  requestedPath: string,
  manifest: Manifest,
): string[] {
  const links: string[] = [];
  const hasFile = (p: string) => manifest.files.some((f) => f.path === p);

  if (requestedPath.endsWith(".html")) {
    const mdPath = requestedPath.replace(/\.html$/, ".md");
    if (hasFile(mdPath)) {
      links.push(`<${manifest.baseUrl}${mdPath}>; rel="alternate"; type="text/markdown"`);
    }
    if (hasFile("catalog.jsonld")) {
      links.push(`<${manifest.baseUrl}catalog.jsonld>; rel="alternate"; type="application/ld+json"`);
    }
    if (hasFile("catalog-dcat.ttl")) {
      links.push(`<${manifest.baseUrl}catalog-dcat.ttl>; rel="alternate"; type="text/turtle"`);
    }
  }
  if (manifest.usagePolicy?.odrlPath && hasFile(manifest.usagePolicy.odrlPath)) {
    links.push(
      `<${manifest.baseUrl}${manifest.usagePolicy.odrlPath}>; rel="describedby"; type="application/ld+json"`,
    );
  }
  if (manifest.mcp?.enabled === true) {
    links.push(`<${manifest.baseUrl}_mcp>; rel="service-desc"; type="application/json"; title="MCP"`);
  }
  if (requestedPath === "feed.xml" && manifest.websubHub) {
    links.push(`<${manifest.websubHub}>; rel="hub"`);
    links.push(`<${manifest.baseUrl}feed.xml>; rel="self"`);
  }
  return links;
}
