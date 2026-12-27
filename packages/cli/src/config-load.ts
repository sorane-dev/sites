import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import * as yaml from "js-yaml";
import { mergeConfig, normalizeOkfConfig, type SoraneConfig } from "@sorane/core";

export const MAX_SORANE_YAML_BYTES = 512 * 1024;

export function loadSoraneConfig(cwd: string): SoraneConfig {
  const path = resolve(cwd, "sorane.yaml");
  if (!existsSync(path)) {
    return mergeConfig({});
  }
  const size = statSync(path).size;
  if (size > MAX_SORANE_YAML_BYTES) {
    throw new Error(
      `sorane.yaml is too large (${size} bytes; max ${MAX_SORANE_YAML_BYTES})`,
    );
  }
  const raw = yaml.load(readFileSync(path, "utf8"), { schema: yaml.CORE_SCHEMA });
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("sorane.yaml must be a YAML mapping");
  }
  const doc = raw as Record<string, unknown>;
  const okf = normalizeOkfConfig(doc.okf as SoraneConfig["okf"] | undefined);
  const preset = doc.preset;
  let presetId: "blog" | "okf-site" | "gov" | undefined;
  if (preset !== undefined) {
    if (preset === "blog" || preset === "okf-site" || preset === "gov") {
      presetId = preset;
    } else {
      throw new Error(
        `invalid preset "${String(preset)}" in sorane.yaml (expected: blog | okf-site | gov)`,
      );
    }
  }

  return mergeConfig({
    preset: presetId,
    design_system: doc.design_system as SoraneConfig["design_system"],
    site: doc.site as SoraneConfig["site"] | undefined,
    build: doc.build as SoraneConfig["build"] | undefined,
    fonts: doc.fonts as SoraneConfig["fonts"] | undefined,
    search: doc.search as SoraneConfig["search"] | undefined,
    docs: doc.docs as SoraneConfig["docs"] | undefined,
    okf,
  });
}

export function parseCwdFlag(argv: string[]): string {
  const i = argv.indexOf("--cwd");
  return i >= 0 && argv[i + 1] ? resolve(argv[i + 1]!) : process.cwd();
}
