// SPDX-License-Identifier: MIT OR Apache-2.0
// Check the files selected for publication, including their exact deployed bytes.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export const REQUIRED_MOUNTS = [
  "architecture",
  "books/security",
  "books/security/ja",
  "coding-practice",
  "integration",
  "manual",
  "manual/ja",
  "mark",
  "operations",
  "security",
  "security/ja",
];

const profiles = { "3b": "PDF/A-3b", ua1: "PDF/UA-1" };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function collectBooks(dist) {
  const manifest = JSON.parse(readFileSync(join(dist, "data/publications-manifest.json"), "utf8"));
  const books = new Map();
  for (const { mount_path: mount, artifacts } of manifest.publications) {
    if (mount === "textbook" || mount === "textbook/ja") continue; // legacy HTTP redirects
    const files = artifacts.filter(({ kind }) => kind === "pdf" || kind === "epub");
    if (!files.length) continue;
    if (books.has(mount) || !/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(mount)) {
      throw new Error(`Duplicate or invalid publication mount: ${mount}`);
    }
    const book = {};
    for (const { kind, href, bytes, sha256: digest } of files) {
      if (
        book[kind] ||
        !href.startsWith(`/${mount}/`) ||
        !/^[a-zA-Z0-9_-]+\.(pdf|epub)$/.test(href.slice(mount.length + 2)) ||
        !href.endsWith(`.${kind}`)
      ) {
        throw new Error(`Invalid or repeated ${kind} artifact for ${mount}`);
      }
      const path = join(dist, href);
      const data = readFileSync(path);
      if (!bytes || bytes !== data.length || sha256(data) !== digest) {
        throw new Error(`Publication manifest mismatch: ${href}`);
      }
      book[kind] = { path, href, bytes, digest };
    }
    if (!book.epub || !book.pdf) throw new Error(`Incomplete PDF/EPUB pair: ${mount}`);
    books.set(mount, book);
  }
  for (const name of REQUIRED_MOUNTS) {
    if (!books.has(name)) throw new Error(`Missing publication: ${name}`);
  }
  return [...books.values()];
}

export function checkPdfBatch(report, paths, profile) {
  const pending = new Set(paths);
  for (const { itemDetails, validationResult } of report.jobs) {
    const file = itemDetails?.name;
    const result = validationResult?.[0];
    if (
      !pending.delete(file) ||
      validationResult?.length !== 1 ||
      result?.jobEndStatus !== "normal" ||
      result?.compliant !== true ||
      result.profileName !== `${profile} validation profile` ||
      result.details?.failedRules !== 0 ||
      result.details?.failedChecks !== 0
    ) {
      throw new Error(
        `${profile} validation failed: ${file} (${result?.statement ?? "invalid report"})`,
      );
    }
  }
  const summary = report.batchSummary;
  const counts = summary?.validationSummary;
  if (
    pending.size ||
    summary?.totalJobs !== paths.length ||
    [
      summary.failedEncryptedJobs,
      summary.failedParsingJobs,
      summary.veraExceptions,
      summary.outOfMemory,
    ].some((n) => n !== 0) ||
    counts?.successfulJobCount !== paths.length ||
    counts.totalJobCount !== paths.length ||
    counts.failedJobCount !== 0 ||
    counts.nonCompliantPdfaCount !== 0
  ) {
    throw new Error(`Incomplete ${profile} report: ${[...pending].join(", ")}`);
  }
}

export function checkEpub(report, path) {
  const c = report.checker;
  const findings =
    report.messages?.filter(({ severity }) => ["FATAL", "ERROR", "WARNING"].includes(severity)) ??
    [];
  // For files below its working directory EPUBCheck may emit ././portfolio/dist/...
  const samePath =
    typeof c?.path === "string" && c.path.length > 0 && resolve(c.path) === resolve(path);
  if (!samePath || c.nFatal !== 0 || c.nError !== 0 || c.nWarning !== 0 || findings.length) {
    const brief = findings.slice(0, 3).map(({ ID, message, locations }) => {
      const point = locations?.[0];
      const where = point ? `${point.path}:${point.line}` : path;
      return `${ID} ${where} ${message}`.replace(/[\r\n]/g, " ").slice(0, 500);
    });
    if (!samePath) brief.unshift(`unexpected report path ${JSON.stringify(c?.path)}`);
    throw new Error(`EPUBCheck failed: ${path} ${brief.join(" | ")}`.trim());
  }
}

export function verifyStandards(books, { VERAPDF_BIN, EPUBCHECK_JAR } = process.env) {
  if (!EPUBCHECK_JAR || !VERAPDF_BIN) throw new Error("Set EPUBCHECK_JAR and VERAPDF_BIN");
  const options = { encoding: "utf8", timeout: 300_000, maxBuffer: 16 * 1024 * 1024 };
  const paths = books.map(({ pdf }) => pdf.path);
  const failures = [];
  for (const [flavour, profile] of Object.entries(profiles)) {
    try {
      const text = execFileSync(
        VERAPDF_BIN,
        ["--format", "json", "--flavour", flavour, ...paths],
        options,
      );
      checkPdfBatch(JSON.parse(text).report, paths, profile);
      console.log(`${profile} passed for ${paths.length} PDFs`);
    } catch (err) {
      failures.push(err.message);
    }
  }
  const temp = mkdtempSync(join(tmpdir(), "sorane-epubcheck-"));
  try {
    for (const [index, { epub }] of books.entries()) {
      const report = join(temp, `${index}.json`);
      try {
        const check = spawnSync(
          "java",
          ["-jar", EPUBCHECK_JAR, epub.path, "--failonwarnings", "--json", report],
          options,
        );
        if (check.error) throw check.error;
        // EPUBCheck writes its actionable locations to the report even on a nonzero exit.
        checkEpub(JSON.parse(readFileSync(report, "utf8")), epub.path);
        if (check.status !== 0)
          throw new Error(`EPUBCheck exited with ${check.status ?? check.signal}`);
        console.log(`EPUBCheck passed for ${epub.href}`);
      } catch (err) {
        failures.push(`${epub.href}: ${err.message}`);
      }
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  if (failures.length) throw new Error(failures.join("\n"));
}

export async function verifyDownloads(
  books,
  host,
  { fetchImpl = fetch, token, attempts = 6, retryDelayMs = 3000 } = {},
) {
  if (!["sorane.dev", "ssg.sorane.dev"].includes(host))
    throw new Error("Unexpected deployment host");
  const headers = token ? { "X-Sorane-Deploy-Verify": token } : {};
  for (const file of books.flatMap(({ pdf, epub }) => [pdf, epub])) {
    const url = `https://${host}${file.href}`;
    for (let i = 1; i <= attempts; i++) {
      try {
        const response = await fetchImpl(url, {
          headers,
          redirect: "error",
          signal: AbortSignal.timeout(30_000),
        });
        if (response.status !== 200 || !response.body) {
          await response.body?.cancel();
          throw new Error(`HTTP ${response.status}`);
        }
        const hash = createHash("sha256");
        let bytes = 0;
        for await (const chunk of response.body) {
          bytes += chunk.byteLength;
          if (bytes > file.bytes) throw new Error("digest mismatch (oversized download)");
          hash.update(chunk);
        }
        if (bytes !== file.bytes || hash.digest("hex") !== file.digest)
          throw new Error("digest mismatch");
        break;
      } catch (err) {
        if (i === attempts) throw new Error(`${url}: ${err.message}`);
        await delay(retryDelayMs);
      }
    }
  }
  console.log(`Verified ${books.length * 2} publication downloads on ${host}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: { dist: { type: "string" }, host: { type: "string", multiple: true } },
  });
  if (!values.dist) throw new Error("Missing --dist <directory>");
  const books = collectBooks(resolve(values.dist));
  if (values.host) {
    for (const host of values.host) {
      await verifyDownloads(books, host, { token: process.env.SORANE_DEPLOY_VERIFY_TOKEN });
    }
  } else {
    verifyStandards(books);
  }
}
