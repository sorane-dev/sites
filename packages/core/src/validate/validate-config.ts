import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseYaml } from "@sorane/okf";

export interface ConfigValidationFinding {
  readonly severity: "error" | "warning";
  readonly category: "config";
  readonly message: string;
}

export const KNOWN_SORANE_YAML_TOP_KEYS = [
  "preset",
  "design_system",
  "site",
  "build",
  "fonts",
  "search",
  "docs",
  "okf",
  "kototoi",
] as const;

export const VALID_SORANE_PRESETS = ["blog", "okf-site", "gov"] as const;

const KNOWN_TOP_KEY_SET = new Set<string>(KNOWN_SORANE_YAML_TOP_KEYS);
const VALID_PRESET_SET = new Set<string>(VALID_SORANE_PRESETS);
const OBJECT_SECTIONS = ["site", "build", "fonts", "search", "docs", "okf", "kototoi"] as const;

/**
 * Inspect `sorane.yaml` in `cwd` for unknown top-level keys, invalid preset names,
 * and malformed top-level section types.
 */
export function validateSoraneYamlConfig(cwd: string): ConfigValidationFinding[] {
  const path = resolve(cwd, "sorane.yaml");
  if (!existsSync(path)) return [];

  let parsed: unknown;
  try {
    parsed = parseYaml(readFileSync(path, "utf8"));
  } catch (error) {
    return [
      {
        severity: "error",
        category: "config",
        message: `sorane.yaml parse error: ${error instanceof Error ? error.message : String(error)}`,
      },
    ];
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return [
      {
        severity: "error",
        category: "config",
        message: "sorane.yaml must be a YAML mapping at top level",
      },
    ];
  }

  const doc = parsed as Record<string, unknown>;
  const findings: ConfigValidationFinding[] = [];

  for (const key of Object.keys(doc)) {
    if (!KNOWN_TOP_KEY_SET.has(key)) {
      findings.push({
        severity: "warning",
        category: "config",
        message: `unknown top-level key "${key}" in sorane.yaml (known keys: ${KNOWN_SORANE_YAML_TOP_KEYS.join(", ")})`,
      });
    }
  }

  if (doc.preset !== undefined) {
    if (typeof doc.preset !== "string" || !VALID_PRESET_SET.has(doc.preset)) {
      findings.push({
        severity: "error",
        category: "config",
        message: `invalid preset "${String(doc.preset)}" in sorane.yaml (expected: ${VALID_SORANE_PRESETS.join(" | ")})`,
      });
    }
  }

  if (
    doc.design_system !== undefined &&
    (typeof doc.design_system !== "string" || doc.design_system.trim().length === 0)
  ) {
    findings.push({
      severity: "error",
      category: "config",
      message: "design_system in sorane.yaml must be a non-empty string",
    });
  }

  for (const section of OBJECT_SECTIONS) {
    const value = doc[section];
    if (
      value !== undefined &&
      (value === null || typeof value !== "object" || Array.isArray(value))
    ) {
      findings.push({
        severity: "error",
        category: "config",
        message: `section "${section}" in sorane.yaml must be a YAML mapping`,
      });
    }
  }

  return findings;
}
