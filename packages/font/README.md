# `@sorane/font`

Per-page WOFF2 webfont subsetting powered by the bundled Bunsen WebAssembly subsetter for **空音 (sorane)**.

Ships compiled ESM JavaScript (`.js`) and TypeScript declarations (`.d.ts`) for Node.js `>=22.18.0`.

## Installation

```bash
npm install @sorane/font
```

## Exports

- `createFontProcessor` — per-page font subsetting and `@font-face` CSS generation with content-addressed disk caching
- `extractCharset` / `plainTextFromHtml` — character set extraction from HTML pages
- `buildFontStackCss` — CSS font-family stack and `@font-face` rules
- `subsetWoff2` — direct WebAssembly TTF/OTF → WOFF2 subsetting
- `BASELINE_CODEPOINTS` — default baseline codepoints included in subsets

## Links

- Documentation: <https://sorane.dev/features.html>
- Repository: <https://github.com/sorane-dev/sites>
- License: MIT
