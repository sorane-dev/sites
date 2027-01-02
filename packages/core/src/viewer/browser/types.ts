// SPDX-License-Identifier: MIT

import type { ViewMatchSummary, XslAuditSummary } from "./strings.ts";

export interface ViewerIntegrityInfo {
  readonly verified: boolean;
  readonly schema: string;
  readonly manifestSha384: string;
  readonly wasmSha384: string;
  readonly wasmFile: string;
  readonly loaderUrl: string;
  readonly viewsSha384: string;
  readonly wasmModule: WebAssembly.Module;
}

export interface EmbeddedCertIdentity {
  readonly subject_cn?: string;
  readonly subject?: string;
  readonly issuer_cn?: string;
  readonly issuer?: string;
  readonly not_before?: string;
  readonly not_after?: string;
}

export interface EmbeddedCertInfo {
  readonly matching_key?: boolean;
  readonly identity?: EmbeddedCertIdentity;
}

export interface TimestampVerification {
  readonly check?: { readonly status?: string; readonly reason?: string };
  readonly generation_time_unix_seconds?: number;
  readonly earliest_unix_seconds?: number;
  readonly latest_unix_seconds?: number;
  readonly embedded_certificates?: readonly EmbeddedCertInfo[];
  readonly certificate_path?: { readonly status?: string };
}

export interface SignatureVerification {
  readonly id?: string;
  readonly signature_value?: { readonly status?: string; readonly reason?: string };
  readonly references?: readonly { readonly digest?: { readonly status?: string } }[];
  readonly xades_signer_certificate?: { readonly status?: string };
  readonly xades_ltv?: {
    readonly profile?: string;
    readonly certificate_values_count?: number;
    readonly crl_values_count?: number;
    readonly ocsp_values_count?: number;
    readonly archive_timestamps_count?: number;
  };
  readonly pades_ltv?: {
    readonly profile?: string;
    readonly dss_certs_count?: number;
    readonly dss_crls_count?: number;
    readonly dss_ocsps_count?: number;
    readonly dss_vri_count?: number;
  };
  readonly signer_trust?: string;
  readonly embedded_certificates?: readonly EmbeddedCertInfo[];
  readonly timestamps?: readonly TimestampVerification[];
}

export interface SecurityAuditFinding {
  readonly severity?: string;
  readonly code?: string;
  readonly message?: string;
  readonly location?: string;
  readonly snippet?: string;
}

export interface SecurityAuditReport {
  readonly safe?: boolean;
  readonly blocked_by_strict_parser?: boolean;
  readonly detected_encoding?: string;
  readonly findings?: readonly SecurityAuditFinding[];
}

export interface CdrAction {
  readonly rule_id?: string;
  readonly kind?: string;
  readonly detail?: string;
  readonly location?: string;
}

export interface CdrReport {
  readonly profile?: string;
  readonly stripped_count?: number;
  readonly rewritten_count?: number;
  readonly signature_invalidated?: boolean;
  readonly output_safe?: boolean;
  readonly input_sha256?: string;
  readonly output_sha256?: string;
  readonly actions?: readonly CdrAction[];
}

export interface CdrDisarmResult {
  readonly kind?: string;
  readonly extension?: string;
  readonly mime_type?: string;
  readonly output_base64?: string;
  readonly sarif_json?: string;
  readonly report?: CdrReport;
  readonly filename: string;
  readonly mimeType: string;
}

export interface FormDocEntry extends XslAuditSummary {
  readonly path?: string;
  readonly title?: string;
  readonly html?: string;
}

export interface PackageEntryInfo {
  readonly path: string;
  readonly kind_hint?: string;
  readonly size_bytes?: number;
}

export interface InspectedDoc {
  readonly kind?: string;
  readonly format_id?: string;
  readonly title?: string;
  readonly fields?: readonly unknown[];
  readonly sections?: readonly unknown[];
  readonly signatures?: readonly unknown[];
  readonly package_entries?: readonly PackageEntryInfo[];
}

export interface CurrentDocumentState {
  readonly name: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly isZip: boolean;
  readonly sha256: string | null;
  readonly inputSha384: string | null;
  readonly viewerIntegrity: {
    readonly schema: string;
    readonly manifest_sha384: string;
    readonly wasm_sha384: string;
    readonly wasm_file: string;
  } | null;
  readonly xslBytes?: Uint8Array<ArrayBuffer>;
  readonly xslName?: string;
  readonly doc: InspectedDoc;
  readonly html: string;
  readonly svg: string;
  readonly markdown: string;
  readonly jsonText: string;
  readonly formDocs: readonly FormDocEntry[];
  readonly matchInfo: ViewMatchSummary | null;
  readonly sigVerifications: readonly SignatureVerification[];
  readonly securityAudit: SecurityAuditReport | null;
  cdrReport: CdrReport | null;
  cdrResult: CdrDisarmResult | null;
}

export interface CustomViewDef {
  readonly id?: string;
  readonly [key: string]: unknown;
}

export interface ViewerState {
  bundledViews: CustomViewDef[];
  userViews: CustomViewDef[];
  activeTab: string;
  cdrProfile: string;
  viewerIntegrity: ViewerIntegrityInfo | null;
  current: CurrentDocumentState | null;
  selectedFormIndex: number;
}

export interface SoraneXmlRuntime {
  readonly initXml?: (opts: Record<string, unknown>) => Promise<unknown>;
  readonly initGovXml?: (opts: Record<string, unknown>) => Promise<unknown>;
  readonly validateViewJson: (raw: string) => Promise<string>;
  readonly listFormatsJson: (opts: Record<string, unknown>) => Promise<string>;
  readonly processDocumentJson?: (bytes: Uint8Array) => Promise<string>;
  readonly auditXmlSecurityJson?: (bytes: Uint8Array) => Promise<string>;
  readonly inspectXmlJson: (bytes: Uint8Array) => Promise<string>;
  readonly inspectXmlHtml: (bytes: Uint8Array) => Promise<string>;
  readonly inspectXmlMarkdown: (bytes: Uint8Array) => Promise<string>;
  readonly inspectXmlSvg: (bytes: Uint8Array) => Promise<string>;
  readonly inspectXmlPrintableHtml?: (bytes: Uint8Array) => Promise<string>;
  readonly inspectXmlWithViewsJson: (
    bytes: Uint8Array,
    views: readonly CustomViewDef[],
  ) => Promise<string>;
  readonly inspectXmlWithViewsHtml: (
    bytes: Uint8Array,
    views: readonly CustomViewDef[],
  ) => Promise<string>;
  readonly inspectXmlWithViewsMarkdown: (
    bytes: Uint8Array,
    views: readonly CustomViewDef[],
  ) => Promise<string>;
  readonly inspectXmlWithViewsPrintableHtml?: (
    bytes: Uint8Array,
    views: readonly CustomViewDef[],
  ) => Promise<string>;
  readonly matchViewsJson: (bytes: Uint8Array, views: readonly CustomViewDef[]) => Promise<string>;
  readonly verifyXmlSignaturesJson?: (bytes: Uint8Array) => Promise<string>;
  readonly renderPackageJson: (bytes: Uint8Array) => Promise<string>;
  readonly renderPackageWithViewsJson: (
    bytes: Uint8Array,
    views: readonly CustomViewDef[],
  ) => Promise<string>;
  readonly renderXmlWithXslJson: (bytes: Uint8Array, xslBytes: Uint8Array) => Promise<string>;
  readonly renderXmlWithXslWithViewsJson: (
    bytes: Uint8Array,
    xslBytes: Uint8Array,
    views: readonly CustomViewDef[],
  ) => Promise<string>;
  readonly disarmDocumentJson?: (
    bytes: Uint8Array,
    opts: Record<string, unknown>,
  ) => Promise<string>;
}
