# `@sorane/search`

SQLite FTS5 trigram indexing, offline Service Worker search assets, experimental native WebMCP tool registration, and opt-in on-device AI answer summarization for **空音 (sorane)**.

Ships compiled ESM JavaScript (`.js`) and TypeScript declarations (`.d.ts`) for Node.js `>=22.18.0`.

## Installation

```bash
npm install @sorane/search
```

## Exports

- `@sorane/search` — `buildSearchIndex`, `search`, `searchFts`, `IndexStore`, `emitSearchAssets`, `deriveWebIndexFromChunks`, `indexPublicNavigation`, `copySearchScript`, `readSearchScript`
- `@sorane/search/assets/search.mjs` — client-side FTS search runtime
- `@sorane/search/assets/webmcp.mjs` — experimental native WebMCP tool registration
- `@sorane/search/assets/webmcp.css` — WebMCP indicator & debug inspector styles
- `@sorane/search/assets/ai-answer.mjs` — opt-in browser Web Prompt API summarization

## Links

- Documentation: <https://sorane.dev/search.html>
- Repository: <https://github.com/sorane-dev/sites>
- License: MIT
