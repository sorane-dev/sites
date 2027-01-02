import type { SecurityConfig, SoraneConfig } from "../config/config.ts";
import { resolveSecurityConfig } from "../config/config.ts";
import type { ValidateFinding } from "./validate-site.ts";
import { validateEmergencyBannerUrls } from "./validate-unsafe-links.ts";

const KNOWN_BINARIES: Record<string, readonly string[]> = {
  mmdc: ["mmdc"],
  exiftool: ["exiftool"],
  c2patool: ["c2patool"],
  pandoc: ["pandoc"],
  vivliostyle: ["vivliostyle"],
  "sorane-render": ["sorane-render"],
  "sorane-typeset": ["sorane-typeset"],
  "sorane-gov-xml": ["sorane-xml", "sorane-gov-xml"],
};

function validateBinaryField(
  label: string,
  value: string | undefined,
  allowed: readonly string[],
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (
    /[\x00-\x1f\x7f]/.test(trimmed) ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..")
  ) {
    return `${label} must be a bare executable name, got ${value}`;
  }
  if (!allowed.includes(trimmed)) {
    return `${label} must be one of ${allowed.join(", ")}, got ${value}`;
  }
  return undefined;
}

export function assertBinaryAllowed(
  config: { readonly build: { readonly security?: SecurityConfig } },
  label: string,
  value: string | undefined,
  allowed: readonly string[],
): void {
  const security = resolveSecurityConfig(config);
  if (security.allow_custom_binaries) return;
  const err = validateBinaryField(label, value, allowed);
  if (err) throw new Error(err);
}

export function validateConfigSecurity(config: SoraneConfig): readonly ValidateFinding[] {
  const findings: ValidateFinding[] = [];
  const security = resolveSecurityConfig(config);

  for (const f of validateEmergencyBannerUrls(config.site)) {
    findings.push({ severity: "error", category: "link", message: f.message });
  }

  if (config.site.websub_hub !== undefined) {
    const raw = config.site.websub_hub;
    let validHub = false;
    if (typeof raw === "string" && !/[\r\n\x00-\x1f\x7f]/.test(raw)) {
      try {
        const u = new URL(raw);
        validHub = u.protocol === "https:" && !u.username && !u.password && Boolean(u.hostname);
      } catch {
        validHub = false;
      }
    }
    if (!validHub) {
      findings.push({
        severity: "error",
        category: "link",
        message: "site.websub_hub must be a valid https:// URL",
      });
    }
  }

  if (!security.allow_custom_binaries) {
    const rawGovXml = config.build.diagrams?.gov_xml;
    const govXmlBinary =
      rawGovXml && typeof rawGovXml === "object" && !Array.isArray(rawGovXml)
        ? rawGovXml.binary
        : undefined;
    const checks: Array<[string, string | undefined, readonly string[]]> = [
      ["build.diagrams.mermaid.mmdc", config.build.diagrams?.mermaid?.mmdc, KNOWN_BINARIES.mmdc!],
      ["build.diagrams.gov_xml.binary", govXmlBinary, KNOWN_BINARIES["sorane-gov-xml"]!],
      [
        "build.image_metadata.exiftool",
        config.build.image_metadata?.exiftool,
        KNOWN_BINARIES.exiftool!,
      ],
      ["build.c2pa.binary", config.build.c2pa?.binary, KNOWN_BINARIES.c2patool!],
    ];
    for (const [label, value, allowed] of checks) {
      const err = validateBinaryField(label, value, allowed);
      if (err) findings.push({ severity: "error", category: "okf", message: err });
    }
  }

  return findings;
}
