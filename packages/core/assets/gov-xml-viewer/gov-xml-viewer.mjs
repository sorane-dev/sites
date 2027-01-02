// SPDX-License-Identifier: MIT
// Generated from packages/core/src/viewer/browser/ via scripts/build-packages.ts

// src/viewer/browser/integrity.ts
var ZIP_EXT_RE = /\.zip$/i;
var SHA384_SRI_RE = /^sha384-[A-Za-z0-9+/]{64}$/;
function isZipBytes(bytes, filename = "") {
  if (bytes.length >= 4 && bytes[0] === 80 && bytes[1] === 75 && (bytes[2] === 3 || bytes[2] === 5)) {
    return true;
  }
  return ZIP_EXT_RE.test(filename);
}
function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}
function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
}
function baseStem(filename) {
  return (filename || "document").replace(/\.[^.]+$/, "") || "document";
}
function decodeBase64Bytes(base64) {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
function bytesToBase64Local(bytes) {
  let binary = "";
  const step = 32768;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}
async function computeSha384SriBrowser(bytes) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("SubtleCrypto is required for viewer SHA-384 verification");
  }
  const digest = new Uint8Array(await subtle.digest("SHA-384", bytes));
  return `sha384-${bytesToBase64Local(digest)}`;
}
function formatShortSri(sri) {
  if (typeof sri === "string" && sri.startsWith("sha384-") && sri.length > 20) {
    const body = sri.slice("sha384-".length);
    return `sha384-${body.slice(0, 8)}\u2026${body.slice(-6)}`;
  }
  return String(sri || "");
}
async function fetchVerifiedBytes(url, expectedSri, label) {
  if (typeof expectedSri !== "string" || !SHA384_SRI_RE.test(expectedSri)) {
    throw new Error(`Invalid expected SHA-384 SRI for ${label}`);
  }
  const res = await fetch(url, {
    integrity: expectedSri,
    credentials: "same-origin",
    redirect: "error"
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${label} (HTTP ${res.status})`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const actual = await computeSha384SriBrowser(bytes);
  if (actual !== expectedSri) {
    throw new Error(`SHA-384 mismatch for ${label} (expected ${expectedSri}, got ${actual})`);
  }
  return bytes;
}

// src/viewer/browser/reports.ts
function formatUnixIso(sec) {
  if (typeof sec !== "number" || !Number.isFinite(sec)) return "";
  return new Date(sec * 1e3).toISOString().replace(".000Z", "Z");
}
function matchingCertSummary(certs) {
  if (!Array.isArray(certs) || certs.length === 0) return "";
  const cert = certs.find((c) => c?.matching_key) || certs[0];
  const id = cert?.identity;
  if (!id) return "";
  const subject = id.subject_cn || id.subject || "";
  const issuer = id.issuer_cn || id.issuer || "";
  const period = id.not_before && id.not_after ? `${id.not_before}..${id.not_after}` : "";
  return [subject ? `Cert=${subject}` : "", issuer ? `Issuer=${issuer}` : "", period].filter(Boolean).join(" / ");
}
function summarizeSignatures(sigCount, verifications, t) {
  if (sigCount === 0) {
    return { badgeClass: "sorane-gov-sig-none", badgeText: t.sigNone, statusNote: "" };
  }
  if (verifications && verifications.length > 0) {
    const timestamps = verifications.flatMap((v) => v?.timestamps ?? []);
    const hasMismatch = verifications.some(
      (v) => v?.signature_value?.status === "mismatch" || v?.xades_signer_certificate?.status === "mismatch" || (v?.references ?? []).some((r) => r?.digest?.status === "mismatch") || (v?.timestamps ?? []).some((ts) => ts?.check?.status === "mismatch")
    );
    if (hasMismatch) {
      return {
        badgeClass: "sorane-gov-sig-mismatch",
        badgeText: t.sigMismatch(sigCount),
        statusNote: t.sigMismatch(sigCount)
      };
    }
    const allMatched = verifications.length === sigCount && verifications.every((v) => {
      const refs = v?.references ?? [];
      const tsList = v?.timestamps ?? [];
      return v?.signature_value?.status === "match" && refs.length > 0 && refs.every((r) => r?.digest?.status === "match") && (!v?.xades_signer_certificate || v.xades_signer_certificate.status === "match") && tsList.every((ts) => ts?.check?.status === "match");
    });
    if (allMatched) {
      const label = t.sigVerified(sigCount, timestamps.length);
      return {
        badgeClass: "sorane-gov-sig-verified",
        badgeText: label,
        statusNote: label
      };
    }
  }
  return {
    badgeClass: "sorane-gov-sig-present",
    badgeText: t.sigPresent(sigCount),
    statusNote: t.sigPresent(sigCount)
  };
}
function summarizeSecurityAudit(audit, t) {
  if (!audit || typeof audit !== "object") return null;
  const findings = Array.isArray(audit.findings) ? audit.findings : [];
  if (audit.safe !== false && findings.length === 0) {
    return {
      badgeClass: "gxv-audit-clean",
      badgeText: t.auditClean,
      findings,
      blocked: Boolean(audit.blocked_by_strict_parser)
    };
  }
  return {
    badgeClass: "gxv-audit-warn",
    badgeText: t.auditFindings(findings.length),
    findings,
    blocked: Boolean(audit.blocked_by_strict_parser)
  };
}
function buildSecurityAuditReport(audit, t) {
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
function summarizeCdrReport(report, t) {
  if (!report || typeof report !== "object") return null;
  const stripped = Number(report.stripped_count ?? 0);
  const rewritten = Number(report.rewritten_count ?? 0);
  const invalidated = Boolean(report.signature_invalidated);
  if (stripped > 0 || rewritten > 0) {
    return {
      badgeClass: invalidated || report.output_safe === false ? "gxv-audit-warn" : "gxv-audit-clean",
      badgeText: t.cdrActions(stripped, rewritten, invalidated),
      stripped,
      rewritten,
      invalidated
    };
  }
  return {
    badgeClass: report.output_safe === false ? "gxv-audit-warn" : "gxv-audit-clean",
    badgeText: t.cdrClean,
    stripped,
    rewritten,
    invalidated
  };
}
function buildCdrReportPanel(cur, defaultProfile, t) {
  const res = cur.cdrResult;
  const report = res?.report ?? cur.cdrReport;
  if (!res && (!report || (report.stripped_count ?? 0) === 0 && (report.rewritten_count ?? 0) === 0)) {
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
        "application/sarif+json;charset=utf-8"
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
      `rewritten=${report.rewritten_count ?? 0}`
    ];
    if (report.input_sha256) parts.push(`in=${String(report.input_sha256).slice(0, 16)}\u2026`);
    if (report.output_sha256) parts.push(`out=${String(report.output_sha256).slice(0, 16)}\u2026`);
    metaLine.textContent = parts.join(" \xB7 ");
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
function buildSignatureVerificationPanel(sigVerifications, t) {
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
      `References=${matchedRefs}/${refs.length}`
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
        ltv.archive_timestamps_count ? `ArchiveTS=${ltv.archive_timestamps_count}` : ""
      ].filter(Boolean);
      parts.push(
        ltvCounts.length > 0 ? `${ltv.profile} (${ltvCounts.join(", ")})` : String(ltv.profile)
      );
    }
    if (v?.pades_ltv?.profile) {
      const ltv = v.pades_ltv;
      const ltvCounts = [
        ltv.dss_certs_count ? `Cert=${ltv.dss_certs_count}` : "",
        ltv.dss_crls_count ? `CRL=${ltv.dss_crls_count}` : "",
        ltv.dss_ocsps_count ? `OCSP=${ltv.dss_ocsps_count}` : "",
        ltv.dss_vri_count ? `VRI=${ltv.dss_vri_count}` : ""
      ].filter(Boolean);
      parts.push(
        ltvCounts.length > 0 ? `${ltv.profile} (/DSS ${ltvCounts.join(", ")})` : String(ltv.profile)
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
        const bounds = earliest && latest && earliest !== latest ? ` [${earliest}..${latest}]` : "";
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

// src/viewer/browser/sanitize.ts
var VIEWER_SVG_NS = "http://www.w3.org/2000/svg";
var VIEWER_BLOCKED_HTML_TAGS = /* @__PURE__ */ new Set([
  "script",
  "iframe",
  "object",
  "embed",
  "base",
  "meta",
  "link",
  "style",
  "svg",
  "math",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "template",
  "audio",
  "video",
  "source",
  "marquee",
  "xmp",
  "noscript",
  "plaintext",
  "frameset",
  "frame",
  "applet",
  "portal",
  "fencedframe"
]);
var VIEWER_BLOCKED_SVG_TAGS = /* @__PURE__ */ new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "style",
  "animate",
  "animatetransform",
  "animatemotion",
  "animatecolor",
  "set",
  "tref",
  "mpath",
  "audio",
  "video",
  "handler",
  "discard",
  "feimage",
  "base",
  "meta",
  "link",
  "form",
  "template"
]);
var VIEWER_SVG_URL_PRESENTATION_ATTRS = /* @__PURE__ */ new Set([
  "fill",
  "stroke",
  "filter",
  "clip-path",
  "mask",
  "marker",
  "marker-start",
  "marker-mid",
  "marker-end",
  "cursor"
]);
function isSafeViewerUrl(raw, allowExternal = true) {
  const str = String(raw ?? "");
  if (/[\x00-\x1f\x7f]/.test(str)) return false;
  const cleaned = str.trim();
  if (!cleaned || cleaned.startsWith("#")) return true;
  if (!allowExternal) return false;
  if (cleaned.startsWith("//") || cleaned.startsWith("/\\") || cleaned.startsWith("\\")) {
    return false;
  }
  if (cleaned.startsWith("/") || cleaned.startsWith("./") || cleaned.startsWith("../")) {
    return true;
  }
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}
function isSameOriginViewerUrl(url) {
  const origin = globalThis.location?.origin;
  if (!origin || origin === "null") return true;
  try {
    return new URL(url, document.baseURI).origin === origin;
  } catch {
    return false;
  }
}
function isSafeSvgPresentationValue(value) {
  const raw = String(value ?? "");
  if (raw.includes("\\")) return false;
  let text = raw;
  let prev = "";
  while (text !== prev) {
    prev = text;
    text = text.replace(/\/\*[\s\S]*?\*\//g, "");
  }
  if (/\/\*|\*\/|@import\b|expression\s*\(|image-set\s*\(|(?<![a-z0-9_-])src\s*\(/i.test(text)) {
    return false;
  }
  if (!/url\s*\(/i.test(text)) return true;
  const urls = [...text.matchAll(/url\s*\(([^)]*)(\)?)/gi)];
  if (urls.length === 0) return false;
  for (const m of urls) {
    if (!m[2]) return false;
    const target = (m[1] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!/^#[A-Za-z0-9._:-]+$/.test(target)) return false;
  }
  return true;
}
var VIEWER_XML_NS = "http://www.w3.org/XML/1998/namespace";
function hasUnsafeSvgXmlConstruct(rawXml) {
  const text = String(rawXml ?? "");
  if (!text) return false;
  if (/^\s*\+(?:\/v[89+/]|AD[wxyz])/i.test(text)) return true;
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(text)) return true;
  if (/<\?xml-stylesheet\b/i.test(text)) return true;
  if (/https?:\/\/www\.w3\.org\/200[13]\/XInclude/i.test(text)) return true;
  return false;
}

// src/viewer/browser/dom-sanitize.ts
function toSafeFragment(rawHtml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  const walk = (node) => {
    for (const child of [...node.children]) {
      const tag = (child.localName ?? child.tagName).toLowerCase();
      if (VIEWER_BLOCKED_HTML_TAGS.has(tag)) {
        child.remove();
      } else {
        walk(child);
      }
    }
    if (node.attributes) {
      for (const attr of [...node.attributes]) {
        const local = (attr.localName ?? attr.name).toLowerCase();
        const full = attr.name.toLowerCase();
        if (local.startsWith("on") || full.startsWith("on") || full === "xml:base" || attr.namespaceURI === VIEWER_XML_NS && local === "base" || full === "xlink:actuate" || full === "xlink:show" || local === "srcdoc" || local === "style" || local === "srcset" || local === "ping" || local === "codebase" || local === "data" || local === "name" || local === "id") {
          node.removeAttributeNode(attr);
        } else if ((local === "href" || full === "xlink:href" || local === "src" || local === "action" || local === "formaction" || local === "poster" || local === "background") && !isSafeViewerUrl(attr.value, true)) {
          node.removeAttributeNode(attr);
        }
      }
    }
  };
  walk(doc.body);
  const frag = document.createDocumentFragment();
  while (doc.body.firstChild) {
    frag.appendChild(doc.body.firstChild);
  }
  return frag;
}
function toSafeSvgElement(rawSvg) {
  if (hasUnsafeSvgXmlConstruct(rawSvg)) {
    return null;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  if (doc.doctype || !svg || svg.namespaceURI !== VIEWER_SVG_NS || (svg.localName ?? svg.nodeName).toLowerCase() !== "svg" || doc.querySelector("parsererror")) {
    return null;
  }
  const walk = (node) => {
    const nodeTag = (node.localName ?? node.nodeName).toLowerCase();
    for (const child of [...node.children]) {
      const tag = (child.localName ?? child.nodeName).toLowerCase();
      if (child.namespaceURI !== VIEWER_SVG_NS || VIEWER_BLOCKED_SVG_TAGS.has(tag)) {
        child.remove();
      } else {
        walk(child);
      }
    }
    for (const attr of [...node.attributes]) {
      const local = (attr.localName ?? attr.name).toLowerCase();
      const full = attr.name.toLowerCase();
      if (local.startsWith("on") || full.startsWith("on") || full === "xml:base" || attr.namespaceURI === VIEWER_XML_NS && local === "base" || full === "xlink:actuate" || full === "xlink:show" || local === "style" || local === "srcdoc" || local === "srcset" || local === "name") {
        node.removeAttributeNode(attr);
      } else if (local === "href" || full === "xlink:href" || local === "src") {
        const allowExternal = nodeTag !== "use" && nodeTag !== "image";
        if (!isSafeViewerUrl(attr.value, allowExternal)) {
          node.removeAttributeNode(attr);
        }
      } else if (VIEWER_SVG_URL_PRESENTATION_ATTRS.has(local) && !isSafeSvgPresentationValue(attr.value)) {
        node.removeAttributeNode(attr);
      }
    }
  };
  walk(svg);
  return document.importNode(svg, true);
}

// src/viewer/browser/strings.ts
var STRINGS = {
  ja: {
    pasteSummary: "XML \u30C6\u30AD\u30B9\u30C8\u3092\u76F4\u63A5\u8CBC\u308A\u4ED8\u3051",
    pastePlaceholder: '<?xml version="1.0" encoding="UTF-8"?>...',
    pasteRun: "\u8CBC\u308A\u4ED8\u3051\u305F XML \u3092\u8868\u793A",
    viewsSummary: "\u30AB\u30B9\u30BF\u30E0 xml_view JSON\uFF08\u72EC\u81EA\u30D5\u30A9\u30FC\u30DE\u30C3\u30C8\u5B9A\u7FA9\uFF09",
    viewsHint: "xml_view v1/v2 \u5F62\u5F0F\u306E JSON \u3092\u8FFD\u52A0\u3059\u308B\u3068\u3001\u81EA\u6CBB\u4F53\u72EC\u81EA\u306E\u901A\u77E5 XML \u7B49\u3082\u69CB\u9020\u5316\u8868\u793A\u3067\u304D\u307E\u3059\u3002",
    viewsPlaceholder: '{"version": 2, "id": "custom-notice", ...}',
    viewsApply: "\u30D3\u30E5\u30FC\u5B9A\u7FA9\u3092\u691C\u8A3C\u3057\u3066\u8FFD\u52A0",
    viewsClear: "\u8FFD\u52A0\u30D3\u30E5\u30FC\u3092\u30AF\u30EA\u30A2",
    viewsBundled: "\u30B5\u30A4\u30C8\u540C\u68B1",
    viewsUser: "\u8FFD\u52A0\u6E08\u307F",
    formatsSummary: "\u5BFE\u5FDC\u30D5\u30A9\u30FC\u30DE\u30C3\u30C8\u4E00\u89A7\uFF08@sorane/xml\uFF09",
    formatsLoading: "\u5BFE\u5FDC\u30D5\u30A9\u30FC\u30DE\u30C3\u30C8\u3092\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026",
    colPriority: "\u512A\u5148\u5EA6",
    colId: "ID",
    colKind: "\u7A2E\u5225",
    colLabel: "\u30D5\u30A9\u30FC\u30DE\u30C3\u30C8\u540D",
    loadingWasm: "@sorane/xml WebAssembly \u3092\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026",
    readyWasm: "@sorane/xml WebAssembly \u6E96\u5099\u5B8C\u4E86\uFF08\u30ED\u30FC\u30AB\u30EB\u51E6\u7406\uFF09",
    parsing: "\u30ED\u30FC\u30AB\u30EB\u3067\u89E3\u6790\u4E2D\u2026",
    loadedSummary: (name, kind, sigSummary) => `${name} \u3092\u89E3\u6790\u3057\u307E\u3057\u305F\uFF08${kind}${sigSummary ? ` / ${sigSummary}` : ""}\uFF09`,
    sigNone: "XML\u7F72\u540D\u306A\u3057",
    sigPresent: (n) => `XML\u7F72\u540D ${n}\u4EF6\uFF08\u30E1\u30BF\u30C7\u30FC\u30BF\u691C\u51FA\u30FB\u4E00\u90E8\u672A\u691C\u8A3C\uFF09`,
    sigVerified: (n, tsCount) => tsCount > 0 ? `XML\u7F72\u540D ${n}\u4EF6\u30FB\u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7 ${tsCount}\u4EF6\uFF08\u6574\u5408\u6027OK\u30FB\u4FE1\u983C\u30C1\u30A7\u30FC\u30F3\u672A\u8A55\u4FA1\uFF09` : `XML\u7F72\u540D ${n}\u4EF6\uFF08\u6574\u5408\u6027OK\u30FB\u4FE1\u983C\u30C1\u30A7\u30FC\u30F3\u672A\u8A55\u4FA1\uFF09`,
    sigMismatch: (n) => `XML\u7F72\u540D ${n}\u4EF6\uFF08\u7F72\u540D\u307E\u305F\u306F\u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u4E0D\u4E00\u81F4\u3092\u691C\u51FA\uFF09`,
    sigReportTitle: "\u30AA\u30D5\u30E9\u30A4\u30F3 XMLDSig \u7F72\u540D\u30FBRFC 3161 \u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u691C\u8A3C",
    sigReportNote: "\u6697\u53F7\u5B66\u7684\u30C0\u30A4\u30B8\u30A7\u30B9\u30C8\u30FB\u7F72\u540D\u5024\u30FB\u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u30A4\u30F3\u30D7\u30EA\u30F3\u30C8\u306E\u6574\u5408\u6027\u306E\u307F\u691C\u8A3C\u3057\u3066\u3044\u307E\u3059\uFF08\u4FE1\u983C\u30A2\u30F3\u30AB\u30FC\u672A\u6307\u5B9A\u306E\u305F\u3081 signer_trust: not_evaluated\uFF09\u3002",
    auditClean: "\u30BB\u30AD\u30E5\u30EA\u30C6\u30A3\u76E3\u67FB: \u554F\u984C\u306A\u3057",
    auditFindings: (n) => `\u30BB\u30AD\u30E5\u30EA\u30C6\u30A3\u76E3\u67FB: ${n}\u4EF6\u306E\u30EA\u30B9\u30AF\u3092\u691C\u51FA`,
    auditBlocked: "\u53B3\u683C\u30D1\u30FC\u30B5\u306B\u3088\u308A\u30D6\u30ED\u30C3\u30AF",
    auditReportTitle: "\u30AA\u30D5\u30E9\u30A4\u30F3 XML \u9759\u7684\u30BB\u30AD\u30E5\u30EA\u30C6\u30A3\u76E3\u67FB\uFF08XXE / XInclude / XSLT / ZIP / XSW\uFF09",
    auditReportNote: "\u30D5\u30A1\u30A4\u30EB\u5185\u306E DOCTYPE/\u5916\u90E8\u30A8\u30F3\u30C6\u30A3\u30C6\u30A3\u30FBXInclude\u30FBXSLT \u5371\u967A\u95A2\u6570\u30FB\u30A8\u30F3\u30B3\u30FC\u30C7\u30A3\u30F3\u30B0\u30FBZIP \u7570\u5E38\u30FBXML \u7F72\u540D\u30E9\u30C3\u30D4\u30F3\u30B0\uFF08XSW\uFF09\u3092\u30ED\u30FC\u30AB\u30EB\u3067\u9759\u7684\u691C\u67FB\u3057\u307E\u3057\u305F\u3002",
    auditEncoding: (enc) => `\u691C\u51FA\u30A8\u30F3\u30B3\u30FC\u30C7\u30A3\u30F3\u30B0: ${enc}`,
    cdrClean: "CDR \u691C\u67FB\u6E08: \u9664\u53BB\u4E0D\u8981",
    cdrActions: (stripped, rewritten, invalidated) => `CDR \u7121\u5BB3\u5316\u53EF (\u9664\u53BB ${stripped} / \u66F8\u63DB ${rewritten}${invalidated ? "\u30FB\u7F72\u540D\u7121\u52B9\u5316\u3042\u308A" : ""})`,
    cdrReportTitle: "\u30AA\u30D5\u30E9\u30A4\u30F3 CDR \u7121\u5BB3\u5316\u30EC\u30DD\u30FC\u30C8\uFF08Content Disarm & Reconstruction\uFF09",
    cdrProfileLabel: "CDR \u30D7\u30ED\u30D5\u30A1\u30A4\u30EB",
    cdrSignatureInvalidated: "\u6CE8\u610F: \u7121\u5BB3\u5316\u306B\u4F34\u3044\u5143\u306E XML \u96FB\u5B50\u7F72\u540D\u306F\u7121\u52B9\u5316\u3055\u308C\u307E\u3059\u3002",
    btnDisarm: "\u7121\u5BB3\u5316 (CDR) \u4FDD\u5B58",
    btnSarif: "SARIF \u4FDD\u5B58",
    disarmSaved: (filename, stripped, rewritten) => `CDR \u7121\u5BB3\u5316\u6E08\u307F\u30D5\u30A1\u30A4\u30EB\u3092\u4FDD\u5B58\u3057\u307E\u3057\u305F: ${filename}\uFF08\u9664\u53BB ${stripped} / \u66F8\u63DB ${rewritten}\uFF09`,
    tabStructured: "\u69CB\u9020\u5316\u30D3\u30E5\u30FC",
    tabForm: "\u69D8\u5F0F\u30D7\u30EC\u30D3\u30E5\u30FC (XSLT)",
    tabSvg: "\u30B5\u30DE\u30EA\u30FC / \u5730\u56F3 SVG",
    tabMarkdown: "Markdown",
    tabJson: "JSON IR",
    tabSource: "\u539F\u6587 / \u5185\u5BB9",
    btnPrint: "\u5370\u5237",
    btnPrintableHtml: "\u5370\u5237\u7528 HTML",
    btnCopy: "\u30B3\u30D4\u30FC",
    btnCopied: "\u30B3\u30D4\u30FC\u3057\u307E\u3057\u305F",
    btnDownload: "\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9",
    btnClear: "\u30AF\u30EA\u30A2",
    btnDownloadFormHtml: "\u69D8\u5F0F HTML \u3092\u4FDD\u5B58",
    xslAttachPrompt: "\u3053\u306E XML \u306B\u5BFE\u5FDC\u3059\u308B XSL \u30B9\u30BF\u30A4\u30EB\u30B7\u30FC\u30C8\uFF08.xsl\uFF09\u3092\u9078\u629E\u3059\u308B\u3068\u3001\u7D14 Rust XSLT 1.0 \u30A8\u30F3\u30B8\u30F3\u3067\u69D8\u5F0F\u30D7\u30EC\u30D3\u30E5\u30FC\u3092\u751F\u6210\u3067\u304D\u307E\u3059\u3002",
    xslPickBtn: "XSL \u30D5\u30A1\u30A4\u30EB\u3092\u9078\u629E",
    xslAudit: (s) => `\u30B5\u30CB\u30BF\u30A4\u30BA\u6E08\u307F iframe (sandbox="") / \u9664\u5916\u8981\u7D20: ${s.stripped_elements ?? 0} / \u9664\u5916\u5C5E\u6027: ${s.stripped_attributes ?? 0}${s.quirks_mode ? " / Quirks Mode \u4FDD\u6301" : ""}`,
    officeTitle: (name) => `${name} \u306F Office / \u6587\u66F8\u5F62\u5F0F\u306E\u30D5\u30A1\u30A4\u30EB\u3067\u3059\u3002`,
    officeBody: "\u516C\u6587\u66F8 XML \u30D3\u30E5\u30FC\u30A2\u306F XML / e-Gov ZIP \u5C02\u7528\u3067\u3059\u3002DOCX\u30FBXLSX\u30FBPPTX\u30FB\u4E00\u592A\u90CE (JTD)\u30FBVisio (VSDX) \u7B49\u306E\u95B2\u89A7\u30FB\u7DE8\u96C6\u306F soraneDocs \u3092\u3054\u5229\u7528\u304F\u3060\u3055\u3044\u3002",
    officeOpen: "soraneDocs \u3067\u958B\u304F",
    pdfTitle: (name) => `${name} \u306F PDF \u30D5\u30A1\u30A4\u30EB\u3067\u3059\u3002`,
    pdfBody: "PDF\uFF08PAdES \u7F72\u540D\u30FBRFC 3161 \u30BF\u30A4\u30E0\u30B9\u30BF\u30F3\u30D7\u30FB\u516C\u7684\u30C8\u30E9\u30B9\u30C8\u30A2\u30F3\u30AB\u30FC\u691C\u8A3C\uFF09\u304A\u3088\u3073 ZIP \u5185 PDF \u306E\u7F72\u540D\u691C\u8A3C\u306B\u306F\u3001\u5358\u4F53\u30AA\u30D5\u30E9\u30A4\u30F3\u7248\u300C\u516C\u6587\u66F8\u30D3\u30E5\u30FC\u30A2\u300D\u3092\u3054\u5229\u7528\u304F\u3060\u3055\u3044\u3002",
    pdfOpen: "\u5358\u4F53\u30AA\u30D5\u30E9\u30A4\u30F3\u30D3\u30E5\u30FC\u30A2\u3092\u958B\u304F",
    viewValidated: (count, ids) => `\u30AB\u30B9\u30BF\u30E0\u30D3\u30E5\u30FC ${count}\u4EF6\u3092\u767B\u9332\u3057\u307E\u3057\u305F: ${ids.join(", ")}`,
    viewMatched: (m) => {
      if (m.status === "unique") return `\u4E00\u81F4\u3057\u305F\u30AB\u30B9\u30BF\u30E0\u30D3\u30E5\u30FC: ${m.id}`;
      if (m.status === "multiple") return `\u8907\u6570\u306E\u30AB\u30B9\u30BF\u30E0\u30D3\u30E5\u30FC\u304C\u4E00\u81F4: ${(m.ids || []).join(", ")}`;
      return "";
    },
    zipSourceNote: (n) => `ZIP \u30D1\u30C3\u30B1\u30FC\u30B8\uFF08${n} \u30A8\u30F3\u30C8\u30EA\uFF09\u3002\u5404\u30D5\u30A1\u30A4\u30EB\u306F\u69CB\u9020\u5316\u30D3\u30E5\u30FC\u304A\u3088\u3073\u69D8\u5F0F\u30D7\u30EC\u30D3\u30E5\u30FC\u3067\u78BA\u8A8D\u3067\u304D\u307E\u3059\u3002`,
    sourceTruncated: "\n\n... (\u8868\u793A\u4E0A\u9650 256 KiB \u3092\u8D85\u3048\u305F\u305F\u3081\u7701\u7565\u3057\u307E\u3057\u305F)",
    emptyPaste: "XML \u30C6\u30AD\u30B9\u30C8\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
    emptyView: "xml_view JSON \u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
    errorPrefix: "\u30A8\u30E9\u30FC: ",
    verifyingIntegrity: "\u30D3\u30E5\u30FC\u30A2\u306E SHA-384 \u6574\u5408\u6027\u3092\u691C\u8A3C\u4E2D\u2026",
    integrityBadgePending: "\u771F\u6B63\u6027\u691C\u8A3C\u5F85\u6A5F\u4E2D",
    integrityBadgeVerified: (fp) => `\u30D3\u30E5\u30FC\u30A2\u691C\u8A3C\u6E08 (${fp})`,
    integrityBadgeFailed: "\u30D3\u30E5\u30FC\u30A2\u6574\u5408\u6027\u691C\u8A3C\u30A8\u30E9\u30FC\uFF08\u5B9F\u884C\u505C\u6B62\uFF09",
    integrityHelpLabel: "\u771F\u6B63\u6027\u306E\u4ED5\u7D44\u307F",
    integrityFailedTitle: "\u30D3\u30E5\u30FC\u30A2\u306E\u6574\u5408\u6027\u691C\u8A3C\u306B\u5931\u6557\u3057\u305F\u305F\u3081\u51E6\u7406\u3092\u505C\u6B62\u3057\u307E\u3057\u305F",
    integrityFailedBody: (detail) => `\u914D\u4FE1\u3055\u308C\u305F WebAssembly \u307E\u305F\u306F\u30B9\u30AF\u30EA\u30D7\u30C8\u304C\u30D3\u30EB\u30C9\u6642\u306E SHA-384 \u30DE\u30CB\u30D5\u30A7\u30B9\u30C8\u3068\u4E00\u81F4\u3057\u307E\u305B\u3093\u3002\u6A5F\u5BC6\u6587\u66F8\u306E\u4FDD\u8B77\u306E\u305F\u3081 Blob \u306E\u89E3\u6790\u3092\u906E\u65AD\u3057\u307E\u3057\u305F\uFF08\u8A73\u7D30: ${detail}\uFF09\u3002`,
    integrityWasmLabel: "WASM SHA-384",
    integrityManifestLabel: "\u30DE\u30CB\u30D5\u30A7\u30B9\u30C8 SHA-384",
    integrityInputLabel: "\u5165\u529B Blob SHA-384"
  },
  en: {
    pasteSummary: "Paste XML text directly",
    pastePlaceholder: '<?xml version="1.0" encoding="UTF-8"?>...',
    pasteRun: "Inspect pasted XML",
    viewsSummary: "Custom xml_view JSON definitions",
    viewsHint: "Add declarative xml_view v1/v2 JSON definitions to format custom municipal or domain XML.",
    viewsPlaceholder: '{"version": 2, "id": "custom-notice", ...}',
    viewsApply: "Validate & add view",
    viewsClear: "Clear added views",
    viewsBundled: "Site bundled",
    viewsUser: "Added",
    formatsSummary: "Supported formats (@sorane/xml)",
    formatsLoading: "Loading supported formats\u2026",
    colPriority: "Priority",
    colId: "ID",
    colKind: "Kind",
    colLabel: "Format",
    loadingWasm: "Loading @sorane/xml WebAssembly\u2026",
    readyWasm: "@sorane/xml WebAssembly ready (local processing)",
    parsing: "Inspecting locally\u2026",
    loadedSummary: (name, kind, sigSummary) => `Inspected ${name} (${kind}${sigSummary ? ` / ${sigSummary}` : ""})`,
    sigNone: "No XML signature",
    sigPresent: (n) => `${n} XML signature(s) (unverified / unsupported)`,
    sigVerified: (n, tsCount) => tsCount > 0 ? `${n} XML signature(s) \xB7 ${tsCount} timestamp(s) (integrity OK, trust not evaluated)` : `${n} XML signature(s) (integrity OK, trust not evaluated)`,
    sigMismatch: (n) => `${n} XML signature(s) (signature or timestamp mismatch detected)`,
    sigReportTitle: "Offline XMLDSig & RFC 3161 timestamp verification",
    sigReportNote: "Verifies cryptographic digest, signature value, and RFC 3161 timestamp imprint integrity locally without evaluating CA trust chains (signer_trust: not_evaluated).",
    auditClean: "Security audit: clean",
    auditFindings: (n) => `Security audit: ${n} finding(s)`,
    auditBlocked: "Blocked by strict parser",
    auditReportTitle: "Offline XML static security audit (XXE / XInclude / XSLT / ZIP / XSW)",
    auditReportNote: "Statically scans the input locally for DOCTYPE/external entities, XInclude, dangerous XSLT calls, encoding tricks, ZIP anomalies, and XML Signature Wrapping (XSW).",
    auditEncoding: (enc) => `Detected encoding: ${enc}`,
    cdrClean: "CDR check: clean",
    cdrActions: (stripped, rewritten, invalidated) => `CDR ready (stripped ${stripped} / rewritten ${rewritten}${invalidated ? " \xB7 signature invalidated" : ""})`,
    cdrReportTitle: "Offline CDR Disarm Report (Content Disarm & Reconstruction)",
    cdrProfileLabel: "CDR profile",
    cdrSignatureInvalidated: "Note: Disarming invalidates the original XML digital signature.",
    btnDisarm: "Save Disarmed (CDR)",
    btnSarif: "Save SARIF",
    disarmSaved: (filename, stripped, rewritten) => `Saved CDR disarmed file: ${filename} (stripped ${stripped} / rewritten ${rewritten})`,
    tabStructured: "Structured",
    tabForm: "Form (XSLT)",
    tabSvg: "Summary / Map SVG",
    tabMarkdown: "Markdown",
    tabJson: "JSON IR",
    tabSource: "Source",
    btnPrint: "Print",
    btnPrintableHtml: "Printable HTML",
    btnCopy: "Copy",
    btnCopied: "Copied",
    btnDownload: "Download",
    btnClear: "Clear",
    btnDownloadFormHtml: "Save form HTML",
    xslAttachPrompt: "Choose a matching .xsl stylesheet to render an isolated XSLT 1.0 form preview locally.",
    xslPickBtn: "Choose XSL file",
    xslAudit: (s) => `Sanitized iframe (sandbox="") \xB7 stripped elements: ${s.stripped_elements ?? 0} \xB7 stripped attrs: ${s.stripped_attributes ?? 0}${s.quirks_mode ? " \xB7 Quirks Mode preserved" : ""}`,
    officeTitle: (name) => `${name} is an Office / desktop document format.`,
    officeBody: "This viewer handles official XML and e-Gov ZIP packages locally. To view or edit DOCX, XLSX, PPTX, JTD, or VSDX files, open them in soraneDocs.",
    officeOpen: "Open soraneDocs",
    pdfTitle: (name) => `${name} is a PDF file.`,
    pdfBody: "For PDF (PAdES signature, RFC 3161 timestamp, and official trust-anchor verification) and ZIP-embedded PDF verification, open the standalone offline viewer.",
    pdfOpen: "Open standalone offline viewer",
    viewValidated: (count, ids) => `Registered ${count} custom view(s): ${ids.join(", ")}`,
    viewMatched: (m) => {
      if (m.status === "unique") return `Matched custom view: ${m.id}`;
      if (m.status === "multiple")
        return `Multiple custom views matched: ${(m.ids || []).join(", ")}`;
      return "";
    },
    zipSourceNote: (n) => `ZIP package (${n} entries). Inspect contents in Structured and Form (XSLT) tabs.`,
    sourceTruncated: "\n\n... (truncated at 256 KiB display limit)",
    emptyPaste: "Please paste XML text first.",
    emptyView: "Please enter xml_view JSON first.",
    errorPrefix: "Error: ",
    verifyingIntegrity: "Verifying viewer SHA-384 integrity\u2026",
    integrityBadgePending: "Authenticity pending",
    integrityBadgeVerified: (fp) => `Viewer verified (${fp})`,
    integrityBadgeFailed: "Viewer integrity check failed (locked)",
    integrityHelpLabel: "How authenticity works",
    integrityFailedTitle: "Viewer integrity verification failed \u2014 processing blocked",
    integrityFailedBody: (detail) => `A served WebAssembly binary or script did not match the build-time SHA-384 manifest. Blob inspection has been blocked to protect sensitive documents (${detail}).`,
    integrityWasmLabel: "WASM SHA-384",
    integrityManifestLabel: "Manifest SHA-384",
    integrityInputLabel: "Input Blob SHA-384"
  }
};

// src/viewer/browser/webmcp.ts
function registerViewerWebMcpTools(opts) {
  const globals = globalThis;
  if (globals.__soraneGovXmlViewerWebMcpBound) return;
  globals.__soraneGovXmlViewerWebMcpBound = true;
  const { root, state, disarmCurrentDocument, renderWorkspace } = opts;
  const tools = [
    {
      name: "gov_xml_get_document_summary",
      description: "Return metadata, format kind, title, SHA-256, and field/section counts for the XML/SVG/ZIP document loaded locally in gov-xml-viewer.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const cur = state.current;
        if (!cur) return { ok: false, error: "No document is currently loaded." };
        return {
          ok: true,
          file_name: cur.name,
          sha256: cur.sha256 ?? null,
          kind: cur.doc?.kind ?? null,
          format_id: cur.doc?.format_id ?? null,
          title: cur.doc?.title ?? cur.name,
          field_count: Array.isArray(cur.doc?.fields) ? cur.doc.fields.length : 0,
          section_count: Array.isArray(cur.doc?.sections) ? cur.doc.sections.length : 0,
          signature_count: Array.isArray(cur.doc?.signatures) ? cur.doc.signatures.length : 0,
          package_entry_count: Array.isArray(cur.doc?.package_entries) ? cur.doc.package_entries.length : 0,
          cdr_report: cur.cdrReport ?? null
        };
      }
    },
    {
      name: "gov_xml_get_security_audit",
      description: "Return the offline XXE, XInclude, XSLT, encoding, ZIP, and XSW static security audit report for the loaded document.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const cur = state.current;
        if (!cur) return { ok: false, error: "No document is currently loaded." };
        return {
          ok: true,
          file_name: cur.name,
          sha256: cur.sha256 ?? null,
          security_audit: cur.securityAudit ?? null
        };
      }
    },
    {
      name: "gov_xml_get_signature_verification",
      description: "Return the offline XMLDSig and RFC 3161 timestamp verification report for the loaded document.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const cur = state.current;
        if (!cur) return { ok: false, error: "No document is currently loaded." };
        return {
          ok: true,
          file_name: cur.name,
          sha256: cur.sha256 ?? null,
          signatures: cur.sigVerifications ?? []
        };
      }
    },
    {
      name: "gov_xml_disarm_current_document",
      description: "Run local Content Disarm & Reconstruction (CDR) on the loaded XML, SVG, or ZIP document and return the before/after SHA-256 report.",
      inputSchema: {
        type: "object",
        properties: {
          profile: {
            type: "string",
            enum: ["gov_document", "strict", "ai_ingest"],
            description: "CDR policy profile (default: gov_document)."
          },
          include_output_base64: {
            type: "boolean",
            description: "Include Base64-encoded disarmed bytes in the tool response (default: false)."
          }
        },
        additionalProperties: false
      },
      annotations: { readOnlyHint: false },
      execute: async (args = {}) => {
        const allowedProfiles = /* @__PURE__ */ new Set(["gov_document", "strict", "ai_ingest"]);
        const requestedProfile = args.profile === void 0 ? state.cdrProfile : args.profile;
        if (typeof requestedProfile !== "string" || !allowedProfiles.has(requestedProfile)) {
          return { ok: false, error: "Invalid CDR profile" };
        }
        try {
          const disarmed = await disarmCurrentDocument(requestedProfile);
          renderWorkspace();
          const response = {
            ok: true,
            filename: disarmed.filename,
            kind: disarmed.kind,
            mime_type: disarmed.mimeType,
            extension: disarmed.extension,
            report: disarmed.report ?? null
          };
          if (args.include_output_base64 === true && root.dataset.webmcpAllowExport === "true" && typeof disarmed.output_base64 === "string") {
            response.output_base64 = disarmed.output_base64;
          }
          return response;
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : String(err)
          };
        }
      }
    }
  ];
  const toolMap = new Map(tools.map((tool) => [tool.name, tool]));
  let webMcpRegistered = false;
  try {
    const docWithMc = document;
    const navWithMc = navigator;
    const modelContext = docWithMc?.modelContext ?? navWithMc?.modelContext;
    if (modelContext && typeof modelContext.registerTool === "function") {
      for (const tool of tools) {
        modelContext.registerTool(tool);
      }
      webMcpRegistered = true;
    }
  } catch {
    webMcpRegistered = false;
  }
  globals.soraneGovXmlViewerTools = {
    webMcpRegistered,
    listTools: () => tools.map(({ name, description, inputSchema, annotations }) => ({
      name,
      description,
      inputSchema,
      annotations
    })),
    invokeTool: async (name, args = {}) => {
      const tool = toolMap.get(name);
      if (!tool) throw new Error(`Unknown gov-xml viewer tool: ${name}`);
      return tool.execute(args);
    },
    getStateSnapshot: () => ({
      loaded: Boolean(state.current),
      fileName: state.current?.name ?? null,
      sha256: state.current?.sha256 ?? null,
      hasCdrReport: Boolean(state.current?.cdrReport),
      hasCdrResult: Boolean(state.current?.cdrResult),
      webMcpRegistered
    })
  };
}

// src/viewer/browser/mount.ts
var OFFICE_EXT_RE = /\.(docx|xlsx|pptx|jtd|vsdx|wpd|odt|ods|odp)$/i;
var PDF_EXT_RE = /\.pdf$/i;
var XSL_EXT_RE = /\.xsl(t)?$/i;
var JSON_EXT_RE = /\.json$/i;
var MAX_SOURCE_PREVIEW_CHARS = 256 * 1024;
async function mountViewer(root) {
  const lang = root.dataset.lang === "en" ? "en" : "ja";
  const t = STRINGS[lang];
  const loaderUrl = new URL(
    root.dataset.loaderUrl || "./assets/gov-xml-viewer/wasm/loader.mjs",
    document.baseURI
  ).href;
  const viewsUrl = root.dataset.viewsUrl ? new URL(root.dataset.viewsUrl, document.baseURI).href : "";
  const docsUrl = root.dataset.docsUrl || "";
  const standaloneViewerUrl = root.dataset.standaloneViewerUrl || "";
  const manifestUrl = root.dataset.manifestUrl ? new URL(root.dataset.manifestUrl, document.baseURI).href : "";
  const manifestIntegrity = root.dataset.manifestIntegrity || "";
  const authenticityHelpUrl = root.dataset.authenticityHelpUrl || "";
  const dropzone = root.querySelector("[data-gxv-dropzone]");
  const fileInput = root.querySelector("[data-gxv-file-input]");
  const drawersHost = root.querySelector("[data-gxv-drawers]");
  const statusEl = root.querySelector("[data-gxv-status]");
  const noticeEl = root.querySelector("[data-gxv-notice]");
  const workspaceEl = root.querySelector("[data-gxv-workspace]");
  const integrityBadgeEl = root.querySelector("[data-gxv-integrity-badge]");
  if (!dropzone || !fileInput || !drawersHost || !statusEl || !noticeEl || !workspaceEl) {
    return;
  }
  let apiPromise = null;
  let integrityPromise = null;
  let integrityLocked = false;
  const state = {
    bundledViews: [],
    userViews: [],
    activeTab: "structured",
    cdrProfile: "gov_document",
    viewerIntegrity: null,
    current: null,
    selectedFormIndex: 0
  };
  function setStatus(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", isError);
  }
  function updateIntegrityBadge(mode, detailText = "", titleText = "") {
    if (!integrityBadgeEl) return;
    integrityBadgeEl.classList.remove("is-verified", "is-error");
    if (mode === "verified") {
      integrityBadgeEl.classList.add("is-verified");
    } else if (mode === "error") {
      integrityBadgeEl.classList.add("is-error");
    }
    integrityBadgeEl.textContent = detailText;
    if (titleText) integrityBadgeEl.title = titleText;
  }
  function showNotice(titleText, bodyText, linkHref, linkLabel) {
    noticeEl.textContent = "";
    const p1 = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = titleText;
    p1.appendChild(strong);
    const p2 = document.createElement("p");
    p2.textContent = bodyText;
    noticeEl.append(p1, p2);
    if (linkHref && linkLabel && isSafeViewerUrl(linkHref, true)) {
      const p3 = document.createElement("p");
      const a = document.createElement("a");
      a.className = "gxv-btn gxv-btn-primary gxv-btn-sm";
      a.href = linkHref;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = linkLabel;
      p3.appendChild(a);
      noticeEl.appendChild(p3);
    }
    noticeEl.hidden = false;
  }
  function hideNotice() {
    noticeEl.hidden = true;
    noticeEl.textContent = "";
  }
  function lockViewerOnIntegrityFailure(detail) {
    integrityLocked = true;
    dropzone.classList.add("is-locked");
    fileInput.disabled = true;
    updateIntegrityBadge("error", t.integrityBadgeFailed, detail);
    showNotice(
      t.integrityFailedTitle,
      t.integrityFailedBody(detail),
      authenticityHelpUrl || void 0,
      authenticityHelpUrl ? t.integrityHelpLabel : void 0
    );
  }
  function activeViews() {
    return [...state.bundledViews, ...state.userViews];
  }
  async function verifyViewerIntegrity() {
    if (!manifestUrl || !manifestIntegrity) return null;
    if (!integrityPromise) {
      integrityPromise = (async () => {
        setStatus(t.verifyingIntegrity);
        if (!isSameOriginViewerUrl(manifestUrl)) {
          throw new Error("viewer-manifest.json must be same-origin");
        }
        const manifestBytes = await fetchVerifiedBytes(
          manifestUrl,
          manifestIntegrity,
          "viewer-manifest.json"
        );
        const manifest = JSON.parse(new TextDecoder("utf-8").decode(manifestBytes));
        if (!manifest || manifest.schema !== "sorane-viewer-manifest/1" || !manifest.files) {
          throw new Error("Invalid viewer-manifest.json schema");
        }
        const assetBaseUrl = new URL("./", manifestUrl);
        const files = manifest.files;
        const loaderEntry = files["wasm/loader.mjs"];
        if (!loaderEntry?.sha384) {
          throw new Error("viewer-manifest.json is missing wasm/loader.mjs integrity");
        }
        const jsRel = files["wasm/full/sorane_xml.js"] ? "wasm/full/sorane_xml.js" : "wasm/full/sorane_gov_xml.js";
        const wasmRel = manifest.wasm_file || (files["wasm/full/sorane_xml_bg.wasm"] ? "wasm/full/sorane_xml_bg.wasm" : "wasm/full/sorane_gov_xml_bg.wasm");
        const jsEntry = files[jsRel];
        const wasmEntry = files[wasmRel];
        if (!jsEntry?.sha384 || !wasmEntry?.sha384) {
          throw new Error("viewer-manifest.json is missing @sorane/xml runtime integrity entries");
        }
        const expectedLoaderUrl = new URL("wasm/loader.mjs", assetBaseUrl).href;
        const [, , wasmBytes] = await Promise.all([
          fetchVerifiedBytes(expectedLoaderUrl, loaderEntry.sha384, "wasm/loader.mjs"),
          fetchVerifiedBytes(new URL(jsRel, assetBaseUrl).href, jsEntry.sha384, jsRel),
          fetchVerifiedBytes(new URL(wasmRel, assetBaseUrl).href, wasmEntry.sha384, wasmRel)
        ]);
        const wasmModule = await WebAssembly.compile(wasmBytes);
        const info = {
          verified: true,
          schema: manifest.schema,
          manifestSha384: manifestIntegrity,
          wasmSha384: wasmEntry.sha384,
          wasmFile: wasmRel,
          loaderUrl: expectedLoaderUrl,
          viewsSha384: files["views.json"]?.sha384 || "",
          wasmModule
        };
        state.viewerIntegrity = info;
        updateIntegrityBadge(
          "verified",
          t.integrityBadgeVerified(formatShortSri(info.wasmSha384)),
          `${t.integrityWasmLabel}: ${info.wasmSha384}
${t.integrityManifestLabel}: ${info.manifestSha384}`
        );
        return info;
      })().catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        lockViewerOnIntegrityFailure(msg);
        throw err;
      });
    }
    return integrityPromise;
  }
  async function ensureApi() {
    if (integrityLocked) {
      throw new Error(t.integrityBadgeFailed);
    }
    if (!apiPromise) {
      setStatus(t.loadingWasm);
      apiPromise = (async () => {
        const verified = await verifyViewerIntegrity();
        if (!isSameOriginViewerUrl(loaderUrl)) {
          throw new Error("Viewer loaderUrl must be same-origin");
        }
        if (verified && loaderUrl !== verified.loaderUrl) {
          throw new Error(
            "Viewer loaderUrl does not match verified viewer-manifest.json asset base"
          );
        }
        const mod = await import(loaderUrl);
        const initFn = mod.initXml ?? mod.initGovXml;
        if (typeof initFn !== "function") {
          throw new Error("Missing @sorane/xml Wasm initializer export");
        }
        if (verified?.wasmModule) {
          await initFn({
            variant: "full",
            wasmModule: verified.wasmModule,
            wasmIntegrity: verified.wasmSha384
          });
        } else {
          await initFn({ variant: "full" });
        }
        setStatus(t.readyWasm);
        return mod;
      })().catch((err) => {
        apiPromise = null;
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
        throw err;
      });
    }
    return apiPromise;
  }
  const pasteDetails = document.createElement("details");
  pasteDetails.className = "gxv-drawer";
  const pasteSummary = document.createElement("summary");
  pasteSummary.textContent = t.pasteSummary;
  const pasteBody = document.createElement("div");
  pasteBody.className = "gxv-drawer-body";
  const pasteArea = document.createElement("textarea");
  pasteArea.className = "gxv-textarea";
  pasteArea.placeholder = t.pastePlaceholder;
  pasteArea.setAttribute("aria-label", t.pasteSummary);
  const pasteActions = document.createElement("div");
  pasteActions.className = "gxv-drawer-actions";
  const pasteBtn = document.createElement("button");
  pasteBtn.type = "button";
  pasteBtn.className = "gxv-btn gxv-btn-primary gxv-btn-sm";
  pasteBtn.textContent = t.pasteRun;
  pasteBtn.addEventListener("click", async () => {
    const text = pasteArea.value.trim();
    if (!text) {
      setStatus(t.emptyPaste, true);
      return;
    }
    hideNotice();
    await inspectPayload({ name: "pasted.xml", bytes: new TextEncoder().encode(text) });
  });
  pasteActions.appendChild(pasteBtn);
  pasteBody.append(pasteArea, pasteActions);
  pasteDetails.append(pasteSummary, pasteBody);
  const viewsDetails = document.createElement("details");
  viewsDetails.className = "gxv-drawer";
  const viewsSummary = document.createElement("summary");
  viewsSummary.textContent = t.viewsSummary;
  const viewsBody = document.createElement("div");
  viewsBody.className = "gxv-drawer-body";
  const viewsHint = document.createElement("p");
  viewsHint.style.margin = "0";
  viewsHint.style.fontSize = ".85rem";
  viewsHint.textContent = t.viewsHint;
  const viewsPills = document.createElement("div");
  viewsPills.className = "gxv-view-pills";
  const viewsArea = document.createElement("textarea");
  viewsArea.className = "gxv-textarea";
  viewsArea.placeholder = t.viewsPlaceholder;
  viewsArea.setAttribute("aria-label", t.viewsSummary);
  const viewsActions = document.createElement("div");
  viewsActions.className = "gxv-drawer-actions";
  const viewsApplyBtn = document.createElement("button");
  viewsApplyBtn.type = "button";
  viewsApplyBtn.className = "gxv-btn gxv-btn-primary gxv-btn-sm";
  viewsApplyBtn.textContent = t.viewsApply;
  const viewsClearBtn = document.createElement("button");
  viewsClearBtn.type = "button";
  viewsClearBtn.className = "gxv-btn gxv-btn-sm";
  viewsClearBtn.textContent = t.viewsClear;
  viewsActions.append(viewsApplyBtn, viewsClearBtn);
  viewsBody.append(viewsHint, viewsPills, viewsArea, viewsActions);
  viewsDetails.append(viewsSummary, viewsBody);
  function renderViewPills() {
    viewsPills.textContent = "";
    const addPill = (label, prefix) => {
      const span = document.createElement("span");
      span.className = "gxv-pill";
      span.textContent = `${prefix}: ${label}`;
      viewsPills.appendChild(span);
    };
    for (const v of state.bundledViews) addPill(v.id || "view", t.viewsBundled);
    for (const v of state.userViews) addPill(v.id || "view", t.viewsUser);
  }
  if (viewsUrl) {
    (async () => {
      try {
        if (!isSameOriginViewerUrl(viewsUrl)) {
          throw new Error("Viewer viewsUrl must be same-origin");
        }
        const verified = await verifyViewerIntegrity();
        let data;
        if (verified) {
          if (!verified.viewsSha384) {
            throw new Error("viewer-manifest.json is missing views.json integrity");
          }
          const bytes = await fetchVerifiedBytes(viewsUrl, verified.viewsSha384, "views.json");
          data = JSON.parse(new TextDecoder("utf-8").decode(bytes));
        } else {
          const res = await fetch(viewsUrl, { credentials: "same-origin", redirect: "error" });
          data = res.ok ? await res.json() : [];
        }
        if (Array.isArray(data)) {
          state.bundledViews = data.filter(
            (v) => Boolean(v) && typeof v === "object"
          );
          renderViewPills();
        }
      } catch {
      }
    })();
  } else if (manifestUrl && manifestIntegrity) {
    verifyViewerIntegrity().catch(() => {
    });
  }
  async function addCustomViewText(rawJson) {
    const api = await ensureApi();
    const res = JSON.parse(await api.validateViewJson(rawJson));
    const parsed = JSON.parse(rawJson);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    state.userViews.push(...items);
    renderViewPills();
    setStatus(t.viewValidated(res.count ?? items.length, res.ids ?? []));
    if (state.current) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes: state.current.xslBytes,
        xslName: state.current.xslName
      });
    }
  }
  viewsApplyBtn.addEventListener("click", async () => {
    const raw = viewsArea.value.trim();
    if (!raw) {
      setStatus(t.emptyView, true);
      return;
    }
    try {
      await addCustomViewText(raw);
      viewsArea.value = "";
    } catch (err) {
      setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
    }
  });
  viewsClearBtn.addEventListener("click", async () => {
    state.userViews = [];
    renderViewPills();
    if (state.current) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes: state.current.xslBytes,
        xslName: state.current.xslName
      });
    }
  });
  const formatsDetails = document.createElement("details");
  formatsDetails.className = "gxv-drawer";
  const formatsSummary = document.createElement("summary");
  formatsSummary.textContent = t.formatsSummary;
  const formatsBody = document.createElement("div");
  formatsBody.className = "gxv-drawer-body";
  formatsDetails.append(formatsSummary, formatsBody);
  formatsDetails.addEventListener("toggle", async () => {
    if (!formatsDetails.open) return;
    formatsBody.textContent = t.formatsLoading;
    try {
      const api = await ensureApi();
      const views = activeViews();
      const jsonStr = await api.listFormatsJson(views.length > 0 ? { views } : {});
      const list = JSON.parse(jsonStr);
      const table = document.createElement("table");
      table.className = "gxv-formats-table";
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      for (const h of [t.colPriority, t.colId, t.colKind, t.colLabel]) {
        const th = document.createElement("th");
        th.textContent = h;
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      const tbody = document.createElement("tbody");
      for (const item of list) {
        const tr = document.createElement("tr");
        for (const val of [
          String(item.priority ?? ""),
          item.id ?? "",
          item.kind ?? "",
          item.label ?? ""
        ]) {
          const td = document.createElement("td");
          td.textContent = val;
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.append(thead, tbody);
      formatsBody.textContent = "";
      formatsBody.appendChild(table);
    } catch (err) {
      formatsBody.textContent = `${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`;
    }
  });
  drawersHost.append(pasteDetails, viewsDetails, formatsDetails);
  function renderBlockedAuditWorkspace(name, bytes, securityAudit, errorMessage) {
    state.current = null;
    workspaceEl.hidden = false;
    workspaceEl.textContent = "";
    const summary = document.createElement("div");
    summary.className = "gxv-summary";
    const meta = document.createElement("div");
    meta.className = "gxv-summary-meta";
    const auditInfo = summarizeSecurityAudit(securityAudit, t);
    if (auditInfo) {
      const auditBadge = document.createElement("span");
      auditBadge.className = `gxv-audit-badge ${auditInfo.badgeClass}`;
      auditBadge.dataset.gxvAuditBadge = "true";
      auditBadge.textContent = auditInfo.badgeText;
      meta.appendChild(auditBadge);
    }
    const fileLabel = document.createElement("span");
    fileLabel.className = "gxv-summary-file";
    fileLabel.textContent = `${name} (${formatBytes(bytes.byteLength)})`;
    const titleEl = document.createElement("h2");
    titleEl.className = "gxv-summary-title";
    titleEl.textContent = name;
    meta.append(fileLabel, titleEl);
    const actions = document.createElement("div");
    actions.className = "gxv-summary-actions";
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "gxv-btn gxv-btn-sm";
    clearBtn.textContent = t.btnClear;
    clearBtn.addEventListener("click", () => {
      state.current = null;
      renderWorkspace();
      setStatus(t.readyWasm);
    });
    actions.appendChild(clearBtn);
    summary.append(meta, actions);
    workspaceEl.appendChild(summary);
    const reportEl = buildSecurityAuditReport(securityAudit, t);
    if (reportEl) {
      workspaceEl.appendChild(reportEl);
    }
    const errPanel = document.createElement("div");
    errPanel.className = "gxv-panel";
    const errText = document.createElement("p");
    errText.className = "gxv-audit";
    errText.textContent = `${t.errorPrefix}${errorMessage}`;
    errPanel.appendChild(errText);
    workspaceEl.appendChild(errPanel);
  }
  async function disarmCurrentDocument(profile = state.cdrProfile) {
    const cur = state.current;
    if (!cur) {
      throw new Error("No document is currently loaded.");
    }
    const api = await ensureApi();
    if (typeof api.disarmDocumentJson !== "function") {
      throw new Error("CDR disarmDocumentJson is unavailable in this @sorane/xml runtime.");
    }
    const raw = await api.disarmDocumentJson(cur.bytes, { disarm: { profile } });
    const parsed = JSON.parse(raw);
    const ext = String(parsed.extension || (cur.isZip ? "zip" : "xml")).replace(/^\./, "");
    const filename = `${baseStem(cur.name)}.disarmed.${ext}`;
    const mimeType = parsed.mime_type || "application/xml";
    const outputBytes = typeof parsed.output_base64 === "string" && parsed.output_base64 ? decodeBase64Bytes(parsed.output_base64) : new Uint8Array();
    cur.cdrResult = { ...parsed, filename, mimeType };
    if (parsed.report && typeof parsed.report === "object") {
      cur.cdrReport = parsed.report;
    }
    return { ...parsed, filename, mimeType, bytes: outputBytes };
  }
  async function inspectPayload(payload) {
    const { name, bytes, xslBytes, xslName } = payload;
    setStatus(t.parsing);
    let securityAudit = null;
    let cdrReport = null;
    let sha256 = null;
    try {
      const api = await ensureApi();
      const views = activeViews();
      const hasViews = views.length > 0;
      const zip = isZipBytes(bytes, name);
      let doc = null;
      let markdown = null;
      let html = "";
      let svg = "";
      if (!hasViews && typeof api.processDocumentJson === "function") {
        try {
          const proc = JSON.parse(await api.processDocumentJson(bytes));
          sha256 = typeof proc.sha256 === "string" ? proc.sha256 : null;
          if (proc.security_audit && typeof proc.security_audit === "object") {
            securityAudit = proc.security_audit;
          }
          if (proc.disarm_report && typeof proc.disarm_report === "object") {
            cdrReport = proc.disarm_report;
          }
          if (securityAudit?.blocked_by_strict_parser || proc.inspect_error && !proc.document) {
            throw new Error(proc.inspect_error || t.auditBlocked);
          }
          if (proc.document && typeof proc.document === "object") {
            doc = proc.document;
          }
          if (typeof proc.markdown === "string") {
            markdown = proc.markdown;
          }
        } catch (err) {
          if (securityAudit?.blocked_by_strict_parser) {
            throw err;
          }
        }
      }
      if (!securityAudit && typeof api.auditXmlSecurityJson === "function") {
        try {
          securityAudit = JSON.parse(await api.auditXmlSecurityJson(bytes));
        } catch {
          securityAudit = null;
        }
      }
      if (!cdrReport && hasViews && typeof api.processDocumentJson === "function") {
        try {
          const proc = JSON.parse(await api.processDocumentJson(bytes));
          sha256 = typeof proc.sha256 === "string" ? proc.sha256 : sha256;
          if (proc.disarm_report && typeof proc.disarm_report === "object") {
            cdrReport = proc.disarm_report;
          }
        } catch {
        }
      }
      if (doc && markdown !== null && !hasViews) {
        [html, svg] = await Promise.all([api.inspectXmlHtml(bytes), api.inspectXmlSvg(bytes)]);
      } else {
        const [jsonText, htmlOut, markdownOut, svgOut] = await Promise.all([
          hasViews ? api.inspectXmlWithViewsJson(bytes, views) : api.inspectXmlJson(bytes),
          hasViews ? api.inspectXmlWithViewsHtml(bytes, views) : api.inspectXmlHtml(bytes),
          hasViews ? api.inspectXmlWithViewsMarkdown(bytes, views) : api.inspectXmlMarkdown(bytes),
          api.inspectXmlSvg(bytes)
        ]);
        doc = JSON.parse(jsonText);
        html = htmlOut;
        markdown = markdownOut;
        svg = svgOut;
      }
      let matchInfo = null;
      if (hasViews && !zip) {
        try {
          matchInfo = JSON.parse(await api.matchViewsJson(bytes, views));
        } catch {
          matchInfo = null;
        }
      }
      const sigCount = Array.isArray(doc.signatures) ? doc.signatures.length : 0;
      let sigVerifications = [];
      if (!zip && sigCount > 0 && bytes.byteLength <= 16 * 1024 * 1024 && typeof api.verifyXmlSignaturesJson === "function") {
        try {
          const verified = JSON.parse(await api.verifyXmlSignaturesJson(bytes));
          if (Array.isArray(verified)) {
            sigVerifications = verified;
          }
        } catch {
          sigVerifications = [];
        }
      }
      let formDocs = [];
      if (zip) {
        try {
          const pkgJson = hasViews ? await api.renderPackageWithViewsJson(bytes, views) : await api.renderPackageJson(bytes);
          const pkg = JSON.parse(pkgJson);
          if (Array.isArray(pkg.documents)) {
            formDocs = pkg.documents;
          }
        } catch {
          formDocs = [];
        }
      } else if (xslBytes) {
        const renderedJson = hasViews ? await api.renderXmlWithXslWithViewsJson(bytes, xslBytes, views) : await api.renderXmlWithXslJson(bytes, xslBytes);
        const rendered = JSON.parse(renderedJson);
        formDocs = [
          {
            ...rendered,
            path: xslName || rendered.path || name,
            title: rendered.title || doc.title || name
          }
        ];
      }
      let inputSha384 = null;
      try {
        inputSha384 = await computeSha384SriBrowser(bytes);
      } catch {
        inputSha384 = null;
      }
      state.current = {
        name,
        bytes,
        isZip: zip,
        sha256,
        inputSha384,
        viewerIntegrity: state.viewerIntegrity ? {
          schema: state.viewerIntegrity.schema,
          manifest_sha384: state.viewerIntegrity.manifestSha384,
          wasm_sha384: state.viewerIntegrity.wasmSha384,
          wasm_file: state.viewerIntegrity.wasmFile
        } : null,
        xslBytes,
        xslName,
        doc,
        html,
        svg,
        markdown: markdown ?? "",
        jsonText: JSON.stringify(doc, null, 2),
        formDocs,
        matchInfo,
        sigVerifications,
        securityAudit,
        cdrReport,
        cdrResult: null
      };
      state.selectedFormIndex = 0;
      const sigInfo = summarizeSignatures(sigCount, sigVerifications, t);
      const matchMsg = matchInfo ? t.viewMatched(matchInfo) : "";
      const summaryLine = t.loadedSummary(name, doc.kind || "xml", sigInfo.statusNote);
      setStatus(matchMsg ? `${summaryLine} \u2014 ${matchMsg}` : summaryLine);
      renderWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`${t.errorPrefix}${msg}`, true);
      if (securityAudit && Array.isArray(securityAudit.findings) && securityAudit.findings.length > 0) {
        renderBlockedAuditWorkspace(name, bytes, securityAudit, msg);
      }
    }
  }
  function getActiveTabDownload() {
    const cur = state.current;
    if (!cur) return null;
    const stem = baseStem(cur.name);
    switch (state.activeTab) {
      case "structured":
        return { filename: `${stem}.html`, content: cur.html, mime: "text/html;charset=utf-8" };
      case "form": {
        const fd = cur.formDocs[state.selectedFormIndex];
        if (!fd?.html) return null;
        return {
          filename: `${stem}-form.html`,
          content: fd.html,
          mime: "text/html;charset=utf-8"
        };
      }
      case "svg":
        return { filename: `${stem}.svg`, content: cur.svg, mime: "image/svg+xml;charset=utf-8" };
      case "markdown":
        return {
          filename: `${stem}.md`,
          content: cur.markdown,
          mime: "text/markdown;charset=utf-8"
        };
      case "json":
        return {
          filename: `${stem}.json`,
          content: cur.jsonText,
          mime: "application/json;charset=utf-8"
        };
      case "source":
        if (cur.isZip) return null;
        return { filename: cur.name, content: cur.bytes, mime: "application/xml;charset=utf-8" };
      default:
        return null;
    }
  }
  function renderWorkspace() {
    const cur = state.current;
    if (!cur) {
      workspaceEl.hidden = true;
      workspaceEl.textContent = "";
      return;
    }
    workspaceEl.hidden = false;
    workspaceEl.textContent = "";
    const summary = document.createElement("div");
    summary.className = "gxv-summary";
    const meta = document.createElement("div");
    meta.className = "gxv-summary-meta";
    const kindBadge = document.createElement("span");
    kindBadge.className = "sorane-gov-kind";
    kindBadge.textContent = cur.doc.kind || "gov_xml";
    const sigCount = Array.isArray(cur.doc.signatures) ? cur.doc.signatures.length : 0;
    const sigInfo = summarizeSignatures(sigCount, cur.sigVerifications, t);
    const sigBadge = document.createElement("span");
    sigBadge.className = `sorane-gov-sig ${sigInfo.badgeClass}`;
    sigBadge.textContent = sigInfo.badgeText;
    const auditInfo = summarizeSecurityAudit(cur.securityAudit, t);
    const cdrInfo = summarizeCdrReport(cur.cdrReport, t);
    const fileLabel = document.createElement("span");
    fileLabel.className = "gxv-summary-file";
    fileLabel.textContent = `${cur.name} (${formatBytes(cur.bytes.byteLength)})`;
    const titleEl = document.createElement("h2");
    titleEl.className = "gxv-summary-title";
    titleEl.textContent = cur.doc.title || cur.name;
    meta.append(kindBadge, sigBadge);
    if (auditInfo) {
      const auditBadge = document.createElement("span");
      auditBadge.className = `gxv-audit-badge ${auditInfo.badgeClass}`;
      auditBadge.dataset.gxvAuditBadge = "true";
      auditBadge.textContent = auditInfo.badgeText;
      meta.appendChild(auditBadge);
    }
    if (cdrInfo) {
      const cdrBadge = document.createElement("span");
      cdrBadge.className = `gxv-audit-badge ${cdrInfo.badgeClass}`;
      cdrBadge.dataset.gxvCdrBadge = "true";
      cdrBadge.textContent = cdrInfo.badgeText;
      meta.appendChild(cdrBadge);
    }
    if (cur.inputSha384) {
      const blobBadge = document.createElement("span");
      blobBadge.className = "gxv-audit-badge gxv-audit-clean";
      blobBadge.dataset.gxvBlobIntegrity = "true";
      blobBadge.textContent = `${t.integrityInputLabel}: ${formatShortSri(cur.inputSha384)}`;
      blobBadge.title = cur.viewerIntegrity ? `${t.integrityInputLabel}: ${cur.inputSha384}
${t.integrityWasmLabel}: ${cur.viewerIntegrity.wasm_sha384}
${t.integrityManifestLabel}: ${cur.viewerIntegrity.manifest_sha384}` : `${t.integrityInputLabel}: ${cur.inputSha384}`;
      meta.appendChild(blobBadge);
    }
    meta.append(fileLabel, titleEl);
    const actions = document.createElement("div");
    actions.className = "gxv-summary-actions";
    const cdrProfileSelect = document.createElement("select");
    cdrProfileSelect.className = "gxv-select gxv-cdr-select";
    cdrProfileSelect.dataset.gxvCdrProfile = "true";
    cdrProfileSelect.setAttribute("aria-label", t.cdrProfileLabel);
    for (const prof of ["gov_document", "strict", "ai_ingest"]) {
      const opt = document.createElement("option");
      opt.value = prof;
      opt.textContent = prof;
      opt.selected = state.cdrProfile === prof;
      cdrProfileSelect.appendChild(opt);
    }
    cdrProfileSelect.addEventListener("change", () => {
      state.cdrProfile = cdrProfileSelect.value;
    });
    const disarmBtn = document.createElement("button");
    disarmBtn.type = "button";
    disarmBtn.className = "gxv-btn gxv-btn-sm";
    disarmBtn.dataset.gxvDisarmBtn = "true";
    disarmBtn.textContent = t.btnDisarm;
    disarmBtn.addEventListener("click", async () => {
      disarmBtn.disabled = true;
      try {
        const res = await disarmCurrentDocument(state.cdrProfile);
        triggerDownload(res.filename, res.bytes, res.mimeType);
        setStatus(
          t.disarmSaved(
            res.filename,
            res.report?.stripped_count ?? 0,
            res.report?.rewritten_count ?? 0
          )
        );
        renderWorkspace();
      } catch (err) {
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
      } finally {
        disarmBtn.disabled = false;
      }
    });
    const printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "gxv-btn gxv-btn-sm";
    printBtn.textContent = t.btnPrint;
    printBtn.addEventListener("click", () => window.print());
    const printableBtn = document.createElement("button");
    printableBtn.type = "button";
    printableBtn.className = "gxv-btn gxv-btn-sm";
    printableBtn.dataset.gxvPrintableHtml = "true";
    printableBtn.textContent = t.btnPrintableHtml;
    printableBtn.addEventListener("click", async () => {
      try {
        const api = await ensureApi();
        const views = activeViews();
        const hasViews = views.length > 0;
        let printableHtml = cur.html;
        if (hasViews && typeof api.inspectXmlWithViewsPrintableHtml === "function") {
          printableHtml = await api.inspectXmlWithViewsPrintableHtml(cur.bytes, views);
        } else if (typeof api.inspectXmlPrintableHtml === "function") {
          printableHtml = await api.inspectXmlPrintableHtml(cur.bytes);
        }
        triggerDownload(
          `${baseStem(cur.name)}-printable.html`,
          printableHtml,
          "text/html;charset=utf-8"
        );
      } catch (err) {
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
      }
    });
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "gxv-btn gxv-btn-sm";
    copyBtn.textContent = t.btnCopy;
    copyBtn.addEventListener("click", async () => {
      const dl = getActiveTabDownload();
      if (!dl || typeof dl.content !== "string" || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(dl.content);
        copyBtn.textContent = t.btnCopied;
        setTimeout(() => {
          copyBtn.textContent = t.btnCopy;
        }, 1500);
      } catch {
      }
    });
    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "gxv-btn gxv-btn-sm";
    dlBtn.textContent = t.btnDownload;
    dlBtn.addEventListener("click", () => {
      const dl = getActiveTabDownload();
      if (dl) triggerDownload(dl.filename, dl.content, dl.mime);
    });
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "gxv-btn gxv-btn-sm";
    clearBtn.textContent = t.btnClear;
    clearBtn.addEventListener("click", () => {
      state.current = null;
      renderViewPills();
      renderWorkspace();
      setStatus(t.readyWasm);
    });
    actions.append(cdrProfileSelect, disarmBtn, printBtn, printableBtn, copyBtn, dlBtn, clearBtn);
    summary.append(meta, actions);
    workspaceEl.appendChild(summary);
    const auditReportEl = buildSecurityAuditReport(cur.securityAudit, t);
    if (auditReportEl) workspaceEl.appendChild(auditReportEl);
    const cdrReportEl = buildCdrReportPanel(cur, state.cdrProfile, t);
    if (cdrReportEl) workspaceEl.appendChild(cdrReportEl);
    const sigReportEl = buildSignatureVerificationPanel(cur.sigVerifications, t);
    if (sigReportEl) workspaceEl.appendChild(sigReportEl);
    const tabs = [
      { id: "structured", label: t.tabStructured },
      {
        id: "form",
        label: cur.formDocs.length > 0 ? `${t.tabForm} (${cur.formDocs.length})` : t.tabForm
      },
      { id: "svg", label: t.tabSvg },
      { id: "markdown", label: t.tabMarkdown },
      { id: "json", label: t.tabJson },
      { id: "source", label: t.tabSource }
    ];
    const tablist = document.createElement("div");
    tablist.className = "gxv-tablist";
    tablist.setAttribute("role", "tablist");
    const panelHost = document.createElement("div");
    const tabButtons = /* @__PURE__ */ new Map();
    const panels = /* @__PURE__ */ new Map();
    function activateTab(tabId) {
      state.activeTab = tabId;
      for (const [id, btn] of tabButtons) {
        const selected = id === tabId;
        btn.setAttribute("aria-selected", selected ? "true" : "false");
        btn.tabIndex = selected ? 0 : -1;
      }
      for (const [id, panel] of panels) {
        panel.hidden = id !== tabId;
      }
      const dl = getActiveTabDownload();
      dlBtn.disabled = !dl;
      copyBtn.disabled = !dl || typeof dl.content !== "string";
    }
    tabs.forEach((tab, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gxv-tab";
      btn.id = `gxv-tab-${tab.id}`;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-controls", `gxv-panel-${tab.id}`);
      btn.textContent = tab.label;
      btn.addEventListener("click", () => activateTab(tab.id));
      btn.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          const next = tabs[(idx + 1) % tabs.length];
          activateTab(next.id);
          tabButtons.get(next.id)?.focus();
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
          activateTab(prev.id);
          tabButtons.get(prev.id)?.focus();
        }
      });
      tabButtons.set(tab.id, btn);
      tablist.appendChild(btn);
      const panel = document.createElement("div");
      panel.className = "gxv-panel";
      panel.id = `gxv-panel-${tab.id}`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", btn.id);
      panels.set(tab.id, panel);
      panelHost.appendChild(panel);
    });
    panels.get("structured").appendChild(toSafeFragment(cur.html));
    const formPanel = panels.get("form");
    if (cur.formDocs.length > 0) {
      let renderFormIframe2 = function() {
        const fd = docRef.formDocs[state.selectedFormIndex] || docRef.formDocs[0];
        iframeHost.textContent = "";
        if (!fd?.html) return;
        auditEl.textContent = t.xslAudit(fd);
        const iframe = document.createElement("iframe");
        iframe.className = "sorane-gov-form";
        iframe.setAttribute("sandbox", "");
        iframe.title = fd.title || docRef.doc.title || "Official Form";
        iframe.srcdoc = fd.html;
        iframeHost.appendChild(iframe);
      };
      var renderFormIframe = renderFormIframe2;
      const toolbar = document.createElement("div");
      toolbar.className = "gxv-form-toolbar";
      if (cur.formDocs.length > 1) {
        const select = document.createElement("select");
        select.className = "gxv-select";
        cur.formDocs.forEach((fd, i) => {
          const opt = document.createElement("option");
          opt.value = String(i);
          opt.textContent = `${fd.title || fd.path} (${fd.path})`;
          select.appendChild(opt);
        });
        select.value = String(state.selectedFormIndex);
        select.addEventListener("change", () => {
          state.selectedFormIndex = Number(select.value) || 0;
          renderFormIframe2();
        });
        toolbar.appendChild(select);
      }
      const auditEl = document.createElement("span");
      auditEl.className = "gxv-audit";
      const saveFormBtn = document.createElement("button");
      saveFormBtn.type = "button";
      saveFormBtn.className = "gxv-btn gxv-btn-sm";
      saveFormBtn.textContent = t.btnDownloadFormHtml;
      saveFormBtn.addEventListener("click", () => {
        const fd = cur.formDocs[state.selectedFormIndex];
        if (fd?.html) {
          triggerDownload(`${baseStem(cur.name)}-form.html`, fd.html, "text/html;charset=utf-8");
        }
      });
      toolbar.append(auditEl, saveFormBtn);
      const iframeHost = document.createElement("div");
      formPanel.append(toolbar, iframeHost);
      const docRef = cur;
      renderFormIframe2();
    } else {
      const empty = document.createElement("div");
      empty.className = "gxv-empty-form";
      const p = document.createElement("p");
      p.textContent = t.xslAttachPrompt;
      const lbl = document.createElement("label");
      lbl.className = "gxv-btn gxv-btn-sm";
      const span = document.createElement("span");
      span.textContent = t.xslPickBtn;
      const xslInput = document.createElement("input");
      xslInput.type = "file";
      xslInput.accept = ".xsl,.xslt,application/xml,text/xml";
      xslInput.hidden = true;
      xslInput.addEventListener("change", async () => {
        const file = xslInput.files?.[0];
        if (!file || !state.current || state.current.isZip) return;
        const xslBytes = new Uint8Array(await file.arrayBuffer());
        await inspectPayload({
          name: state.current.name,
          bytes: state.current.bytes,
          xslBytes,
          xslName: file.name
        });
        state.activeTab = "form";
        renderWorkspace();
      });
      lbl.append(span, xslInput);
      empty.append(p, lbl);
      formPanel.appendChild(empty);
    }
    const svgPanel = panels.get("svg");
    const svgFigure = document.createElement("figure");
    svgFigure.className = "sorane-gov-svg";
    const safeSvg = toSafeSvgElement(cur.svg);
    if (safeSvg) {
      svgFigure.appendChild(safeSvg);
    } else {
      const pre = document.createElement("pre");
      pre.className = "gxv-code";
      pre.textContent = cur.svg;
      svgFigure.appendChild(pre);
    }
    svgPanel.appendChild(svgFigure);
    const mdPre = document.createElement("pre");
    mdPre.className = "gxv-code";
    mdPre.textContent = cur.markdown;
    panels.get("markdown").appendChild(mdPre);
    const jsonPre = document.createElement("pre");
    jsonPre.className = "gxv-code";
    jsonPre.textContent = cur.jsonText;
    panels.get("json").appendChild(jsonPre);
    const srcPre = document.createElement("pre");
    srcPre.className = "gxv-code";
    if (cur.isZip) {
      const entries = Array.isArray(cur.doc.package_entries) ? cur.doc.package_entries : [];
      const lines = [
        t.zipSourceNote(entries.length),
        "",
        ...entries.map((e) => `${e.path}  (${e.kind_hint}, ${formatBytes(e.size_bytes ?? 0)})`)
      ];
      srcPre.textContent = lines.join("\n");
    } else {
      const decoded = new TextDecoder("utf-8", { fatal: false }).decode(cur.bytes);
      srcPre.textContent = decoded.length > MAX_SOURCE_PREVIEW_CHARS ? decoded.slice(0, MAX_SOURCE_PREVIEW_CHARS) + t.sourceTruncated : decoded;
    }
    panels.get("source").appendChild(srcPre);
    workspaceEl.append(tablist, panelHost);
    activateTab(state.activeTab);
  }
  async function handleFiles(fileList) {
    const files = [...fileList];
    if (files.length === 0) return;
    hideNotice();
    const officeFile = files.find((f) => OFFICE_EXT_RE.test(f.name));
    if (officeFile && files.length === 1) {
      showNotice(
        t.officeTitle(officeFile.name),
        t.officeBody,
        docsUrl || void 0,
        docsUrl ? t.officeOpen : void 0
      );
      return;
    }
    const pdfFile = files.find((f) => PDF_EXT_RE.test(f.name));
    if (pdfFile && files.length === 1) {
      showNotice(
        t.pdfTitle(pdfFile.name),
        t.pdfBody,
        standaloneViewerUrl || void 0,
        standaloneViewerUrl ? t.pdfOpen : void 0
      );
      return;
    }
    const jsonFiles = files.filter((f) => JSON_EXT_RE.test(f.name));
    const xslFiles = files.filter((f) => XSL_EXT_RE.test(f.name));
    const docFiles = files.filter(
      (f) => !JSON_EXT_RE.test(f.name) && !XSL_EXT_RE.test(f.name) && !OFFICE_EXT_RE.test(f.name) && !PDF_EXT_RE.test(f.name)
    );
    for (const jf of jsonFiles) {
      try {
        await addCustomViewText(await jf.text());
      } catch (err) {
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
        return;
      }
    }
    let xslBytes;
    let xslName;
    if (xslFiles.length > 0) {
      xslBytes = new Uint8Array(await xslFiles[0].arrayBuffer());
      xslName = xslFiles[0].name;
    }
    if (docFiles.length > 0) {
      const target = docFiles[0];
      const bytes = new Uint8Array(await target.arrayBuffer());
      if (bytes.length >= 5 && bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70 && bytes[4] === 45) {
        showNotice(
          t.pdfTitle(target.name),
          t.pdfBody,
          standaloneViewerUrl || void 0,
          standaloneViewerUrl ? t.pdfOpen : void 0
        );
        return;
      }
      await inspectPayload({ name: target.name, bytes, xslBytes, xslName });
    } else if (xslBytes && state.current && !state.current.isZip) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes,
        xslName
      });
      state.activeTab = "form";
      renderWorkspace();
    }
  }
  fileInput.addEventListener("change", async () => {
    if (fileInput.files?.length) {
      await handleFiles(fileInput.files);
      fileInput.value = "";
    }
  });
  dropzone.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    dropzone.classList.add("is-dragover");
  });
  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("is-dragover");
  });
  dropzone.addEventListener("drop", async (ev) => {
    ev.preventDefault();
    dropzone.classList.remove("is-dragover");
    if (ev.dataTransfer?.files?.length) {
      await handleFiles(ev.dataTransfer.files);
    }
  });
  dropzone.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      fileInput.click();
    }
  });
  registerViewerWebMcpTools({
    root,
    state,
    disarmCurrentDocument,
    renderWorkspace
  });
  setStatus(t.readyWasm);
}

// src/viewer/browser/index.ts
for (const el of document.querySelectorAll('[data-sorane-gov-xml-viewer="true"]')) {
  void mountViewer(el);
}
