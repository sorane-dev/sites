# Content import (external blog exports → OKF articles)

| Field       | Value                                                                |
| ----------- | -------------------------------------------------------------------- |
| **Date**    | 2026-06-21                                                           |
| **Status**  | Implemented (I1–I5 complete)                                         |
| **Related** | srn `src/ssg/migrate.ts`, gjs `src/shared/txtbin/encoding-detect.ts` |

---

## Overview

`sorane import` brings external blog export files into `content/` as OKF `article` pages. It reads formats such as Movable Type, はてな Atom, and WordPress WXR, and does not require pre-existing Sorane Markdown.

```
export file (bytes, any legacy encoding)
  → decode (gjs-derived detection + iconv-lite)
  → format adapter (MT, hatena, wordpress, …)
  → ImportEntry[]
  → conceptToOkfMarkdown
  → content/article/*.md
```

**OKF principle:** imported `.md` keeps source body notation (HTML in Phase 1). Build-time transforms (term links, ruby) apply on render only.

---

## Decode layer (I1)

Prior art: **gjs txtbin** (`~/repo/gjs/src/shared/txtbin/encoding-detect.ts`) — BOM detection, UTF-8 validation score, Shift_JIS heuristic, unit tests.

sorane extensions:

| Piece                                          | Source                                                         |
| ---------------------------------------------- | -------------------------------------------------------------- |
| `detectEncoding`, `scoreUtf8`, `scoreShiftJIS` | Ported from gjs (MIT)                                          |
| `scoreEucJp`                                   | sorane addition (old Unix / JP blogs)                          |
| `parseXmlEncodingDeclaration`                  | XML/HTML `encoding="…"` before byte sniff                      |
| `decodeBytes` for Shift_JIS / EUC-JP           | **iconv-lite** (Node CI reliable; gjs uses `TextDecoder` only) |
| `readImportFile`                               | `fs` → bytes → text + metadata                                 |

Detection order when `--encoding auto` (default):

1. CLI `--encoding <name>` override
2. BOM
3. XML declaration (first ~512 bytes, ASCII-safe scan)
4. Byte heuristic: UTF-8 vs Shift_JIS vs EUC-JP scores
5. Fallback UTF-8 with low confidence

Import logs record `import_encoding` in `.sorane/import-manifest.json` per entry.

**Glyph maps (I5):** gjs MJ/JIS _character substitution_ is available via `--glyph-map` (opt-in; default off).

---

## Format adapters

| ID             | Format                | Detection                       | PR     |
| -------------- | --------------------- | ------------------------------- | ------ |
| `mt`           | Movable Type export   | `--------` + `TITLE:` / `BODY:` | **I2** |
| `hatena-diary` | はてなダイアリー Atom | Atom + hatena NS                | **I3** |
| `wordpress`    | WordPress WXR         | `<rss` + `wp:`                  | **I4** |
| `auto`         | Sniff above           | default                         | I2+    |

### ImportEntry (internal)

```typescript
interface ImportEntry {
  sourceId: string;
  title: string;
  timestamp: string; // ISO 8601
  status: "publish" | "draft";
  categories?: string[];
  body: string; // HTML or text (Phase 1: keep HTML)
}
```

### MT adapter (I2)

Ported from srn `src/ssg/migrate.ts` `importMT`:

- Split on `--------\n`, metadata `KEY: value`, sections `BODY:` / `EXTENDED BODY:`
- Skip non-`Publish` when `--skip-drafts` (default on)
- Output filename: `{YYYY-MM-DD}-{slug}.md` under `--out` (default `content/article`)

### はてなダイアリー Atom adapter (I3)

`packages/core/src/import/adapters/hatena-diary.ts` + `atom-parse.ts`:

- Split `<entry>…</entry>` fragments (namespace-tolerant, no XML dependency)
- Body priority: `hatena:formatted-content` → `content[@type=text/html]` → `hatena:syntax` → `content`
- Draft: `app:draft` yes/no; categories from `category@term`
- はてなブログ Atom export も同一アダプタで取り込み可（`Hatena::Blog` / `blog.hatena.ne.jp`）

### WordPress WXR adapter (I4)

`packages/core/src/import/adapters/wordpress.ts`:

- Split `<item>…</item>` fragments (namespace-tolerant)
- Keep `wp:post_type=post` only (skip pages, attachments, …)
- Body: `content:encoded` → `excerpt:encoded` fallback
- Draft: `wp:status` (`publish` vs other); categories/tags from `<category domain="category|post_tag">`
- `--fetch-images` (CLI): `fetch-images.ts` downloads external `![](url)` / `src="url"` into `{static_dir}/images/imported/`, rewrites to `/images/imported/…` (srn `rescue-images.ts` prior art; skipped on `--dry-run`)

### Import body normalize (I5)

`normalize-body.ts` runs on each entry before OKF write:

| Step                                         | Module              | Default                                             |
| -------------------------------------------- | ------------------- | --------------------------------------------------- |
| はてな keyword / okeyword links → inner text | `normalize-html.ts` | on (`--no-normalize-html` to skip)                  |
| gjs MJ substitute map (戸籍文字正規化)       | `glyph-map.ts`      | off; `--glyph-map <substitute_jisx0213_mj_1.0.tsv>` |

Glyph map format: gjs `substitute_jisx0213_mj_1.0.txt` TSV (types `1`/`2` applied; IVS/GJ rows skipped).

---

## CLI

```bash
sorane import \
  --input ~/Downloads/blog.txt \
  --cwd <site> \
  [--format auto|mt|hatena-diary|wordpress] \
  [--out content/article] \
  [--encoding auto|utf-8|shift_jis|euc-jp] \
  [--dry-run] \
  [--skip-drafts] \
  [--fetch-images] \
  [--glyph-map <gjs-substitute.tsv>] \
  [--no-normalize-html]
```

| Flag                  | Meaning                                                                  |
| --------------------- | ------------------------------------------------------------------------ |
| `--input`             | Export file path (required)                                              |
| `--format`            | Adapter id (`auto` sniffs)                                               |
| `--out`               | Directory under site root (relative)                                     |
| `--encoding`          | Override charset detection                                               |
| `--dry-run`           | List would-write paths only                                              |
| `--skip-drafts`       | Skip non-published MT entries (default)                                  |
| `--fetch-images`      | Download external images in imported bodies to `static/images/imported/` |
| `--glyph-map`         | Apply gjs MJ/JIS substitute TSV to imported bodies                       |
| `--no-normalize-html` | Keep legacy はてな keyword `<a>` wrappers                                |

Manifest: `.sorane/import-manifest.json` — `{ version, entries: [{ sourceId, relPath, encoding, importedAt }] }`.

---

## Phased PR plan

| PR     | Scope                                                          | Acceptance                                   |
| ------ | -------------------------------------------------------------- | -------------------------------------------- |
| **I1** | gjs port + EUC-JP + iconv-lite + tests                         | Shift_JIS / EUC-JP fixtures decode correctly |
| **I2** | MT adapter + `sorane import` + manifest                        | MT export → OKF articles; dry-run            |
| **I3** | はてなダイアリー Atom + auto sniff                             | Atom fixture smoke ✅                        |
| **I4** | WordPress WXR + `--fetch-images` sketch                        | WXR fixture smoke ✅                         |
| **I5** | HTML normalize (hatena keyword links), optional gjs glyph maps | normalize + glyph-map fixture ✅             |

Out of default CI (one-shot migration tool).

---

## Verification

```bash
npm run typecheck && npm test
sorane import --input tests/fixtures/import/sample-mt.txt --cwd examples/minimal --dry-run
sorane import --input tests/fixtures/import/sample-hatena-diary.atom.xml --cwd examples/minimal --dry-run
sorane import --input tests/fixtures/import/sample-wordpress.wxr.xml --cwd examples/minimal --dry-run
```

---

## References

- gjs: `src/shared/txtbin/encoding-detect.ts`, `tests/unit/encoding-detect.test.ts`
- srn: `src/ssg/migrate.ts` (`importMT`)
