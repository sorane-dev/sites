import { isBuildableContentType, type ParsedConcept } from "@sorane/okf";
import type { SoraneConfig } from "../config/config.ts";
import { resolvePageLocaleInfo, type I18nContext } from "../config/i18n.ts";
import { isNotFoundSource } from "../render/not-found.ts";
import { isDraftFrontmatter } from "./preview-banner.ts";
import { isRedirectPage } from "../security/redirects.ts";

export function authoredRouteConflicts(
  pages: readonly ParsedConcept[],
  config: SoraneConfig,
  ctx: I18nContext,
  includeDrafts = false,
): string[] {
  const routes = new Map<string, string>();
  const conflicts: string[] = [];
  for (const page of pages) {
    const { concept, relPath } = page;
    const fm = concept.frontmatter;
    const index = concept.type === "index" || /(?:^|[/\\])index\.md$/i.test(relPath);
    if (
      (!includeDrafts && isDraftFrontmatter(fm)) ||
      fm.isSystem === true ||
      (!index &&
        !isBuildableContentType(concept.type, concept.profile) &&
        !isRedirectPage(fm) &&
        !isNotFoundSource(relPath))
    )
      continue;
    const route = isNotFoundSource(relPath)
      ? "404.html"
      : resolvePageLocaleInfo(page, config, ctx).outRel;
    const first = routes.get(route);
    if (first) conflicts.push(`Duplicate output URL ${route}: ${first} and ${relPath}`);
    else routes.set(route, relPath);
  }
  return conflicts;
}
