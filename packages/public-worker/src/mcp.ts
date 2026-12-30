import type { Manifest } from "../../ssg-worker/src/manifest.ts";
import { safePath, sha256 } from "../../ssg-worker/src/artifacts.ts";
import {
  DEFAULT_MCP_SERVER_VERSION,
  handleJsonRpcMcpRequest,
  isCloudflareReservedPath,
  isReadableResourceType,
  type McpTextFile,
} from "../../core/src/mcp-protocol.ts";

const SHA256 = /^[0-9a-f]{64}$/;

async function readManifestTextFile(
  env: Pick<SoranePublicEnv, "BUILDS">,
  manifest: Manifest,
  path: string,
): Promise<McpTextFile | null> {
  if (!safePath(path) || isCloudflareReservedPath(path)) return null;
  const file = manifest.files.find((f) => f.path === path);
  if (!file || !isReadableResourceType(file.type, file.path)) return null;
  if (
    !SHA256.test(file.digest) ||
    !Number.isSafeInteger(file.bytes) ||
    file.bytes < 0 ||
    file.bytes > 1048576
  ) {
    return null;
  }
  const blob = await env.BUILDS.get(`blobs/${file.digest}`);
  if (!blob || blob.size !== file.bytes) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (sha256(bytes) !== file.digest) return null;
  return {
    text: new TextDecoder("utf-8").decode(bytes),
    mimeType: file.type.split(";")[0]!.trim(),
  };
}

export async function handleMcpRequest(
  request: Request,
  env: Pick<SoranePublicEnv, "BUILDS">,
  siteId: string,
  manifest: Manifest,
): Promise<Response> {
  return handleJsonRpcMcpRequest(request, {
    siteId,
    serverName: "sorane-public-mcp",
    serverVersion: DEFAULT_MCP_SERVER_VERSION,
    readTextFile: (relPath) => readManifestTextFile(env, manifest, relPath),
    async listResources() {
      return manifest.files
        .filter((f) => isReadableResourceType(f.type, f.path))
        .map((f) => ({
          uri: `sorane://${siteId}/${f.path}`,
          name: f.path,
          mimeType: f.type.split(";")[0]!.trim(),
        }));
    },
    async getUsagePolicyPayload() {
      const odrl = manifest.usagePolicy?.odrlPath
        ? await readManifestTextFile(env, manifest, manifest.usagePolicy.odrlPath)
        : null;
      const tdmrep = await readManifestTextFile(env, manifest, ".well-known/tdmrep.json");
      const parseOptional = (raw: McpTextFile | null): unknown => {
        if (!raw) return null;
        try {
          return JSON.parse(raw.text);
        } catch {
          return null;
        }
      };
      return {
        usagePolicy: manifest.usagePolicy ?? null,
        odrl: parseOptional(odrl),
        tdmrep: parseOptional(tdmrep),
      };
    },
  });
}
