# `@sorane/core`

Core static site build engine, validation runner, open-data / usage-policy compilers, and Cloudflare Pages Functions middleware for **空音 (sorane)**.

Ships compiled ESM JavaScript (`.js`) and TypeScript declarations (`.d.ts`) — works directly in plain Node.js (`>=22.18.0`, Node 24 LTS recommended) with no TypeScript loader required.

## Installation

```bash
npm install @sorane/core
```

## Programmatic Usage

```js
import { mergeConfig, runBuild, validateSiteContent } from "@sorane/core";

const config = mergeConfig({ preset: "okf-site" });
const report = validateSiteContent("./my-site", config);
if (!report.ok) {
  throw new Error(`Validation failed with ${report.error_count} error(s)`);
}

const result = await runBuild({ cwd: "./my-site", config });
console.log(`Built ${result.pages} pages in ${result.durationMs}ms`);
```

## Cloudflare Pages Middleware (`@sorane/core/pages-adapter`)

Zero-`node:*` Web Standards middleware adding RFC 9110 `Accept` Content Negotiation, discovery `Link` headers, and read-only JSON-RPC 2.0 Remote MCP (`POST /_mcp`):

```ts
import { createPagesMiddleware } from "@sorane/core/pages-adapter";

export const onRequest = createPagesMiddleware();
```

## JSON Schemas (`@sorane/core/schemas/*`)

- `@sorane/core/schemas/sorane-config.schema.json` — Draft 2020-12 schema for `sorane.yaml`
- `@sorane/core/schemas/validate-report.schema.json` — Draft 2020-12 schema for `validate --json`

## Documentation & Stability

- Documentation: <https://sorane.dev/>
- Repository: <https://github.com/sorane-dev/sites>
- Stability policy: [`docs/v1-stability-policy.md`](https://github.com/sorane-dev/sites/blob/main/docs/v1-stability-policy.md)
- License: MIT
