import * as yaml from "js-yaml";

const MAX_YAML_BYTES = 262144;
const MAX_YAML_ALIASES = 50;

/** CORE_SCHEMA で YAML を読む（日付の自動 Date 化を防ぐ）。 */
export function parseYaml(source: string): unknown {
  if (source.length > MAX_YAML_BYTES || new TextEncoder().encode(source).byteLength > MAX_YAML_BYTES) {
    throw new Error("YAML input exceeds size limit");
  }
  const aliases = source.match(/(?:^|[\s,\[\]{}:])\*[A-Za-z0-9_-]+/gm);
  if (aliases && aliases.length > MAX_YAML_ALIASES) {
    throw new Error("YAML input exceeds alias limit");
  }
  return yaml.load(source, { schema: yaml.CORE_SCHEMA });
}

export function dumpYaml(value: unknown): string {
  return yaml.dump(value, {
    schema: yaml.CORE_SCHEMA,
    lineWidth: -1,
    forceQuotes: false,
    noRefs: true,
  });
}
