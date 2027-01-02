// SPDX-License-Identifier: MIT OR Apache-2.0
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  REQUIRED_MOUNTS,
  checkEpub,
  checkPdfBatch,
  collectBooks,
  verifyDownloads,
} from "../scripts/verify-publications.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "sorane-books-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "data"));
  const publications = [...REQUIRED_MOUNTS, "textbook", "future-book"].map((mount_path) => {
    mkdirSync(join(dir, mount_path), { recursive: true });
    const artifacts = ["pdf", "epub", "slides_pdf"].map((kind) => {
      const href = `/${mount_path}/book.${kind}`;
      const data = Buffer.from(href);
      writeFileSync(join(dir, href), data);
      return {
        kind,
        href,
        bytes: data.length,
        sha256: createHash("sha256").update(data).digest("hex"),
      };
    });
    return { mount_path, artifacts };
  });
  function read() {
    writeFileSync(join(dir, "data/publications-manifest.json"), JSON.stringify({ publications }));
    return collectBooks(dir);
  }
  return { dir, publications, read };
}

test("all 11 canonical editions and new book pairs are checked, excluding slides and the legacy alias", (t) => {
  const { dir, read } = fixture(t);
  const books = read();
  assert.equal(books.length, 12);
  assert.ok(books.some(({ pdf }) => pdf.href === "/books/security/ja/book.pdf"));
  assert.ok(books.every(({ epub }) => !epub.href.startsWith("/textbook/")));
  writeFileSync(join(dir, "security/ja/book.epub"), "replaced");
  assert.throws(read, /manifest mismatch/);
});

test("missing editions, wrong pairs, repeated files and non-local paths fail closed", (t) => {
  const { publications, read } = fixture(t);
  const book = publications.shift();
  assert.throws(read, /Missing publication/);
  publications.push(book);
  const pdf = book.artifacts.shift();
  assert.throws(read, /Incomplete/);
  book.artifacts.push(pdf, pdf);
  assert.throws(read, /repeated/);
  book.artifacts.pop();
  for (const invalid of [
    "/architecture/../a.pdf",
    "https://example.org/a.pdf",
    "/architecture/a.epub",
  ]) {
    pdf.href = invalid;
    assert.throws(read, /Invalid/);
  }
});

test("a successful process status alone cannot pass either standards check", () => {
  const valid = {
    itemDetails: { name: "one.pdf" },
    validationResult: [
      {
        jobEndStatus: "normal",
        profileName: "PDF/UA-1 validation profile",
        compliant: true,
        details: { failedRules: 0, failedChecks: 0 },
      },
    ],
  };
  const report = {
    jobs: [valid],
    batchSummary: {
      totalJobs: 1,
      failedEncryptedJobs: 0,
      failedParsingJobs: 0,
      veraExceptions: 0,
      outOfMemory: 0,
      validationSummary: {
        successfulJobCount: 1,
        totalJobCount: 1,
        failedJobCount: 0,
        nonCompliantPdfaCount: 0,
      },
    },
  };
  checkPdfBatch(report, ["one.pdf"], "PDF/UA-1");
  assert.throws(() => checkPdfBatch(report, ["one.pdf", "two.pdf"], "PDF/UA-1"), /Incomplete/);
  assert.throws(() => checkPdfBatch(report, ["one.pdf"], "PDF/A-3b"), /failed/);
  report.batchSummary.veraExceptions = 1;
  assert.throws(() => checkPdfBatch(report, ["one.pdf"], "PDF/UA-1"), /Incomplete/);
  report.batchSummary.veraExceptions = 0;
  valid.validationResult[0].compliant = false;
  assert.throws(() => checkPdfBatch(report, ["one.pdf"], "PDF/UA-1"), /failed/);
  const checker = { path: "one.epub", nFatal: 0, nError: 0, nWarning: 0 };
  checkEpub({ checker }, "one.epub");
  const messages = [
    {
      severity: "ERROR",
      ID: "RSC-005",
      message: "Duplicate ID",
      locations: [{ path: "chapter.xhtml", line: 27 }],
    },
  ];
  assert.throws(
    () => checkEpub({ checker, messages }, "one.epub"),
    /RSC-005 chapter.xhtml:27 Duplicate ID/,
  );
  assert.throws(() => checkEpub({ checker }, "wrong.epub"), /failed/);
  for (const field of ["nWarning", "nFatal", "nError"]) {
    assert.throws(() => checkEpub({ checker: { ...checker, [field]: 1 } }, "one.epub"), /failed/);
  }
});

test("EPUBCheck identifies the exact file for both in-tree and out-of-tree builds", () => {
  const path = join(process.cwd(), "portfolio/dist/manual/ja/book.epub");
  const checker = {
    path: "././portfolio/dist/manual/ja/book.epub",
    nFatal: 0,
    nError: 0,
    nWarning: 0,
  };
  checkEpub({ checker }, path);
  checkEpub({ checker: { ...checker, path } }, path);
  for (const wrong of ["portfolio/dist/manual/book.epub", "book.epub", "", undefined]) {
    assert.throws(
      () => checkEpub({ checker: { ...checker, path: wrong } }, path),
      /unexpected report path/,
    );
  }
});

test("downloads must match the local manifest, with bounded retries and no redirects", async (t) => {
  const { read } = fixture(t);
  const books = read().slice(0, 1);
  const urls = [];
  const options = {
    token: "synthetic",
    attempts: 2,
    retryDelayMs: 0,
    fetchImpl: async (url, init) => {
      assert.equal(init.redirect, "error");
      assert.equal(init.headers["X-Sorane-Deploy-Verify"], "synthetic");
      urls.push(url);
      return new Response(urls.length === 1 ? "stale" : new URL(url).pathname);
    },
  };
  await verifyDownloads(books, "sorane.dev", options);
  assert.equal(urls.length, 3);
  assert.equal(urls[0], urls[1]);
  assert.ok(urls[2].endsWith(".epub"));
  await assert.rejects(verifyDownloads(books, "example.com", options), /Unexpected/);
  await assert.rejects(
    verifyDownloads(books, "ssg.sorane.dev", {
      ...options,
      fetchImpl: async () => new Response("x".repeat(1024)),
    }),
    /oversized download/,
  );
  await assert.rejects(
    verifyDownloads(books, "ssg.sorane.dev", {
      ...options,
      fetchImpl: async () => new Response(null, { status: 404 }),
    }),
    /HTTP 404/,
  );
  await assert.rejects(
    verifyDownloads(books, "ssg.sorane.dev", {
      ...options,
      fetchImpl: async () => new Response("wrong bytes"),
    }),
    /digest mismatch/,
  );
});
