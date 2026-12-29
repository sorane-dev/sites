/**
 * Authoritative cryptographic inventory & CBOM drift gate for sorane.
 * Aligned with ONCD/NSA/CISA PQC & CNSA 2.0 readiness guidance:
 * - Track every cryptographic hash, MAC, asymmetric/JWS, and protocol boundary.
 * - Explicitly quarantine & justify any legacy SHA-1 usage (e.g., Git object IDs).
 * - Update cbom.json in the same PR whenever this inventory changes.
 */
export interface HashAlgorithmSpec {
  readonly bomRef: string;
  readonly name: string;
  /** Argument passed to `crypto.createHash()` (lowercase node/WebCrypto token) */
  readonly nodeName: string;
  readonly description: string;
  readonly oid: string;
  readonly role: string;
  readonly nistQuantumSecurityLevel: number;
  readonly classicalSecurityLevel: number;
  readonly cnsa2Compliant: boolean;
}

export interface LegacyExemption {
  readonly bomRef: string;
  readonly algorithm: string;
  readonly primitive: "hash" | "mac" | "signature";
  readonly oid: string;
  /** Exact repository-relative path where this legacy primitive is strictly scoped. */
  readonly path: string;
  readonly reason: string;
  readonly migrationTarget: string;
}

export interface CryptographicInventoryEntry {
  readonly bomRef: string;
  readonly name: string;
  readonly assetType: "algorithm" | "protocol";
  readonly primitive?: "hash" | "mac" | "signature";
  readonly oid?: string;
  readonly role: string;
  readonly description: string;
  readonly nistQuantumSecurityLevel?: number;
  readonly pqcMigrationTarget?: string;
  readonly scopePath?: string;
}

export const SUPPORTED_HASH_ALGORITHMS: readonly HashAlgorithmSpec[] = [
  {
    bomRef: "sorane-crypto-sha256",
    name: "SHA-256",
    nodeName: "sha256",
    description:
      "Node.js crypto.createHash('sha256') and Web Crypto SHA-256 for font cache keys, search/artifact integrity, CSRF digests, and PKCE.",
    oid: "2.16.840.1.101.3.4.2.1",
    role: "integrity",
    nistQuantumSecurityLevel: 2,
    classicalSecurityLevel: 128,
    cnsa2Compliant: false,
  },
  {
    bomRef: "sorane-crypto-sha384",
    name: "SHA-384",
    nodeName: "sha384",
    description:
      "CNSA 2.0 compliant SHA-384 for dataset checksum verification and release digest sidecars (.sha384).",
    oid: "2.16.840.1.101.3.4.2.2",
    role: "integrity-cnsa2",
    nistQuantumSecurityLevel: 4,
    classicalSecurityLevel: 192,
    cnsa2Compliant: true,
  },
  {
    bomRef: "sorane-crypto-sha512",
    name: "SHA-512",
    nodeName: "sha512",
    description:
      "High-margin SHA-512 for dataset distribution checksum verification.",
    oid: "2.16.840.1.101.3.4.2.3",
    role: "integrity-cnsa2",
    nistQuantumSecurityLevel: 5,
    classicalSecurityLevel: 256,
    cnsa2Compliant: true,
  },
] as const;

export const LEGACY_EXEMPTIONS: readonly LegacyExemption[] = [
  {
    bomRef: "sorane-legacy-git-sha1",
    algorithm: "sha1",
    primitive: "hash",
    oid: "1.3.14.3.2.26",
    path: "packages/ssg-worker/src/artifacts.ts",
    reason:
      "Cloudflare Workers Git Artifacts RPC identifies immutable tree/blob objects by 40-hex Git SHA-1 OIDs; retained strictly as non-secret transport framing.",
    migrationTarget: "Git SHA-256 object format when upstream artifact service supports it",
  },
] as const;

export const ADDITIONAL_CRYPTO_INVENTORY: readonly CryptographicInventoryEntry[] = [
  {
    bomRef: "sorane-crypto-hmac-sha384",
    name: "HMAC-SHA-384",
    assetType: "algorithm",
    primitive: "mac",
    oid: "1.2.840.113549.2.10",
    role: "pseudonymization",
    description:
      "HMAC-SHA-384 (CONTACT_IP_PEPPER) for privacy-preserving rate-limit bucket hashing in public-worker.",
    nistQuantumSecurityLevel: 4,
    pqcMigrationTarget: "Retain HMAC-SHA-384 / KMAC256 (CNSA 2.0 symmetric strength)",
  },
  {
    bomRef: "sorane-crypto-ecdsa-es256",
    name: "ECDSA-P256-SHA256",
    assetType: "algorithm",
    primitive: "signature",
    oid: "1.2.840.10045.4.3.2",
    role: "oidc-auth-legacy-quantum-vulnerable",
    description:
      "ES256 JWS assertion & ID-token verification in vendored masanork/mikaki OIDC client (NIST IR 8547 deprecation track).",
    nistQuantumSecurityLevel: 0,
    pqcMigrationTarget: "ML-DSA-87 / ML-DSA-65 (CNSA 2.0) + ES384 transition in upstream masanork/mikaki",
    scopePath: "packages/admin-worker/vendor/mikaki/oidc.ts",
  },
  {
    bomRef: "sorane-protocol-cf-edge-tls",
    name: "TLS 1.3 + X25519MLKEM768",
    assetType: "protocol",
    role: "transport-pqc-hybrid",
    description:
      "Cloudflare Edge HTTPS transport configured for TLS 1.3 minimum, HSTS, and hybrid post-quantum key agreement (X25519MLKEM768), audited via Logpush ClientSSLProtocol/ClientSSLCipher.",
    pqcMigrationTarget: "ML-KEM-1024 / X25519MLKEM768",
  },
  {
    bomRef: "sorane-protocol-c2patool",
    name: "C2PA (delegated c2patool)",
    assetType: "protocol",
    role: "provenance-delegated",
    description:
      "Optional media & document Content Credentials (JPEG/PNG/WebP/AVIF/SVG/PDF) delegated to external SHA-256-pinned c2patool, paired with CNSA 2.0 SHA-384 + hybrid PQC sorane-provenance-manifest/1 co-signing.",
    pqcMigrationTarget: "Dual-layer hybrid Ed25519 + ML-DSA-87 provenance co-signing today; native C2PA ML-DSA once standardized",
  },
  {
    bomRef: "sorane-crypto-ed25519",
    name: "Ed25519",
    assetType: "algorithm",
    primitive: "signature",
    oid: "1.3.101.112",
    role: "viewer-manifest-signature",
    description:
      "Detached Ed25519 keygen, signing, and verification for sorane-viewer-signature/1 viewer and provenance manifests (pairable with ML-DSA-65/87 in hybrid envelopes).",
    nistQuantumSecurityLevel: 0,
    pqcMigrationTarget: "Hybrid Ed25519 + ML-DSA-87 (FIPS 204 / CNSA 2.0)",
    scopePath: "packages/core/src/viewer/viewer-signature.ts",
  },
  {
    bomRef: "sorane-crypto-mldsa65",
    name: "ML-DSA-65",
    assetType: "algorithm",
    primitive: "signature",
    oid: "2.16.840.1.101.3.4.3.18",
    role: "manifest-signature-pqc",
    description:
      "Algorithm-agile FIPS 204 ML-DSA-65 detached viewer & provenance manifest signature envelope and keygen support via native Node 24+ crypto or custom verifier.",
    nistQuantumSecurityLevel: 3,
    pqcMigrationTarget: "FIPS 204 ML-DSA-65 / ML-DSA-87 (CNSA 2.0)",
    scopePath: "packages/core/src/viewer/viewer-signature.ts",
  },
  {
    bomRef: "sorane-crypto-mldsa87",
    name: "ML-DSA-87",
    assetType: "algorithm",
    primitive: "signature",
    oid: "2.16.840.1.101.3.4.3.19",
    role: "viewer-manifest-signature-pqc",
    description:
      "Algorithm-agile FIPS 204 ML-DSA-87 (CNSA 2.0) detached viewer & provenance manifest signature envelope and keygen support via native Node 24+ crypto or custom verifier.",
    nistQuantumSecurityLevel: 5,
    pqcMigrationTarget: "CNSA 2.0 compliant target algorithm",
    scopePath: "packages/core/src/viewer/viewer-signature.ts",
  },
] as const;

export const BANNED_HASH_ALGORITHMS = new Set([
  "md4",
  "md5",
  "sha1",
  "ripemd160",
]);

export const BANNED_MAC_ALGORITHMS = new Set([
  "md5",
  "sha1",
  "hmac-md5",
  "hmac-sha1",
]);

export const BANNED_JWS_ALGORITHMS = new Set([
  "none",
  "HS256",
  "HS384",
  "HS512",
  "RS256",
]);
