#!/usr/bin/env node
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const useSource =
  process.execArgv.includes("--conditions=sorane-source") ||
  (process.env.NODE_OPTIONS ?? "").includes("sorane-source");
const distEntry = new URL("../dist/main.js", import.meta.url);

if (!useSource && existsSync(fileURLToPath(distEntry))) {
  await import(distEntry.href);
} else {
  // A cached ESM import avoids registering a second loader when the runtime
  // already preloads tsx (for example, source-mapped coverage collection).
  await import("tsx/esm");
  await import("../src/main.ts");
}
