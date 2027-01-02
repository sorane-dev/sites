export interface ArtifactDigestResult {
  readonly format: "sorane-tree-v1";
  readonly files: number;
  readonly sha256: string;
}

export function artifactDigest(root: string): Promise<ArtifactDigestResult>;
