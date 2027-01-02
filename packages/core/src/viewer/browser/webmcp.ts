// SPDX-License-Identifier: MIT

import type { CdrDisarmResult, ViewerState } from "./types.ts";

interface WebMcpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly annotations: { readonly readOnlyHint: boolean };
  readonly execute: (args?: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

interface ModelContextLike {
  registerTool?: (tool: WebMcpToolDefinition) => void;
}

interface ViewerWebMcpGlobals {
  __soraneGovXmlViewerWebMcpBound?: boolean;
  soraneGovXmlViewerTools?: {
    readonly webMcpRegistered: boolean;
    readonly listTools: () => readonly Omit<WebMcpToolDefinition, "execute">[];
    readonly invokeTool: (
      name: string,
      args?: Record<string, unknown>,
    ) => Promise<Record<string, unknown>>;
    readonly getStateSnapshot: () => Record<string, unknown>;
  };
}

export function registerViewerWebMcpTools(opts: {
  readonly root: HTMLElement;
  readonly state: ViewerState;
  readonly disarmCurrentDocument: (
    profile?: string,
  ) => Promise<CdrDisarmResult & { bytes: Uint8Array }>;
  readonly renderWorkspace: () => void;
}): void {
  const globals = globalThis as unknown as ViewerWebMcpGlobals;
  if (globals.__soraneGovXmlViewerWebMcpBound) return;
  globals.__soraneGovXmlViewerWebMcpBound = true;

  const { root, state, disarmCurrentDocument, renderWorkspace } = opts;

  const tools: WebMcpToolDefinition[] = [
    {
      name: "gov_xml_get_document_summary",
      description:
        "Return metadata, format kind, title, SHA-256, and field/section counts for the XML/SVG/ZIP document loaded locally in gov-xml-viewer.",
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
          package_entry_count: Array.isArray(cur.doc?.package_entries)
            ? cur.doc.package_entries.length
            : 0,
          cdr_report: cur.cdrReport ?? null,
        };
      },
    },
    {
      name: "gov_xml_get_security_audit",
      description:
        "Return the offline XXE, XInclude, XSLT, encoding, ZIP, and XSW static security audit report for the loaded document.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const cur = state.current;
        if (!cur) return { ok: false, error: "No document is currently loaded." };
        return {
          ok: true,
          file_name: cur.name,
          sha256: cur.sha256 ?? null,
          security_audit: cur.securityAudit ?? null,
        };
      },
    },
    {
      name: "gov_xml_get_signature_verification",
      description:
        "Return the offline XMLDSig and RFC 3161 timestamp verification report for the loaded document.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const cur = state.current;
        if (!cur) return { ok: false, error: "No document is currently loaded." };
        return {
          ok: true,
          file_name: cur.name,
          sha256: cur.sha256 ?? null,
          signatures: cur.sigVerifications ?? [],
        };
      },
    },
    {
      name: "gov_xml_disarm_current_document",
      description:
        "Run local Content Disarm & Reconstruction (CDR) on the loaded XML, SVG, or ZIP document and return the before/after SHA-256 report.",
      inputSchema: {
        type: "object",
        properties: {
          profile: {
            type: "string",
            enum: ["gov_document", "strict", "ai_ingest"],
            description: "CDR policy profile (default: gov_document).",
          },
          include_output_base64: {
            type: "boolean",
            description:
              "Include Base64-encoded disarmed bytes in the tool response (default: false).",
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      execute: async (args = {}) => {
        const allowedProfiles = new Set(["gov_document", "strict", "ai_ingest"]);
        const requestedProfile = args.profile === undefined ? state.cdrProfile : args.profile;
        if (typeof requestedProfile !== "string" || !allowedProfiles.has(requestedProfile)) {
          return { ok: false, error: "Invalid CDR profile" };
        }
        try {
          const disarmed = await disarmCurrentDocument(requestedProfile);
          renderWorkspace();
          const response: Record<string, unknown> = {
            ok: true,
            filename: disarmed.filename,
            kind: disarmed.kind,
            mime_type: disarmed.mimeType,
            extension: disarmed.extension,
            report: disarmed.report ?? null,
          };
          if (
            args.include_output_base64 === true &&
            root.dataset.webmcpAllowExport === "true" &&
            typeof disarmed.output_base64 === "string"
          ) {
            response.output_base64 = disarmed.output_base64;
          }
          return response;
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      },
    },
  ];

  const toolMap = new Map(tools.map((tool) => [tool.name, tool]));
  let webMcpRegistered = false;
  try {
    const docWithMc = document as unknown as { modelContext?: ModelContextLike };
    const navWithMc = navigator as unknown as { modelContext?: ModelContextLike };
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
    listTools: () =>
      tools.map(({ name, description, inputSchema, annotations }) => ({
        name,
        description,
        inputSchema,
        annotations,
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
      webMcpRegistered,
    }),
  };
}
