import { unified } from "unified";
import rehypeParse from "rehype-parse";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import { buildSanitizeSchema } from "../markup/sanitize-schema.ts";

/** import 時に危険な HTML 埋め込みを除去する。 */
const strictProcessor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeSanitize, buildSanitizeSchema({ strictHtml: true }))
  .use(rehypeStringify);

export function stripUnsafeHtmlEmbeds(html: string): string {
  return String(strictProcessor.processSync(html));
}
