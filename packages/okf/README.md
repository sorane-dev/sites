# `@sorane/okf`

Open Knowledge Format (OKF) parser, profile validator (`sorane-okf/0.1`–`0.3`), Knowledge IR builder, and OKFC SQLite/FTS5 container packer for **空音 (sorane)**.

Ships compiled ESM JavaScript (`.js`) and TypeScript declarations (`.d.ts`) for Node.js `>=22.18.0`.

## Installation

```bash
npm install @sorane/okf
# Optional for OKFC packing/querying:
npm install better-sqlite3
```

## Usage

```js
import { parseConcept, validateSource } from "@sorane/okf";

const markdown = `---
type: article
title: Hello OKF
profile: sorane-okf/0.3
---

Body text.
`;

const validation = validateSource(markdown);
const parsed = parseConcept("content/hello.md", "hello.md", markdown);
```

## Profile Schemas (`@sorane/okf/profile/*`)

- `@sorane/okf/profile/sorane-okf-0.1.schema.json`
- `@sorane/okf/profile/sorane-okf-0.2.schema.json`
- `@sorane/okf/profile/sorane-okf-0.3.schema.json`

## Links

- Documentation: <https://sorane.dev/okf-profile.html>
- Repository: <https://github.com/sorane-dev/sites>
- License: MIT
