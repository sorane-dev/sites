import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseYaml } from "@sorane/okf";

type Tokens = Record<string, unknown>;

function mapping(value: unknown, field: string): Tokens {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Design system ${field} must be a mapping.`);
  }
  return value as Tokens;
}

function color(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^#?(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(value.trim())) {
    throw new Error(`Design system ${field} must be a hex color.`);
  }
  return "#" + value.trim().replace(/^#/, "");
}

function font(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim() || /\p{Cc}/u.test(value)) {
    throw new Error(`Design system ${field} must be a font family name.`);
  }
  return JSON.stringify(value.trim());
}

function length(value: unknown, field: string, allowZero = false): string {
  const parsed = /^([+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+\-]?\d+)?)\s*(pt|px|rem|em|mm)?$/i.exec(
    typeof value === "number" || typeof value === "string" ? String(value).trim() : "",
  );
  const amount = Number(parsed?.[1]);
  if (!Number.isFinite(amount) || (allowZero ? amount < 0 : amount <= 0)) {
    throw new Error(`Design system ${field} must be a valid length.`);
  }
  // Docs treats unitless values as points, and em/rem as 12 points per unit.
  const toRem = { pt: 1 / 12, px: 1 / 16, rem: 1, em: 1, mm: 6 / 25.4 } as const;
  const unit = (parsed?.[2]?.toLowerCase() ?? "pt") as keyof typeof toRem;
  return `${Number((amount * toRem[unit]).toPrecision(12))}rem`;
}

export function readDesignSystemCss(cwd: string, name: unknown): string {
  if (name === undefined) return "";
  // Match Docs' project-local folder convention without depending on app data.
  if (
    typeof name !== "string" ||
    !name.trim() ||
    /^\.{1,2}$/.test(name.trim()) ||
    /[/\\:*?"<>|\p{Cc}]/u.test(name)
  ) {
    throw new Error("design_system must name a folder inside DesignSystems/.");
  }
  const root = realpathSync(resolve(cwd));
  const path = join(root, "DesignSystems", name.trim(), "tokens.yaml");
  if (!statSync(path, { throwIfNoEntry: false }))
    throw new Error(`Design system not found: ${relative(root, path)}.`);
  const file = realpathSync(path);
  const rel = relative(root, file);
  if (isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep)) {
    throw new Error("Design system tokens must resolve inside the project.");
  }
  const info = statSync(file);
  if (!info.isFile() || info.size > 64 * 1024)
    throw new Error("Design system tokens must be a YAML file of at most 64 KiB.");

  const tokens = mapping(parseYaml(readFileSync(file, "utf8")), "tokens.yaml");
  const colors = mapping(tokens.colors, "colors");
  const typography = mapping(tokens.typography, "typography");
  const sizes = mapping(typography.sizes, "typography.sizes");
  const spacing = mapping(tokens.spacing, "spacing");
  const vars: string[] = [];
  const rules: string[] = [];
  const colorVars = {
    primary: ["focus-ring", "sm-primary", "sm-accent"],
    secondary: ["sorane-secondary"],
    surface: ["sorane-surface", "sm-surface"],
    surface_subtle: ["sorane-surface-subtle", "sm-surface-subtle"],
    text: ["text", "sm-text"],
    text_muted: ["muted", "sm-text-muted"],
    link: ["link"],
    visited_link: ["sorane-visited"],
  } as const;
  for (const [key, cssNames] of Object.entries(colorVars)) {
    if (colors[key] !== undefined) {
      const hex = color(colors[key], "colors." + key);
      for (const css of cssNames) vars.push(`--${css}: ${hex};`);
    }
  }
  const textFamilies = ["font_family", "east_asian_font"]
    .filter((key) => typography[key] !== undefined)
    .map((key) => font(typography[key], "typography." + key));
  if (textFamilies.length) {
    vars.push(`--font-body: ${textFamilies.join(", ")}, system-ui, sans-serif;`);
    rules.push("body { font-family: var(--font-body); }");
  }
  if (typography.heading_font_family !== undefined) {
    vars.push(
      `--font-heading: ${font(typography.heading_font_family, "typography.heading_font_family")}, var(--font-body, system-ui);`,
    );
    rules.push(":is(h1,h2,h3,h4,h5,h6) { font-family: var(--font-heading); }");
  }
  if (typography.mono_font_family !== undefined) {
    const monoValue = `${font(typography.mono_font_family, "typography.mono_font_family")}, monospace`;
    vars.push(`--font-mono: ${monoValue};`);
    vars.push(`--sm-font-mono: ${monoValue};`);
    rules.push(":is(code,pre) { font-family: var(--font-mono); }");
  }
  for (const heading of ["body", "h1", "h2", "h3", "h4", "h5", "h6"]) {
    if (sizes[heading] !== undefined) {
      rules.push(
        `${heading} { font-size: ${length(sizes[heading], "typography.sizes." + heading)}; }`,
      );
    }
  }
  if (typography.line_height !== undefined) {
    const height = typography.line_height;
    if (typeof height !== "number" || !Number.isFinite(height) || height <= 0) {
      throw new Error("Design system typography.line_height must be a positive number.");
    }
    rules.push(`body { line-height: ${height}; }`);
  }
  if (colors.surface !== undefined) rules.push("body { background-color: var(--sorane-surface); }");
  if (colors.text !== undefined) rules.push("body { color: var(--text); }");
  if (colors.link !== undefined) rules.push("a { color: var(--link); }");
  if (colors.visited_link !== undefined) rules.push("a:visited { color: var(--sorane-visited); }");
  if (colors.primary !== undefined)
    rules.push(":focus-visible { outline-color: var(--focus-ring); }");
  for (const [key, selector, property] of [
    ["paragraph_after", "main p", "margin-block-end"],
    ["heading_before", "main :is(h1,h2,h3,h4,h5,h6)", "margin-block-start"],
    ["heading_after", "main :is(h1,h2,h3,h4,h5,h6)", "margin-block-end"],
  ] as const) {
    if (spacing[key] !== undefined) {
      rules.push(`${selector} { ${property}: ${length(spacing[key], "spacing." + key, true)}; }`);
    }
  }
  return [vars.length ? `:root { ${vars.join(" ")} }` : "", ...rules].filter(Boolean).join("\n");
}
