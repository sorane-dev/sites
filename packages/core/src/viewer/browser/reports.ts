// SPDX-License-Identifier: MIT

import { baseStem, triggerDownload } from "./integrity.ts";
import type { ViewerStrings } from "./strings.ts";
import type {
  CdrReport,
  CurrentDocumentState,
  EmbeddedCertInfo,
  SecurityAuditFinding,
  SecurityAuditReport,
  SignatureVerification,
} from "./types.ts";

export function formatUnixIso(sec: unknown): string {
  if (typeof sec !== "number" || !Number.isFinite(sec)) return "";
  return new Date(sec * 1000).toISOString().replace(".000Z", "Z");
}

export function matchingCertSummary(certs: readonly EmbeddedCertInfo[] | undefined): string {
  if (!Array.isArray(certs) || certs.length === 0) return "";
  const cert = certs.find((c) => c?.matching_key) || certs[0];
  const id = cert?.identity;
  if (!id) return "";
  const subject = id.subject_cn || id.subject || "";
  const issuer = id.issuer_cn || id.issuer || "";
  const period = id.not_before && id.not_after ? `${id.not_before}..${id.not_after}` : "";
  return [subject ? `Cert=${subject}` : "", issuer ? `Issuer=${issuer}` : "", period]
    .filter(Boolean)
    .join(" / ");
}

export function summarizeSignatures(
  sigCount: number,
  verifications: readonly SignatureVerification[] | undefined,
  t: ViewerStrings,
): { readonly badgeClass: string; readonly badgeText: string; readonly statusNote: string } {
  if (sigCount === 0) {
    return { badgeClass: "sorane-gov-sig-none", badgeText: t.sigNone, statusNote: "" };
  }
  if (verifications && verifications.length > 0) {
    const timestamps = verifications.flatMap((v) => v?.timestamps ?? []);
    const hasMismatch = verifications.some(
      (v) =>
        v?.signature_value?.status === "mismatch" ||
        v?.xades_signer_certificate?.status === "mismatch" ||
        (v?.references ?? []).some((r) => r?.digest?.status === "mismatch") ||
        (v?.timestamps ?? []).some((ts) => ts?.check?.status === "mismatch"),
    );
    if (hasMismatch) {
      return {
        badgeClass: "sorane-gov-sig-mismatch",
        badgeText: t.sigMismatch(sigCount),
        statusNote: t.sigMismatch(sigCount),
      };
    }
    const allMatched =
      verifications.length === sigCount &&
      verifications.every((v) => {
        const refs = v?.references ?? [];
        const tsList = v?.timestamps ?? [];
        return (
          v?.signature_value?.status === "match" &&
          refs.length > 0 &&
          refs.every((r) => r?.digest?.status === "match") &&
          (!v?.xades_signer_certificate || v.xades_signer_certificate.status === "match") &&
          tsList.every((ts) => ts?.check?.status === "match")
        );
      });
    if (allMatched) {
      const label = t.sigVerified(sigCount, timestamps.length);
      return {
        badgeClass: "sorane-gov-sig-verified",
        badgeText: label,
        statusNote: label,
      };
    }
  }
  return {
    badgeClass: "sorane-gov-sig-present",
    badgeText: t.sigPresent(sigCount),
    statusNote: t.sigPresent(sigCount),
  };
}

export function summarizeSecurityAudit(
  audit: SecurityAuditReport | null | undefined,
  t: ViewerStrings,
): {
  readonly badgeClass: string;
  readonly badgeText: string;
  readonly findings: readonly SecurityAuditFinding[];
  readonly blocked: boolean;
} | null {
  if (!audit || typeof audit !== "object") return null;
  const findings = Array.isArray(audit.findings) ? audit.findings : [];
  if (audit.safe !== false && findings.length === 0) {
    return {
      badgeClass: "gxv-audit-clean",
      badgeText: t.auditClean,
      findings,
      blocked: Boolean(audit.blocked_by_strict_parser),
    };
  }
  // Align with soraneMark v0.13.1: static security audit findings are surfaced as caution
  // (`gxv-audit-warn`); red (`sorane-gov-sig-mismatch`) is reserved for authenticity/signature failure.
  return {
    badgeClass: "gxv-audit-warn",
    badgeText: t.auditFindings(findings.length),
    findings,
    blocked: Boolean(audit.blocked_by_strict_parser),
  };
}

export function buildSecurityAuditReport(
  audit: SecurityAuditReport | null | undefined,
  t: ViewerStrings,
): HTMLDivElement | null {
  const info = summarizeSecurityAudit(audit, t);
  if (!info || info.findings.length === 0 || !audit) return null;

  const report = document.createElement("div");
  report.className = "gxv-audit-report";
  report.dataset.gxvAuditReport = "true";
  if (info.blocked) {
    report.dataset.gxvAuditBlocked = "true";
  }

  const headRow = document.createElement("div");
  headRow.className = "gxv-audit-report-head";
  const heading = document.createElement("strong");
  heading.textContent = t.auditReportTitle;
  headRow.appendChild(heading);

  if (info.blocked) {
    const blockedBadge = document.createElement("span");
    blockedBadge.className = "gxv-audit-badge gxv-audit-warn";
    blockedBadge.textContent = t.auditBlocked;
    headRow.appendChild(blockedBadge);
  }

  const list = document.createElement("ul");
  list.className = "gxv-audit-report-list";
  for (const f of info.findings) {
    const li = document.createElement("li");
    li.className = "gxv-audit-finding";

    const sev = String(f?.severity || "medium").toLowerCase();
    const sevBadge = document.createElement("span");
    sevBadge.className = `gxv-audit-sev gxv-audit-sev-${sev.replace(/[^a-z0-9_-]/g, "")}`;
    sevBadge.textContent = sev.toUpperCase();

    const codeEl = document.createElement("code");
    codeEl.className = "gxv-audit-code";
    codeEl.textContent = String(f?.code || "finding");

    const msgEl = document.createElement("span");
    const loc = f?.location ? ` (${f.location})` : "";
    msgEl.textContent = ` ${String(f?.message || "")}${loc}`;

    li.append(sevBadge, " ", codeEl, msgEl);

    if (f?.snippet) {
      const snippetEl = document.createElement("pre");
      snippetEl.className = "gxv-audit-snippet";
      snippetEl.textContent = String(f.snippet).slice(0, 240);
      li.appendChild(snippetEl);
    }
    list.appendChild(li);
  }

  const note = document.createElement("p");
  note.className = "gxv-sig-report-note";
  const enc = audit.detected_encoding ? ` (${t.auditEncoding(audit.detected_encoding)})` : "";
  note.textContent = `${t.auditReportNote}${enc}`;

  report.append(headRow, list, note);
  return report;
}

export function summarizeCdrReport(
  report: CdrReport | null | undefined,
  t: ViewerStrings,
): {
  readonly badgeClass: string;
  readonly badgeText: string;
  readonly stripped: number;
  readonly rewritten: number;
  readonly invalidated: boolean;
} | null {
  if (!report || typeof report !== "object") return null;
  const stripped = Number(report.stripped_count ?? 0);
  const rewritten = Number(report.rewritten_count ?? 0);
  const invalidated = Boolean(report.signature_invalidated);
  if (stripped > 0 || rewritten > 0) {
    return {
      badgeClass:
        invalidated || report.output_safe === false ? "gxv-audit-warn" : "gxv-audit-clean",
      badgeText: t.cdrActions(stripped, rewritten, invalidated),
      stripped,
      rewritten,
      invalidated,
    };
  }
  return {
    badgeClass: report.output_safe === false ? "gxv-audit-warn" : "gxv-audit-clean",
    badgeText: t.cdrClean,
    stripped,
    rewritten,
    invalidated,
  };
}

export function buildCdrReportPanel(
  cur: CurrentDocumentState,
  defaultProfile: string,
  t: ViewerStrings,
): HTMLDivElement | null {
  const res = cur.cdrResult;
  const report = res?.report ?? cur.cdrReport;
  if (
    !res &&
    (!report || ((report.stripped_count ?? 0) === 0 && (report.rewritten_count ?? 0) === 0))
  ) {
    return null;
  }

  const panel = document.createElement("div");
  panel.className = "gxv-cdr-report";
  panel.dataset.gxvCdrReport = "true";

  const headRow = document.createElement("div");
  headRow.className = "gxv-audit-report-head";
  const heading = document.createElement("strong");
  heading.textContent = t.cdrReportTitle;
  headRow.appendChild(heading);

  if (res?.sarif_json) {
    const sarifJson = res.sarif_json;
    const sarifBtn = document.createElement("button");
    sarifBtn.type = "button";
    sarifBtn.className = "gxv-btn gxv-btn-sm";
    sarifBtn.dataset.gxvSarifBtn = "true";
    sarifBtn.textContent = t.btnSarif;
    sarifBtn.addEventListener("click", () => {
      triggerDownload(
        `${baseStem(cur.name)}.sarif.json`,
        sarifJson,
        "application/sarif+json;charset=utf-8",
      );
    });
    headRow.appendChild(sarifBtn);
  }
  panel.appendChild(headRow);

  if (report) {
    const metaLine = document.createElement("p");
    metaLine.className = "gxv-cdr-meta";
    const parts = [
      `profile=${report.profile || defaultProfile}`,
      `stripped=${report.stripped_count ?? 0}`,
      `rewritten=${report.rewritten_count ?? 0}`,
    ];
    if (report.input_sha256) parts.push(`in=${String(report.input_sha256).slice(0, 16)}…`);
    if (report.output_sha256) parts.push(`out=${String(report.output_sha256).slice(0, 16)}…`);
    metaLine.textContent = parts.join(" · ");
    panel.appendChild(metaLine);

    if (Array.isArray(report.actions) && report.actions.length > 0) {
      const list = document.createElement("ul");
      list.className = "gxv-audit-report-list";
      for (const act of report.actions) {
        const li = document.createElement("li");
        li.className = "gxv-audit-finding";
        const codeEl = document.createElement("code");
        codeEl.className = "gxv-audit-code";
        codeEl.textContent = String(act?.rule_id || act?.kind || "CDR");
        const loc = act?.location ? ` (${act.location})` : "";
        const msgEl = document.createElement("span");
        msgEl.textContent = ` ${String(act?.detail || "")}${loc}`;
        li.append(codeEl, msgEl);
        list.appendChild(li);
      }
      panel.appendChild(list);
    }

    if (report.signature_invalidated) {
      const warnNote = document.createElement("p");
      warnNote.className = "gxv-sig-report-note";
      warnNote.textContent = t.cdrSignatureInvalidated;
      panel.appendChild(warnNote);
    }
  }

  return panel;
}

export function buildSignatureVerificationPanel(
  sigVerifications: readonly SignatureVerification[],
  t: ViewerStrings,
): HTMLDivElement | null {
  if (!sigVerifications || sigVerifications.length === 0) return null;

  const sigReport = document.createElement("div");
  sigReport.className = "gxv-sig-report";
  sigReport.dataset.gxvSigReport = "true";
  const reportHeading = document.createElement("strong");
  reportHeading.textContent = t.sigReportTitle;
  const list = document.createElement("ul");
  list.className = "gxv-sig-report-list";

  sigVerifications.forEach((v, i) => {
    const li = document.createElement("li");
    const refs = v?.references ?? [];
    const matchedRefs = refs.filter((r) => r?.digest?.status === "match").length;
    const svStatus = v?.signature_value?.status || "unavailable";
    const svReason = v?.signature_value?.reason ? ` (${v.signature_value.reason})` : "";
    const trust = v?.signer_trust || "not_evaluated";
    const parts = [
      `${v?.id || `Signature #${i + 1}`}: SignatureValue=${svStatus}${svReason}`,
      `References=${matchedRefs}/${refs.length}`,
    ];
    if (v?.xades_signer_certificate?.status) {
      parts.push(`XAdES-Cert=${v.xades_signer_certificate.status}`);
    }
    if (v?.xades_ltv?.profile) {
      const ltv = v.xades_ltv;
      const ltvCounts = [
        ltv.certificate_values_count ? `Cert=${ltv.certificate_values_count}` : "",
        ltv.crl_values_count ? `CRL=${ltv.crl_values_count}` : "",
        ltv.ocsp_values_count ? `OCSP=${ltv.ocsp_values_count}` : "",
        ltv.archive_timestamps_count ? `ArchiveTS=${ltv.archive_timestamps_count}` : "",
      ].filter(Boolean);
      parts.push(
        ltvCounts.length > 0 ? `${ltv.profile} (${ltvCounts.join(", ")})` : String(ltv.profile),
      );
    }
    if (v?.pades_ltv?.profile) {
      const ltv = v.pades_ltv;
      const ltvCounts = [
        ltv.dss_certs_count ? `Cert=${ltv.dss_certs_count}` : "",
        ltv.dss_crls_count ? `CRL=${ltv.dss_crls_count}` : "",
        ltv.dss_ocsps_count ? `OCSP=${ltv.dss_ocsps_count}` : "",
        ltv.dss_vri_count ? `VRI=${ltv.dss_vri_count}` : "",
      ].filter(Boolean);
      parts.push(
        ltvCounts.length > 0
          ? `${ltv.profile} (/DSS ${ltvCounts.join(", ")})`
          : String(ltv.profile),
      );
    }
    parts.push(`signer_trust=${trust}`);
    const signerCert = matchingCertSummary(v?.embedded_certificates);
    if (signerCert) {
      parts.push(signerCert);
    }
    li.textContent = parts.join(" / ");
    list.appendChild(li);

    const timestamps = v?.timestamps ?? [];
    timestamps.forEach((ts, ti) => {
      const tsLi = document.createElement("li");
      const tsStatus = ts?.check?.status || "unavailable";
      const tsReason = ts?.check?.reason ? ` (${ts.check.reason})` : "";
      const tsParts = [`RFC 3161 Timestamp #${ti + 1}: ${tsStatus}${tsReason}`];
      const genIso = formatUnixIso(ts?.generation_time_unix_seconds);
      if (genIso) {
        const earliest = formatUnixIso(ts?.earliest_unix_seconds);
        const latest = formatUnixIso(ts?.latest_unix_seconds);
        const bounds =
          earliest && latest && earliest !== latest ? ` [${earliest}..${latest}]` : "";
        tsParts.push(`Time=${genIso}${bounds}`);
      }
      const tsaCert = matchingCertSummary(ts?.embedded_certificates);
      if (tsaCert) {
        tsParts.push(`TSA ${tsaCert}`);
      }
      if (ts?.certificate_path?.status) {
        tsParts.push(`tsa_trust=${ts.certificate_path.status}`);
      } else {
        tsParts.push("tsa_trust=not_evaluated");
      }
      tsLi.textContent = tsParts.join(" / ");
      list.appendChild(tsLi);
    });
  });

  const note = document.createElement("p");
  note.className = "gxv-sig-report-note";
  note.textContent = t.sigReportNote;
  sigReport.append(reportHeading, list, note);
  return sigReport;
}
