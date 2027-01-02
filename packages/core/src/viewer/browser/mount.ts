// SPDX-License-Identifier: MIT

import {
  baseStem,
  computeSha384SriBrowser,
  decodeBase64Bytes,
  fetchVerifiedBytes,
  formatBytes,
  formatShortSri,
  isZipBytes,
  triggerDownload,
} from "./integrity.ts";
import {
  buildCdrReportPanel,
  buildSecurityAuditReport,
  buildSignatureVerificationPanel,
  summarizeCdrReport,
  summarizeSecurityAudit,
  summarizeSignatures,
} from "./reports.ts";
import { toSafeFragment, toSafeSvgElement } from "./dom-sanitize.ts";
import { isSameOriginViewerUrl, isSafeViewerUrl } from "./sanitize.ts";
import { STRINGS } from "./strings.ts";
import type {
  CdrDisarmResult,
  CdrReport,
  CustomViewDef,
  FormDocEntry,
  InspectedDoc,
  SecurityAuditReport,
  SignatureVerification,
  SoraneXmlRuntime,
  ViewerIntegrityInfo,
  ViewerState,
} from "./types.ts";
import { registerViewerWebMcpTools } from "./webmcp.ts";

const OFFICE_EXT_RE = /\.(docx|xlsx|pptx|jtd|vsdx|wpd|odt|ods|odp)$/i;
const PDF_EXT_RE = /\.pdf$/i;
const XSL_EXT_RE = /\.xsl(t)?$/i;
const JSON_EXT_RE = /\.json$/i;
const MAX_SOURCE_PREVIEW_CHARS = 256 * 1024;

export async function mountViewer(root: HTMLElement): Promise<void> {
  const lang = root.dataset.lang === "en" ? "en" : "ja";
  const t = STRINGS[lang];
  const loaderUrl = new URL(
    root.dataset.loaderUrl || "./assets/gov-xml-viewer/wasm/loader.mjs",
    document.baseURI,
  ).href;
  const viewsUrl = root.dataset.viewsUrl
    ? new URL(root.dataset.viewsUrl, document.baseURI).href
    : "";
  const docsUrl = root.dataset.docsUrl || "";
  const standaloneViewerUrl = root.dataset.standaloneViewerUrl || "";
  const manifestUrl = root.dataset.manifestUrl
    ? new URL(root.dataset.manifestUrl, document.baseURI).href
    : "";
  const manifestIntegrity = root.dataset.manifestIntegrity || "";
  const authenticityHelpUrl = root.dataset.authenticityHelpUrl || "";

  const dropzone = root.querySelector<HTMLElement>("[data-gxv-dropzone]");
  const fileInput = root.querySelector<HTMLInputElement>("[data-gxv-file-input]");
  const drawersHost = root.querySelector<HTMLElement>("[data-gxv-drawers]");
  const statusEl = root.querySelector<HTMLElement>("[data-gxv-status]");
  const noticeEl = root.querySelector<HTMLElement>("[data-gxv-notice]");
  const workspaceEl = root.querySelector<HTMLElement>("[data-gxv-workspace]");
  const integrityBadgeEl = root.querySelector<HTMLElement>("[data-gxv-integrity-badge]");

  if (!dropzone || !fileInput || !drawersHost || !statusEl || !noticeEl || !workspaceEl) {
    return;
  }

  let apiPromise: Promise<SoraneXmlRuntime> | null = null;
  let integrityPromise: Promise<ViewerIntegrityInfo | null> | null = null;
  let integrityLocked = false;
  const state: ViewerState = {
    bundledViews: [],
    userViews: [],
    activeTab: "structured",
    cdrProfile: "gov_document",
    viewerIntegrity: null,
    current: null,
    selectedFormIndex: 0,
  };

  function setStatus(message: string, isError = false): void {
    statusEl!.textContent = message;
    statusEl!.classList.toggle("is-error", isError);
  }

  function updateIntegrityBadge(mode: "verified" | "error", detailText = "", titleText = ""): void {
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

  function showNotice(
    titleText: string,
    bodyText: string,
    linkHref?: string,
    linkLabel?: string,
  ): void {
    noticeEl!.textContent = "";
    const p1 = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = titleText;
    p1.appendChild(strong);
    const p2 = document.createElement("p");
    p2.textContent = bodyText;
    noticeEl!.append(p1, p2);
    if (linkHref && linkLabel && isSafeViewerUrl(linkHref, true)) {
      const p3 = document.createElement("p");
      const a = document.createElement("a");
      a.className = "gxv-btn gxv-btn-primary gxv-btn-sm";
      a.href = linkHref;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = linkLabel;
      p3.appendChild(a);
      noticeEl!.appendChild(p3);
    }
    noticeEl!.hidden = false;
  }

  function hideNotice(): void {
    noticeEl!.hidden = true;
    noticeEl!.textContent = "";
  }

  function lockViewerOnIntegrityFailure(detail: string): void {
    integrityLocked = true;
    dropzone!.classList.add("is-locked");
    fileInput!.disabled = true;
    updateIntegrityBadge("error", t.integrityBadgeFailed, detail);
    showNotice(
      t.integrityFailedTitle,
      t.integrityFailedBody(detail),
      authenticityHelpUrl || undefined,
      authenticityHelpUrl ? t.integrityHelpLabel : undefined,
    );
  }

  function activeViews(): CustomViewDef[] {
    return [...state.bundledViews, ...state.userViews];
  }

  async function verifyViewerIntegrity(): Promise<ViewerIntegrityInfo | null> {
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
          "viewer-manifest.json",
        );
        const manifest = JSON.parse(new TextDecoder("utf-8").decode(manifestBytes)) as {
          schema?: string;
          wasm_file?: string;
          files?: Record<string, { sha384?: string }>;
        };
        if (!manifest || manifest.schema !== "sorane-viewer-manifest/1" || !manifest.files) {
          throw new Error("Invalid viewer-manifest.json schema");
        }
        const assetBaseUrl = new URL("./", manifestUrl);
        const files = manifest.files;
        const loaderEntry = files["wasm/loader.mjs"];
        if (!loaderEntry?.sha384) {
          throw new Error("viewer-manifest.json is missing wasm/loader.mjs integrity");
        }
        const jsRel = files["wasm/full/sorane_xml.js"]
          ? "wasm/full/sorane_xml.js"
          : "wasm/full/sorane_gov_xml.js";
        const wasmRel =
          manifest.wasm_file ||
          (files["wasm/full/sorane_xml_bg.wasm"]
            ? "wasm/full/sorane_xml_bg.wasm"
            : "wasm/full/sorane_gov_xml_bg.wasm");
        const jsEntry = files[jsRel];
        const wasmEntry = files[wasmRel];
        if (!jsEntry?.sha384 || !wasmEntry?.sha384) {
          throw new Error("viewer-manifest.json is missing @sorane/xml runtime integrity entries");
        }

        const expectedLoaderUrl = new URL("wasm/loader.mjs", assetBaseUrl).href;
        // Verify loader.mjs, glue JS, and WASM bytes via SRI + SubtleCrypto SHA-384 before execution.
        const [, , wasmBytes] = await Promise.all([
          fetchVerifiedBytes(expectedLoaderUrl, loaderEntry.sha384, "wasm/loader.mjs"),
          fetchVerifiedBytes(new URL(jsRel, assetBaseUrl).href, jsEntry.sha384, jsRel),
          fetchVerifiedBytes(new URL(wasmRel, assetBaseUrl).href, wasmEntry.sha384, wasmRel),
        ]);
        const wasmModule = await WebAssembly.compile(wasmBytes);
        const info: ViewerIntegrityInfo = {
          verified: true,
          schema: manifest.schema,
          manifestSha384: manifestIntegrity,
          wasmSha384: wasmEntry.sha384,
          wasmFile: wasmRel,
          loaderUrl: expectedLoaderUrl,
          viewsSha384: files["views.json"]?.sha384 || "",
          wasmModule,
        };
        state.viewerIntegrity = info;
        updateIntegrityBadge(
          "verified",
          t.integrityBadgeVerified(formatShortSri(info.wasmSha384)),
          `${t.integrityWasmLabel}: ${info.wasmSha384}\n${t.integrityManifestLabel}: ${info.manifestSha384}`,
        );
        return info;
      })().catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        lockViewerOnIntegrityFailure(msg);
        throw err;
      });
    }
    return integrityPromise;
  }

  async function ensureApi(): Promise<SoraneXmlRuntime> {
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
            "Viewer loaderUrl does not match verified viewer-manifest.json asset base",
          );
        }
        const mod = (await import(loaderUrl)) as SoraneXmlRuntime;
        const initFn = mod.initXml ?? mod.initGovXml;
        if (typeof initFn !== "function") {
          throw new Error("Missing @sorane/xml Wasm initializer export");
        }
        if (verified?.wasmModule) {
          await initFn({
            variant: "full",
            wasmModule: verified.wasmModule,
            wasmIntegrity: verified.wasmSha384,
          });
        } else {
          await initFn({ variant: "full" });
        }
        setStatus(t.readyWasm);
        return mod;
      })().catch((err: unknown) => {
        apiPromise = null;
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
        throw err;
      });
    }
    return apiPromise;
  }

  // --- Drawers: Paste XML, Custom xml_view, Supported Formats ---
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

  function renderViewPills(): void {
    viewsPills.textContent = "";
    const addPill = (label: string, prefix: string): void => {
      const span = document.createElement("span");
      span.className = "gxv-pill";
      span.textContent = `${prefix}: ${label}`;
      viewsPills.appendChild(span);
    };
    for (const v of state.bundledViews) addPill(v.id || "view", t.viewsBundled);
    for (const v of state.userViews) addPill(v.id || "view", t.viewsUser);
  }

  // Load site-bundled views.json (with SHA-384 verification when manifest is pinned).
  if (viewsUrl) {
    (async () => {
      try {
        if (!isSameOriginViewerUrl(viewsUrl)) {
          throw new Error("Viewer viewsUrl must be same-origin");
        }
        const verified = await verifyViewerIntegrity();
        let data: unknown;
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
            (v): v is CustomViewDef => Boolean(v) && typeof v === "object",
          );
          renderViewPills();
        }
      } catch {
        // Optional pre-bundled views fetch failure is non-fatal unless manifest verification locked the viewer.
      }
    })();
  } else if (manifestUrl && manifestIntegrity) {
    verifyViewerIntegrity().catch(() => {
      // Failure state is already surfaced via lockViewerOnIntegrityFailure.
    });
  }

  async function addCustomViewText(rawJson: string): Promise<void> {
    const api = await ensureApi();
    const res = JSON.parse(await api.validateViewJson(rawJson)) as {
      count?: number;
      ids?: string[];
    };
    const parsed = JSON.parse(rawJson) as CustomViewDef | CustomViewDef[];
    const items = Array.isArray(parsed) ? parsed : [parsed];
    state.userViews.push(...items);
    renderViewPills();
    setStatus(t.viewValidated(res.count ?? items.length, res.ids ?? []));
    if (state.current) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes: state.current.xslBytes,
        xslName: state.current.xslName,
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
        xslName: state.current.xslName,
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
      const list = JSON.parse(jsonStr) as Array<{
        priority?: number;
        id?: string;
        kind?: string;
        label?: string;
      }>;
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
          item.label ?? "",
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

  function renderBlockedAuditWorkspace(
    name: string,
    bytes: Uint8Array,
    securityAudit: SecurityAuditReport,
    errorMessage: string,
  ): void {
    state.current = null;
    workspaceEl!.hidden = false;
    workspaceEl!.textContent = "";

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
    workspaceEl!.appendChild(summary);

    const reportEl = buildSecurityAuditReport(securityAudit, t);
    if (reportEl) {
      workspaceEl!.appendChild(reportEl);
    }

    const errPanel = document.createElement("div");
    errPanel.className = "gxv-panel";
    const errText = document.createElement("p");
    errText.className = "gxv-audit";
    errText.textContent = `${t.errorPrefix}${errorMessage}`;
    errPanel.appendChild(errText);
    workspaceEl!.appendChild(errPanel);
  }

  async function disarmCurrentDocument(
    profile = state.cdrProfile,
  ): Promise<CdrDisarmResult & { readonly bytes: Uint8Array<ArrayBuffer> }> {
    const cur = state.current;
    if (!cur) {
      throw new Error("No document is currently loaded.");
    }
    const api = await ensureApi();
    if (typeof api.disarmDocumentJson !== "function") {
      throw new Error("CDR disarmDocumentJson is unavailable in this @sorane/xml runtime.");
    }
    const raw = await api.disarmDocumentJson(cur.bytes, { disarm: { profile } });
    const parsed = JSON.parse(raw) as Omit<CdrDisarmResult, "filename" | "mimeType">;
    const ext = String(parsed.extension || (cur.isZip ? "zip" : "xml")).replace(/^\./, "");
    const filename = `${baseStem(cur.name)}.disarmed.${ext}`;
    const mimeType = parsed.mime_type || "application/xml";
    const outputBytes =
      typeof parsed.output_base64 === "string" && parsed.output_base64
        ? decodeBase64Bytes(parsed.output_base64)
        : new Uint8Array();
    cur.cdrResult = { ...parsed, filename, mimeType };
    if (parsed.report && typeof parsed.report === "object") {
      cur.cdrReport = parsed.report;
    }
    return { ...parsed, filename, mimeType, bytes: outputBytes };
  }

  async function inspectPayload(payload: {
    readonly name: string;
    readonly bytes: Uint8Array<ArrayBuffer>;
    readonly xslBytes?: Uint8Array<ArrayBuffer>;
    readonly xslName?: string;
  }): Promise<void> {
    const { name, bytes, xslBytes, xslName } = payload;
    setStatus(t.parsing);
    let securityAudit: SecurityAuditReport | null = null;
    let cdrReport: CdrReport | null = null;
    let sha256: string | null = null;
    try {
      const api = await ensureApi();
      const views = activeViews();
      const hasViews = views.length > 0;
      const zip = isZipBytes(bytes, name);

      let doc: InspectedDoc | null = null;
      let markdown: string | null = null;
      let html = "";
      let svg = "";

      if (!hasViews && typeof api.processDocumentJson === "function") {
        try {
          const proc = JSON.parse(await api.processDocumentJson(bytes)) as {
            sha256?: string;
            security_audit?: SecurityAuditReport;
            disarm_report?: CdrReport;
            inspect_error?: string;
            document?: InspectedDoc;
            markdown?: string;
          };
          sha256 = typeof proc.sha256 === "string" ? proc.sha256 : null;
          if (proc.security_audit && typeof proc.security_audit === "object") {
            securityAudit = proc.security_audit;
          }
          if (proc.disarm_report && typeof proc.disarm_report === "object") {
            cdrReport = proc.disarm_report;
          }
          if (securityAudit?.blocked_by_strict_parser || (proc.inspect_error && !proc.document)) {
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
          // Fall back to discrete inspect APIs below if one-shot pipeline failed non-fatally.
        }
      }

      if (!securityAudit && typeof api.auditXmlSecurityJson === "function") {
        try {
          securityAudit = JSON.parse(await api.auditXmlSecurityJson(bytes)) as SecurityAuditReport;
        } catch {
          securityAudit = null;
        }
      }

      if (!cdrReport && hasViews && typeof api.processDocumentJson === "function") {
        try {
          const proc = JSON.parse(await api.processDocumentJson(bytes)) as {
            sha256?: string;
            disarm_report?: CdrReport;
          };
          sha256 = typeof proc.sha256 === "string" ? proc.sha256 : sha256;
          if (proc.disarm_report && typeof proc.disarm_report === "object") {
            cdrReport = proc.disarm_report;
          }
        } catch {
          // Non-fatal when custom view inspection succeeds.
        }
      }

      if (doc && markdown !== null && !hasViews) {
        [html, svg] = await Promise.all([api.inspectXmlHtml(bytes), api.inspectXmlSvg(bytes)]);
      } else {
        const [jsonText, htmlOut, markdownOut, svgOut] = await Promise.all([
          hasViews ? api.inspectXmlWithViewsJson(bytes, views) : api.inspectXmlJson(bytes),
          hasViews ? api.inspectXmlWithViewsHtml(bytes, views) : api.inspectXmlHtml(bytes),
          hasViews ? api.inspectXmlWithViewsMarkdown(bytes, views) : api.inspectXmlMarkdown(bytes),
          api.inspectXmlSvg(bytes),
        ]);
        doc = JSON.parse(jsonText) as InspectedDoc;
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
      let sigVerifications: SignatureVerification[] = [];
      if (
        !zip &&
        sigCount > 0 &&
        bytes.byteLength <= 16 * 1024 * 1024 &&
        typeof api.verifyXmlSignaturesJson === "function"
      ) {
        try {
          const verified = JSON.parse(await api.verifyXmlSignaturesJson(bytes));
          if (Array.isArray(verified)) {
            sigVerifications = verified as SignatureVerification[];
          }
        } catch {
          sigVerifications = [];
        }
      }

      let formDocs: FormDocEntry[] = [];
      if (zip) {
        try {
          const pkgJson = hasViews
            ? await api.renderPackageWithViewsJson(bytes, views)
            : await api.renderPackageJson(bytes);
          const pkg = JSON.parse(pkgJson) as { documents?: FormDocEntry[] };
          if (Array.isArray(pkg.documents)) {
            formDocs = pkg.documents;
          }
        } catch {
          formDocs = [];
        }
      } else if (xslBytes) {
        const renderedJson = hasViews
          ? await api.renderXmlWithXslWithViewsJson(bytes, xslBytes, views)
          : await api.renderXmlWithXslJson(bytes, xslBytes);
        const rendered = JSON.parse(renderedJson) as FormDocEntry;
        formDocs = [
          {
            ...rendered,
            path: xslName || rendered.path || name,
            title: rendered.title || doc.title || name,
          },
        ];
      }

      let inputSha384: string | null = null;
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
        viewerIntegrity: state.viewerIntegrity
          ? {
              schema: state.viewerIntegrity.schema,
              manifest_sha384: state.viewerIntegrity.manifestSha384,
              wasm_sha384: state.viewerIntegrity.wasmSha384,
              wasm_file: state.viewerIntegrity.wasmFile,
            }
          : null,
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
        cdrResult: null,
      };
      state.selectedFormIndex = 0;

      const sigInfo = summarizeSignatures(sigCount, sigVerifications, t);
      const matchMsg = matchInfo ? t.viewMatched(matchInfo) : "";
      const summaryLine = t.loadedSummary(name, doc.kind || "xml", sigInfo.statusNote);
      setStatus(matchMsg ? `${summaryLine} — ${matchMsg}` : summaryLine);
      renderWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`${t.errorPrefix}${msg}`, true);
      if (
        securityAudit &&
        Array.isArray(securityAudit.findings) &&
        securityAudit.findings.length > 0
      ) {
        renderBlockedAuditWorkspace(name, bytes, securityAudit, msg);
      }
    }
  }

  function getActiveTabDownload(): {
    readonly filename: string;
    readonly content: BlobPart;
    readonly mime: string;
  } | null {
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
          mime: "text/html;charset=utf-8",
        };
      }
      case "svg":
        return { filename: `${stem}.svg`, content: cur.svg, mime: "image/svg+xml;charset=utf-8" };
      case "markdown":
        return {
          filename: `${stem}.md`,
          content: cur.markdown,
          mime: "text/markdown;charset=utf-8",
        };
      case "json":
        return {
          filename: `${stem}.json`,
          content: cur.jsonText,
          mime: "application/json;charset=utf-8",
        };
      case "source":
        if (cur.isZip) return null;
        return { filename: cur.name, content: cur.bytes, mime: "application/xml;charset=utf-8" };
      default:
        return null;
    }
  }

  function renderWorkspace(): void {
    const cur = state.current;
    if (!cur) {
      workspaceEl!.hidden = true;
      workspaceEl!.textContent = "";
      return;
    }
    workspaceEl!.hidden = false;
    workspaceEl!.textContent = "";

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
      blobBadge.title = cur.viewerIntegrity
        ? `${t.integrityInputLabel}: ${cur.inputSha384}\n${t.integrityWasmLabel}: ${cur.viewerIntegrity.wasm_sha384}\n${t.integrityManifestLabel}: ${cur.viewerIntegrity.manifest_sha384}`
        : `${t.integrityInputLabel}: ${cur.inputSha384}`;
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
            res.report?.rewritten_count ?? 0,
          ),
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
          "text/html;charset=utf-8",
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
        // Clipboard permission denied; ignore silently.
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
    workspaceEl!.appendChild(summary);

    const auditReportEl = buildSecurityAuditReport(cur.securityAudit, t);
    if (auditReportEl) workspaceEl!.appendChild(auditReportEl);

    const cdrReportEl = buildCdrReportPanel(cur, state.cdrProfile, t);
    if (cdrReportEl) workspaceEl!.appendChild(cdrReportEl);

    const sigReportEl = buildSignatureVerificationPanel(cur.sigVerifications, t);
    if (sigReportEl) workspaceEl!.appendChild(sigReportEl);

    const tabs = [
      { id: "structured", label: t.tabStructured },
      {
        id: "form",
        label: cur.formDocs.length > 0 ? `${t.tabForm} (${cur.formDocs.length})` : t.tabForm,
      },
      { id: "svg", label: t.tabSvg },
      { id: "markdown", label: t.tabMarkdown },
      { id: "json", label: t.tabJson },
      { id: "source", label: t.tabSource },
    ];

    const tablist = document.createElement("div");
    tablist.className = "gxv-tablist";
    tablist.setAttribute("role", "tablist");

    const panelHost = document.createElement("div");
    const tabButtons = new Map<string, HTMLButtonElement>();
    const panels = new Map<string, HTMLDivElement>();

    function activateTab(tabId: string): void {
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
          const next = tabs[(idx + 1) % tabs.length]!;
          activateTab(next.id);
          tabButtons.get(next.id)?.focus();
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          const prev = tabs[(idx - 1 + tabs.length) % tabs.length]!;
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

    panels.get("structured")!.appendChild(toSafeFragment(cur.html));

    const formPanel = panels.get("form")!;
    if (cur.formDocs.length > 0) {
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
          renderFormIframe();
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
      function renderFormIframe(): void {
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
      }
      renderFormIframe();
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
          xslName: file.name,
        });
        state.activeTab = "form";
        renderWorkspace();
      });
      lbl.append(span, xslInput);
      empty.append(p, lbl);
      formPanel.appendChild(empty);
    }

    const svgPanel = panels.get("svg")!;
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
    panels.get("markdown")!.appendChild(mdPre);

    const jsonPre = document.createElement("pre");
    jsonPre.className = "gxv-code";
    jsonPre.textContent = cur.jsonText;
    panels.get("json")!.appendChild(jsonPre);

    const srcPre = document.createElement("pre");
    srcPre.className = "gxv-code";
    if (cur.isZip) {
      const entries = Array.isArray(cur.doc.package_entries) ? cur.doc.package_entries : [];
      const lines = [
        t.zipSourceNote(entries.length),
        "",
        ...entries.map((e) => `${e.path}  (${e.kind_hint}, ${formatBytes(e.size_bytes ?? 0)})`),
      ];
      srcPre.textContent = lines.join("\n");
    } else {
      const decoded = new TextDecoder("utf-8", { fatal: false }).decode(cur.bytes);
      srcPre.textContent =
        decoded.length > MAX_SOURCE_PREVIEW_CHARS
          ? decoded.slice(0, MAX_SOURCE_PREVIEW_CHARS) + t.sourceTruncated
          : decoded;
    }
    panels.get("source")!.appendChild(srcPre);

    workspaceEl!.append(tablist, panelHost);
    activateTab(state.activeTab);
  }

  async function handleFiles(fileList: FileList | readonly File[]): Promise<void> {
    const files = [...fileList];
    if (files.length === 0) return;
    hideNotice();

    const officeFile = files.find((f) => OFFICE_EXT_RE.test(f.name));
    if (officeFile && files.length === 1) {
      showNotice(
        t.officeTitle(officeFile.name),
        t.officeBody,
        docsUrl || undefined,
        docsUrl ? t.officeOpen : undefined,
      );
      return;
    }

    const pdfFile = files.find((f) => PDF_EXT_RE.test(f.name));
    if (pdfFile && files.length === 1) {
      showNotice(
        t.pdfTitle(pdfFile.name),
        t.pdfBody,
        standaloneViewerUrl || undefined,
        standaloneViewerUrl ? t.pdfOpen : undefined,
      );
      return;
    }

    const jsonFiles = files.filter((f) => JSON_EXT_RE.test(f.name));
    const xslFiles = files.filter((f) => XSL_EXT_RE.test(f.name));
    const docFiles = files.filter(
      (f) =>
        !JSON_EXT_RE.test(f.name) &&
        !XSL_EXT_RE.test(f.name) &&
        !OFFICE_EXT_RE.test(f.name) &&
        !PDF_EXT_RE.test(f.name),
    );

    for (const jf of jsonFiles) {
      try {
        await addCustomViewText(await jf.text());
      } catch (err) {
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
        return;
      }
    }

    let xslBytes: Uint8Array<ArrayBuffer> | undefined;
    let xslName: string | undefined;
    if (xslFiles.length > 0) {
      xslBytes = new Uint8Array(await xslFiles[0]!.arrayBuffer());
      xslName = xslFiles[0]!.name;
    }

    if (docFiles.length > 0) {
      const target = docFiles[0]!;
      const bytes = new Uint8Array(await target.arrayBuffer());
      if (
        bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d
      ) {
        showNotice(
          t.pdfTitle(target.name),
          t.pdfBody,
          standaloneViewerUrl || undefined,
          standaloneViewerUrl ? t.pdfOpen : undefined,
        );
        return;
      }
      await inspectPayload({ name: target.name, bytes, xslBytes, xslName });
    } else if (xslBytes && state.current && !state.current.isZip) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes,
        xslName,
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
    renderWorkspace,
  });
  setStatus(t.readyWasm);
}
