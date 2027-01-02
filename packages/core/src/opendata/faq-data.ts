import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface FaqDataSourceRef {
  readonly resource: string;
  readonly title?: string;
}

export interface FaqDataEntry {
  readonly id?: string;
  readonly page: string;
  readonly question: string;
  readonly answer: string;
  readonly answer_markdown?: string;
  readonly url: string;
  readonly lang: string;
  readonly updated: string;
  readonly keywords?: readonly string[];
  readonly category?: string;
  readonly related_procedure_ids?: readonly string[];
  readonly sources?: readonly FaqDataSourceRef[];
}

function csvCell(value: string): string {
  // Keep user-authored FAQ text inert when opened in a spreadsheet.
  const safe = /^[\t\r\n]|^[\s\uFEFF]*[=+\-@]/u.test(value) ? "'" + value : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function emitFaqData(outDir: string, entries: readonly FaqDataEntry[]): void {
  const dataDir = join(outDir, "data");
  mkdirSync(dataDir, { recursive: true });
  const version = createHash("sha256").update(JSON.stringify(entries)).digest("hex").slice(0, 12);
  writeFileSync(
    join(dataDir, "faq.json"),
    JSON.stringify({ version, entries }, null, 2) + "\n",
    "utf8",
  );
  const rows = entries.map(({ page, question, answer, url, lang, updated }) =>
    [page, question, answer, url, lang, updated].map(csvCell).join(","),
  );
  writeFileSync(
    join(dataDir, "faq.csv"),
    ["page,question,answer,url,lang,updated", ...rows].join("\r\n") + "\r\n",
    "utf8",
  );
}
