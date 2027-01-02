export const POLICY = "sorane-workers-content-v1";
export type ManifestPathPolicy = {
  location: string;
  tdmReservation?: 0 | 1;
  tdmPolicy?: string;
  contentSignal?: string;
};
export type ManifestUsagePolicy = {
  schema: 1;
  tdmReservation?: 0 | 1;
  tdmPolicy?: string;
  contentSignal?: string;
  odrlPath?: string;
  pathPolicies?: ManifestPathPolicy[];
};
export type Manifest = {
  schema: 1;
  policy: string;
  engine: string;
  repository: string;
  commit: string;
  tree: string;
  baseUrl: string;
  draft?: { schema: 1; digest: string };
  contact?: { schema: 1; page: string };
  usagePolicy?: ManifestUsagePolicy;
  mcp?: { schema: 1; enabled: true };
  websubHub?: string;
  files: { path: string; digest: string; bytes: number; type: string }[];
};
