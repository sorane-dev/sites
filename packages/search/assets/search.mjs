// Browser-side search (sorane SSG).
//
// FTS mount: <div data-search data-index=".../assets/search-index.json">
import {
  initWebMcpUi,
  isWebMcpDebug,
  registerContentTools,
  registerSearchTool,
} from "./webmcp.mjs";

const TOP_K = 10;
const MAX_RESULTS = 20;
const MAX_QUERY_LENGTH = 512;
const DOC_TYPES = ["article", "dataset", "reference", "glossary", "glossary-term", "faq"];
const SOURCE_FACETS = ["ai-generated", "human", "disclosed"];

const LABELS = {
  ja: {
    loadingIndex: "検索インデックスを読み込み中…",
    searching: "検索中…",
    noResults: "一致するページは見つかりませんでした。キーワードを変えてお試しください。",
    emptyQuery: "検索キーワードを入力してください。",
    resultCount: (n) => `${n} 件`,
    error: (msg) => `エラー: ${msg}`,
    offline: "オフライン — キャッシュした索引で検索します",
    indexReady: "索引を読み込みました（オフライン利用可）",
    cancelled: "検索をキャンセルしました。",
    types: ["記事", "データセット", "参照", "用語集", "用語", "FAQ"],
    sources: ["AI生成・合成", "人間作成", "開示あり"],
  },
  en: {
    loadingIndex: "Loading search index…",
    searching: "Searching…",
    noResults: "No matching pages. Try different keywords.",
    emptyQuery: "Enter a search keyword.",
    resultCount: (n) => `${n} result${n === 1 ? "" : "s"}`,
    error: (msg) => `Error: ${msg}`,
    offline: "Offline — searching cached index",
    indexReady: "Index loaded (available offline)",
    cancelled: "Search cancelled.",
    types: ["Articles", "Datasets", "Reference", "Glossary", "Term", "FAQ"],
    sources: ["AI-generated", "Human-created", "Disclosed"],
  },
};

function labelsFor(lang) {
  return lang && lang.startsWith("ja") ? LABELS.ja : LABELS.en;
}

const JA_STOP = new Set([
  "の",
  "に",
  "を",
  "は",
  "が",
  "で",
  "と",
  "て",
  "も",
  "や",
  "か",
  "へ",
  "から",
  "まで",
  "より",
  "など",
  "こと",
  "もの",
  "ため",
  "ある",
  "いる",
  "する",
  "れる",
  "られる",
]);

const COMPACT_STRIP_RE = /[\s・･‐‑–—()（）「」『』【】\[\].,、。:：;；/／]+/g;
const JA_SEGMENTER =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("ja", { granularity: "word" })
    : null;

function normalizeText(text) {
  return String(text)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60));
}

function compactFromNormalized(norm) {
  return norm.replace(COMPACT_STRIP_RE, "");
}

function compactText(text) {
  return compactFromNormalized(normalizeText(text));
}

function tokenizeQuery(query) {
  const nfkc = String(query).normalize("NFKC").trim();
  const out = new Set();
  const rawChunks = nfkc.split(/[\s、。・，．:：;；!！?？()（）「」『』【】\[\]]+/).filter(Boolean);
  for (const chunk of rawChunks) {
    const norm = normalizeText(chunk);
    if (norm && !JA_STOP.has(norm)) out.add(norm);
    for (const m of chunk.matchAll(/[0-9a-zA-Z]+-[0-9a-zA-Z]+/g)) {
      out.add(normalizeText(m[0]));
    }
    const katakanaSpans = [...chunk.matchAll(/[ァ-ヶー]{3,}/g)].map((m) => ({
      start: m.index,
      end: m.index + m[0].length,
      text: m[0],
    }));
    for (const span of katakanaSpans) {
      out.add(normalizeText(span.text));
    }
    if (JA_SEGMENTER) {
      const pureHiragana = /^[ぁ-ゖー]{4,}$/.test(chunk);
      for (const seg of JA_SEGMENTER.segment(chunk)) {
        if (!seg.isWordLike) continue;
        const insideKatakana = katakanaSpans.some(
          (s) =>
            seg.index >= s.start &&
            seg.index + seg.segment.length <= s.end &&
            seg.segment.length < s.text.length,
        );
        if (insideKatakana && seg.segment.length < 3) continue;
        if (pureHiragana && seg.segment.length <= 2) continue;
        const normSeg = normalizeText(seg.segment);
        if (normSeg.length >= 2 && !JA_STOP.has(normSeg)) out.add(normSeg);
      }
    }
  }
  return [...out];
}

const AI_SOURCE_CODES = [
  "trainedAlgorithmicMedia",
  "compositeWithTrainedAlgorithmicMedia",
  "algorithmicMedia",
  "compositeSynthetic",
  "algorithmicallyEnhanced",
].map((code) => code.toLowerCase());
const HUMAN_SOURCE_CODES = [
  "digitalCapture",
  "digitalCreation",
  "humanEdits",
  "compositeCapture",
  "dataDrivenMedia",
  "negativeFilm",
  "positiveFilm",
  "print",
].map((code) => code.toLowerCase());

function matchesSourceFacet(digitalSourceType, facet) {
  if (!facet) return true;
  const dst = (digitalSourceType || "").trim();
  if (facet === "disclosed") return dst.length > 0;
  if (dst.length === 0) return false;
  const lower = dst.toLowerCase();
  if (facet === "ai-generated") {
    return AI_SOURCE_CODES.some((code) => lower.includes(code));
  }
  if (facet === "human") {
    return HUMAN_SOURCE_CODES.some((code) => lower.includes(code));
  }
  return true;
}

const preparedIndexCache = new WeakMap();

function prepareIndex(index) {
  let prepared = preparedIndexCache.get(index);
  if (prepared) return prepared;
  prepared = index.chunks.map((chunk) => {
    const rawHay = [
      chunk.text || chunk.snippet || "",
      chunk.title || "",
      chunk.heading_path || "",
      chunk.tags || "",
    ].join(" ");
    const hay = normalizeText(rawHay);
    const titleNorm = normalizeText(chunk.title || "");
    const headingNorm = normalizeText(chunk.heading_path || "");
    return {
      hay,
      hayCompact: compactFromNormalized(hay),
      titleNorm,
      titleCompact: compactFromNormalized(titleNorm),
      headingNorm,
      headingCompact: compactFromNormalized(headingNorm),
      normTags: new Set(
        String(chunk.tags || "")
          .split(/[,\n]/)
          .map((tag) => normalizeText(tag.trim())),
      ),
      langLower: (chunk.lang || "").toLowerCase(),
      updatedDate: chunk.updated?.slice(0, 10) || "",
    };
  });
  preparedIndexCache.set(index, prepared);
  return prepared;
}

function ftsSearch(index, query, type, source, filters = {}, faqRanks) {
  const terms = tokenizeQuery(query);
  const browsing = !query;
  if (!browsing && terms.length === 0) return [];
  const prepared = prepareIndex(index);
  const termPairs = terms.map((term) => [term, compactFromNormalized(term)]);
  const normFilterTags = filters.tags?.length
    ? filters.tags.map((tag) => normalizeText(tag))
    : null;
  const filterLangLower = filters.lang ? filters.lang.toLowerCase() : "";
  const hits = [];
  for (let i = 0; i < index.chunks.length; i++) {
    const chunk = index.chunks[i];
    const meta = prepared[i];
    if (type && chunk.doc_type !== type) continue;
    if (!matchesSourceFacet(chunk.digital_source_type, source)) continue;
    if (normFilterTags && normFilterTags.some((tag) => !meta.normTags.has(tag))) continue;
    if (filterLangLower && meta.langLower !== filterLangLower) continue;
    const updated = meta.updatedDate;
    if (filters.updated_after && (!updated || updated < filters.updated_after)) continue;
    if (filters.updated_before && (!updated || updated > filters.updated_before)) continue;
    if (faqRanks) {
      const rank = faqRanks.get(`${chunk.url}#${chunk.heading_slug}`);
      if (rank !== undefined) hits.push({ index: i, score: faqRanks.size - rank, chunk });
      continue;
    }
    let score = 0;
    let matched = 0;
    for (const [term, tc] of termPairs) {
      const inHay = meta.hay.includes(term) || (tc.length >= 2 && meta.hayCompact.includes(tc));
      if (!inHay) continue;
      matched += 1;
      score += 1;
      if (meta.titleNorm.includes(term) || (tc.length >= 2 && meta.titleCompact.includes(tc)))
        score += 2;
      if (meta.headingNorm.includes(term) || (tc.length >= 2 && meta.headingCompact.includes(tc)))
        score += 1;
    }
    if (!browsing && matched > 0) {
      score *= 0.35 + 0.65 * (matched / terms.length);
    }
    if (browsing || score > 0) hits.push({ index: i, score, chunk });
  }
  return hits.sort(
    (a, b) =>
      b.score - a.score ||
      (browsing ? (b.chunk.updated || "").localeCompare(a.chunk.updated || "") : 0),
  );
}

function makeSnippet(text, query, max = 160) {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const q = query.trim();
  let start = 0;
  if (q) {
    const idx = flat.indexOf(q);
    if (idx >= 0) start = Math.max(0, idx - Math.floor(max / 4));
  }
  const end = Math.min(flat.length, start + max);
  const body = flat.slice(start, end);
  return (start > 0 ? "…" : "") + body + (end < flat.length ? "…" : "");
}

function showEmptyState(resultsEl, root, message) {
  resultsEl.replaceChildren();
  const empty = document.createElement("li");
  empty.className = "search-empty";
  empty.setAttribute("role", "status");
  empty.textContent = message;
  resultsEl.appendChild(empty);
  root.setAttribute("aria-expanded", "true");
}

function searchBackend(indexUrl, onLoading) {
  // Index URLs are site-relative, even when this mount is on a nested page.
  const siteUrl = new URL("../", new URL(indexUrl, document.baseURI));
  let index = null;

  async function loadIndex(signal) {
    signal?.throwIfAborted();
    if (index) return index;
    onLoading?.();
    // Service Worker serves cache-first for search-index.json after install.
    let res;
    try {
      res = await fetch(indexUrl, { signal });
    } catch {
      signal?.throwIfAborted();
      throw new Error(
        typeof navigator !== "undefined" && navigator.onLine === false
          ? "offline and search index is not cached yet"
          : "failed to fetch search-index.json (network)",
      );
    }
    if (!res.ok) {
      throw new Error(`failed to fetch search-index.json (${res.status})`);
    }
    const json = await res.json();
    signal?.throwIfAborted();
    if (!Array.isArray(json.chunks)) throw new Error("invalid search index");
    prepareIndex(json);
    index = json;
    return index;
  }

  async function findResults(
    idx,
    query,
    type,
    source,
    limit,
    filters,
    offset = 0,
    groupByPage = false,
    signal,
  ) {
    let faqRanks;
    if (
      type === "faq" &&
      query &&
      typeof idx.faq_ranker === "string" &&
      /^[a-zA-Z0-9_-]+\.mjs$/.test(idx.faq_ranker)
    ) {
      try {
        const { rankFaq } = await import(
          new URL(idx.faq_ranker, new URL(indexUrl, document.baseURI)).href
        );
        const ordered = await rankFaq(query, { signal });
        signal?.throwIfAborted();
        faqRanks = new Map([...new Set(ordered)].map((target, rank) => [target, rank]));
      } catch (error) {
        signal?.throwIfAborted();
        console.warn("FAQ ranking unavailable, using keyword search", error);
      }
    }
    let hits = ftsSearch(idx, query, type, source, filters, faqRanks);
    if (groupByPage) {
      const pages = new Set();
      hits = hits.filter(({ chunk }) => {
        const page = chunk.url || chunk.source;
        if (pages.has(page)) return false;
        pages.add(page);
        return true;
      });
    }
    const results = hits.slice(offset, offset + limit).map(({ chunk, score }) => {
      const url = new URL(chunk.url || chunk.source.replace(/\.md$/i, ".html"), siteUrl);
      if (
        (url.protocol !== "https:" && url.protocol !== "http:") ||
        url.origin !== siteUrl.origin ||
        !url.pathname.startsWith(siteUrl.pathname)
      ) {
        throw new Error("invalid search result URL");
      }
      if (chunk.heading_slug) url.hash = chunk.heading_slug;
      return {
        title: chunk.title || chunk.source,
        url: url.href,
        heading: chunk.heading_path || "",
        snippet: chunk.snippet || (chunk.text ? makeSnippet(chunk.text, query) : ""),
        doc_type: chunk.doc_type,
        source: chunk.source,
        score,
        tags: String(chunk.tags || "")
          .split(/[,\n]/)
          .map((tag) => tag.trim())
          .filter(Boolean),
        ...(chunk.lang ? { lang: chunk.lang } : {}),
        ...(chunk.updated ? { updated: chunk.updated } : {}),
        ...(chunk.digital_source_type ? { digital_source_type: chunk.digital_source_type } : {}),
      };
    });
    return {
      count: results.length,
      total: hits.length,
      next_offset: offset + limit < hits.length ? offset + limit : null,
      results,
    };
  }
  return { loadIndex, findResults };
}

function safeUrl(raw) {
  try {
    const str = String(raw || "").trim();
    if (
      !str ||
      /[\x00-\x1f\x7f]/.test(str) ||
      str.startsWith("//") ||
      str.startsWith("/\\") ||
      str.startsWith("\\")
    ) {
      return null;
    }
    const base = typeof document !== "undefined" ? document.baseURI : "https://example.invalid/";
    const baseUrl = new URL(base);
    const parsed = new URL(str, baseUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (
      typeof document !== "undefined" &&
      baseUrl.origin !== "null" &&
      parsed.origin !== baseUrl.origin
    ) {
      return null;
    }
    return parsed.href;
  } catch {
    /* ignore invalid URLs */
  }
  return null;
}

function setup(root) {
  const form = root.querySelector(".search-form");
  const input = root.querySelector(".search-input");
  const facet = root.querySelector(".search-facet:not(.search-facet--source)");
  const sourceFacet = root.querySelector(".search-facet--source");
  const status = root.querySelector("[data-search-status]");
  const resultsEl = root.querySelector("[data-search-results]");
  const indexUrl = root.getAttribute("data-index");
  const labels = labelsFor(root.getAttribute("data-lang"));
  if (!form || !input || !indexUrl || !resultsEl) return;
  let active = null;
  let searchGeneration = 0;
  let cachedContent = null;
  let cachedByPath = null;
  const contentUrl = root.getAttribute("data-webmcp-content");
  const aiEnabled =
    root.getAttribute("data-ai-answer") === "true" && !root.classList.contains("search--header");

  const setStatus = (msg) => {
    if (!status) return;
    status.textContent = msg;
  };

  const backend = searchBackend(indexUrl, () => setStatus(labels.loadingIndex));
  async function loadIndex(signal) {
    const index = await backend.loadIndex(signal);
    const hint = root.querySelector("[data-search-offline-hint]");
    if (hint && typeof navigator !== "undefined" && navigator.onLine === false) {
      hint.textContent = labels.offline;
    }
    return index;
  }

  async function enrichSources(selected, signal) {
    if (!contentUrl) return selected;
    if (!cachedContent) {
      const res = await fetch(contentUrl, { signal });
      signal?.throwIfAborted();
      if (res.ok) {
        cachedContent = await res.json();
        cachedByPath = null;
      }
    }
    if (!cachedContent || !Array.isArray(cachedContent.pages)) return selected;
    const siteUrl = new URL("../", new URL(indexUrl, document.baseURI));
    if (!cachedByPath) {
      cachedByPath = new Map(
        cachedContent.pages.map((page) => [new URL(page.url, siteUrl).pathname, page]),
      );
    }
    const byPath = cachedByPath;
    return selected.map((item) => {
      try {
        const u = new URL(item.url, siteUrl);
        const page = byPath.get(u.pathname);
        if (!page) return item;
        let hash = "";
        try {
          hash = u.hash ? decodeURIComponent(u.hash.slice(1)) : "";
        } catch {
          hash = "";
        }
        const sec =
          hash && Array.isArray(page.sections) ? page.sections.find((s) => s.id === hash) : null;
        const richer = sec?.body || page.body;
        if (typeof richer === "string" && richer.length > (item.snippet?.length || 0)) {
          return { ...item, text: richer.slice(0, 900) };
        }
      } catch {
        /* keep original snippet */
      }
      return item;
    });
  }

  const aiPromise = aiEnabled
    ? import("./ai-answer.mjs")
        .then((mod) =>
          mod.setupAiAnswer(root, {
            lang: root.getAttribute("data-lang") || "ja",
            maxSources: Number(root.getAttribute("data-ai-max-sources")) || 5,
            queryExpansion: root.getAttribute("data-ai-query-expansion") !== "false",
            enrichSources,
          }),
        )
        .catch(() => null)
    : null;

  function render(results, type, source, extra) {
    resultsEl.replaceChildren();
    const filters = [
      labels.types[DOC_TYPES.indexOf(type)],
      labels.sources[SOURCE_FACETS.indexOf(source)],
      ...(extra.tags || []),
      extra.lang,
      extra.updated_after,
      extra.updated_before,
    ]
      .filter(Boolean)
      .join(" / ");
    if (root.classList.contains("search--header") && status) {
      status.classList.toggle("search-status--sr", !filters);
    }
    const summary = results.length ? labels.resultCount(results.length) : labels.noResults;
    setStatus(filters ? `${summary} · ${filters}` : summary);
    if (results.length === 0) {
      showEmptyState(resultsEl, root, labels.noResults);
      return;
    }
    root.setAttribute("aria-expanded", "true");
    const frag = document.createDocumentFragment();
    for (const result of results) {
      const li = document.createElement("li");
      li.className = "search-hit";

      const href = safeUrl(result.url);
      if (href) {
        const a = document.createElement("a");
        a.className = "search-hit-title";
        a.href = href;
        a.textContent = result.heading || result.title;
        li.appendChild(a);
      } else {
        const span = document.createElement("span");
        span.className = "search-hit-title";
        span.textContent = result.heading || result.title;
        li.appendChild(span);
      }

      const meta = document.createElement("p");
      meta.className = "search-hit-meta";
      const scoreLabel = String(result.score);
      meta.textContent = `${result.doc_type || "-"} · ${result.source} · ${scoreLabel}`;
      li.appendChild(meta);

      const snippet = result.snippet;
      if (snippet) {
        const snip = document.createElement("p");
        snip.className = "search-hit-snippet";
        snip.textContent = snippet;
        li.appendChild(snip);
      }
      frag.appendChild(li);
    }
    resultsEl.appendChild(frag);
  }

  async function search(
    {
      query,
      type = "",
      source = "",
      limit = TOP_K,
      tags = [],
      lang = "",
      updated_after = "",
      updated_before = "",
      offset = 0,
      group_by_page = false,
    },
    { signal } = {},
  ) {
    signal?.throwIfAborted();
    active?.abort();
    const controller = new AbortController();
    active = controller;
    const requestSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    input.value = query;
    if (facet) facet.value = type;
    if (sourceFacet) sourceFacet.value = source;
    const extra = { tags, lang, updated_after, updated_before };
    for (const [name, value] of Object.entries(extra)) {
      const field = form.elements.namedItem(name);
      if (field) field.value = Array.isArray(value) ? value.join(", ") : value;
    }
    root.setAttribute("aria-busy", "true");
    try {
      const idx = await loadIndex(requestSignal);
      requestSignal.throwIfAborted();
      setStatus(labels.searching);
      const match = await backend.findResults(
        idx,
        query,
        type,
        source,
        limit,
        extra,
        offset,
        group_by_page,
        requestSignal,
      );
      render(match.results, type, source, extra);
      return { query, type, source, ...extra, ...match };
    } catch (err) {
      if (active === controller) {
        const message = requestSignal.aborted
          ? labels.cancelled
          : labels.error(err instanceof Error ? err.message : String(err));
        showEmptyState(resultsEl, root, message);
        setStatus(message);
      }
      throw err;
    } finally {
      if (active === controller) {
        root.removeAttribute("aria-busy");
        active = null;
      }
    }
  }

  function run(query) {
    searchGeneration += 1;
    const myGen = searchGeneration;
    aiPromise?.then((ai) => ai?.cancel());
    const trimmed = query.trim();
    if (!trimmed) {
      active?.abort();
      active = null;
      root.removeAttribute("aria-busy");
      aiPromise?.then((ai) => ai?.clear());
      showEmptyState(resultsEl, root, labels.emptyQuery);
      setStatus(labels.emptyQuery);
      return;
    }
    // Errors are already visible in the UI; tool calls instead reject to their caller.
    const value = (name) => form.elements.namedItem(name)?.value || "";
    let request;
    try {
      request = validateToolInput({
        query: trimmed,
        type: facet?.value || "",
        source: sourceFacet?.value || "",
        tags: value("tags")
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        lang: value("lang"),
        updated_after: value("updated_after"),
        updated_before: value("updated_before"),
      });
    } catch (err) {
      setStatus(labels.error(err.message));
      return;
    }
    search(request)
      .then((match) => {
        if (!aiPromise || myGen !== searchGeneration) return;
        const filters = {
          tags: request.tags,
          lang: request.lang,
          updated_after: request.updated_after,
          updated_before: request.updated_before,
        };
        aiPromise.then((ai) => {
          if (!ai || myGen !== searchGeneration) return;
          ai.onSearch({
            query: request.query,
            results: match.results,
            runSearch: async (expandedQuery, sig) => {
              const idx = await loadIndex(sig);
              const extra = await backend.findResults(
                idx,
                expandedQuery,
                request.type,
                request.source,
                5,
                filters,
                0,
                false,
                sig,
              );
              return extra.results;
            },
          });
        });
      })
      .catch(() => {});
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    run(input.value);
  });

  document.addEventListener("click", (e) => {
    if (!root.classList.contains("search--header")) return;
    if (root.contains(e.target)) return;
    resultsEl.replaceChildren();
    root.removeAttribute("aria-expanded");
    if (status) status.textContent = "";
  });

  const initialQuery = new URLSearchParams(window.location.search).get("q");
  if (initialQuery) {
    input.value = initialQuery;
    run(initialQuery);
  } else if (root.classList.contains("search--header") === false) {
    // Warm the index (and SW cache) on the full search page without a query.
    loadIndex()
      .then(() => {
        if (!input.value.trim() && !active) setStatus(labels.indexReady);
      })
      .catch(() => {
        /* ignore warm-up errors until the user searches */
      });
  }

  window.addEventListener("offline", () => {
    const hint = root.querySelector("[data-search-offline-hint]");
    if (hint) hint.textContent = labels.offline;
  });
  return { root, search };
}

function validateToolInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("search_site input must be an object");
  }
  if (
    Object.keys(input).some(
      (key) =>
        ![
          "query",
          "type",
          "source",
          "limit",
          "tags",
          "lang",
          "updated_after",
          "updated_before",
          "offset",
          "group_by_page",
        ].includes(key),
    )
  ) {
    throw new TypeError("Unknown search_site input field");
  }
  if (
    input.query !== undefined &&
    (typeof input.query !== "string" || input.query.length > MAX_QUERY_LENGTH)
  ) {
    throw new TypeError(`query must be a string of at most ${MAX_QUERY_LENGTH} characters`);
  }
  for (const [key, values] of [
    ["type", DOC_TYPES],
    ["source", SOURCE_FACETS],
  ]) {
    if (input[key] !== undefined && input[key] !== "" && !values.includes(input[key])) {
      throw new TypeError(`invalid ${key} filter`);
    }
  }
  if (
    input.limit !== undefined &&
    (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > MAX_RESULTS)
  ) {
    throw new TypeError(`limit must be an integer between 1 and ${MAX_RESULTS}`);
  }
  if (
    input.tags !== undefined &&
    (!Array.isArray(input.tags) ||
      input.tags.length > 10 ||
      input.tags.some((tag) => typeof tag !== "string" || !tag.trim() || tag.length > 64))
  )
    throw new TypeError("tags must be up to 10 non-empty strings, each at most 64 characters");
  if (
    input.lang !== undefined &&
    (typeof input.lang !== "string" ||
      input.lang.length > 35 ||
      (input.lang && !/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(input.lang)))
  )
    throw new TypeError("Invalid language code");
  for (const name of ["updated_after", "updated_before"]) {
    const date = input[name];
    if (
      date !== undefined &&
      (typeof date !== "string" ||
        (date &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !Number.isFinite(Date.parse(date)) ||
            new Date(date).toISOString().slice(0, 10) !== date)))
    )
      throw new TypeError(`Invalid ${name} date`);
  }
  if (input.updated_after && input.updated_before && input.updated_after > input.updated_before)
    throw new TypeError("Invalid updated date range");
  if (input.offset !== undefined && (!Number.isSafeInteger(input.offset) || input.offset < 0)) {
    throw new TypeError("offset must be a non-negative integer");
  }
  if (input.group_by_page !== undefined && typeof input.group_by_page !== "boolean") {
    throw new TypeError("group_by_page must be a boolean");
  }
  const query = input.query?.trim() ?? "";
  if (
    !query &&
    ![
      input.type,
      input.source,
      input.tags?.length,
      input.lang,
      input.updated_after,
      input.updated_before,
    ].some(Boolean)
  ) {
    throw new TypeError("Provide keywords or at least one filter");
  }
  return { ...input, query, ...(input.tags ? { tags: input.tags.map((tag) => tag.trim()) } : {}) };
}

const mounts = [...document.querySelectorAll("[data-search]")].map(setup).filter(Boolean);
const enabledMounts = mounts.filter(({ root }) => root.getAttribute("data-webmcp") === "true");
// One tool per document, preferring the full search UI if a theme supplies both mounts.
const toolMount =
  enabledMounts.find(({ root }) => !root.classList.contains("search--header")) || enabledMounts[0];
const toolRoot = toolMount?.root ?? document.querySelector("[data-webmcp-root][data-index]");
if (toolRoot && (typeof document.modelContext?.registerTool === "function" || isWebMcpDebug())) {
  const backend = toolMount ? undefined : searchBackend(toolRoot.getAttribute("data-index"));
  registerSearchTool({
    description:
      "Search the entire published website by keyword or browse with filters alone, returning titles, heading URLs and excerpts without needing external Web search." +
      (toolMount ? " Displays the same results in the page's search UI." : "") +
      " Filter by content type, source disclosure, tags, language or inclusive updated date range. Normalizes width, case, middle dots and Japanese kana spelling. Pair with find_passages, list_pages and read_page for full text.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          maxLength: MAX_QUERY_LENGTH,
          description: "Keywords to search for in this site.",
        },
        type: {
          type: "string",
          enum: ["", ...DOC_TYPES],
          description: "Content type; omit or use an empty string for all types.",
        },
        source: {
          type: "string",
          enum: ["", ...SOURCE_FACETS],
          description: "Source disclosure filter; omit or use an empty string for all sources.",
        },
        offset: {
          type: "integer",
          minimum: 0,
          description: "Start at next_offset from the previous result using the same inputs.",
        },
        group_by_page: {
          type: "boolean",
          description: "Return only the best matching section per page.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_RESULTS,
          default: TOP_K,
          description: "Maximum number of matching sections to return.",
        },
        tags: {
          type: "array",
          items: { type: "string", minLength: 1, maxLength: 64 },
          maxItems: 10,
          description: "Require all these tags. Width, case and kana variants are normalized.",
        },
        lang: {
          type: "string",
          maxLength: 35,
          description:
            "Exact language code, e.g. ja or en. Omit or use an empty string for all languages.",
        },
        updated_after: {
          type: "string",
          description:
            "Inclusive earliest updated date, YYYY-MM-DD. Pages without dates are excluded.",
        },
        updated_before: {
          type: "string",
          description:
            "Inclusive latest updated date, YYYY-MM-DD. Pages without dates are excluded.",
        },
      },

      additionalProperties: false,
    },
    execute: async (input, options) => {
      const request = validateToolInput(input);
      if (toolMount) return toolMount.search(request, options);
      const {
        query,
        type = "",
        source = "",
        limit = TOP_K,
        tags = [],
        lang = "",
        updated_after = "",
        updated_before = "",
        offset = 0,
        group_by_page = false,
      } = request;
      const filters = { tags, lang, updated_after, updated_before };
      const index = await backend.loadIndex(options?.signal);
      options?.signal?.throwIfAborted();
      const match = await backend.findResults(
        index,
        query,
        type,
        source,
        limit,
        filters,
        offset,
        group_by_page,
        options?.signal,
      );
      return { query, type, source, ...filters, ...match };
    },
  });
  registerContentTools(toolRoot, {
    tokenizeQuery,
    normalizeText,
    compactText,
    compactFromNormalized,
  });
  initWebMcpUi(toolRoot);
}
