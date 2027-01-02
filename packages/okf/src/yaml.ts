import * as yaml from "js-yaml";

const MAX_YAML_BYTES = 262144;
const MAX_YAML_ALIASES = 50;
const MAX_YAML_DEPTH = 32;
const MAX_YAML_NODES = 10_000;
const DANGEROUS_YAML_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function assertBoundedYamlTree(value: unknown): void {
  let visited = 0;
  const active = new Set<object>();

  const walk = (node: unknown, depth: number): void => {
    if (depth > MAX_YAML_DEPTH) {
      throw new Error("YAML input exceeds nesting depth limit");
    }
    visited++;
    if (visited > MAX_YAML_NODES) {
      throw new Error("YAML input exceeds node expansion limit");
    }
    if (node === null || typeof node !== "object") return;
    if (active.has(node)) {
      throw new Error("YAML input contains cyclic references");
    }
    active.add(node);
    try {
      if (Array.isArray(node)) {
        for (const item of node) {
          walk(item, depth + 1);
        }
      } else {
        const record = node as Record<string, unknown>;
        for (const key of Object.keys(record)) {
          if (DANGEROUS_YAML_KEYS.has(key)) {
            delete record[key];
            continue;
          }
          walk(record[key], depth + 1);
        }
      }
    } finally {
      active.delete(node);
    }
  };

  walk(value, 0);
}

/** CORE_SCHEMA で YAML を読む（日付の自動 Date 化を防ぐ）。 */
export function parseYaml(source: string): unknown {
  if (
    source.length > MAX_YAML_BYTES ||
    new TextEncoder().encode(source).byteLength > MAX_YAML_BYTES
  ) {
    throw new Error("YAML input exceeds size limit");
  }
  const aliases = source.match(/(?:^|[\s,\[\]{}:])\*[^\s,\[\]{}:]+/gm);
  if (aliases && aliases.length > MAX_YAML_ALIASES) {
    throw new Error("YAML input exceeds alias limit");
  }
  const parsed = yaml.load(source, { schema: yaml.CORE_SCHEMA });
  assertBoundedYamlTree(parsed);
  return parsed;
}

export function dumpYaml(value: unknown): string {
  return yaml.dump(value, {
    schema: yaml.CORE_SCHEMA,
    lineWidth: -1,
    forceQuotes: false,
    noRefs: true,
  });
}
