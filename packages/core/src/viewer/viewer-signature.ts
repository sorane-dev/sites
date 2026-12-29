import { createPrivateKey, createPublicKey, sign as cryptoSign, verify as cryptoVerify, type KeyObject } from "node:crypto";
import { computeSha384Sri, isValidSha384Sri, VIEWER_MANIFEST_SCHEMA } from "./viewer-integrity.ts";

export const VIEWER_SIGNATURE_SCHEMA = "sorane-viewer-signature/1" as const;

export type ViewerSignatureAlgorithm = "Ed25519" | "ML-DSA-65" | "ML-DSA-87";

const SUPPORTED_ALGS = new Set<ViewerSignatureAlgorithm>(["Ed25519", "ML-DSA-65", "ML-DSA-87"]);
const SAFE_KEY_ID_RE = /^[A-Za-z0-9._:@/-]{1,128}$/;

export interface ViewerManifestSignatureEntry {
  readonly alg: ViewerSignatureAlgorithm;
  readonly key_id: string;
  readonly public_key_spki_b64: string;
  readonly signature_b64: string;
}

export interface ViewerManifestSignatureEnvelope {
  readonly schema: typeof VIEWER_SIGNATURE_SCHEMA;
  readonly manifest_schema: typeof VIEWER_MANIFEST_SCHEMA;
  readonly manifest_sha384: string;
  readonly signed_at: string;
  readonly signatures: readonly ViewerManifestSignatureEntry[];
}

export interface TrustedViewerPublicKey {
  readonly keyId?: string;
  readonly alg: ViewerSignatureAlgorithm;
  /** PEM-encoded SubjectPublicKeyInfo (`-----BEGIN PUBLIC KEY-----...`) or base64-encoded SPKI DER. */
  readonly publicKey: string;
}

export interface SignViewerManifestEntryInput {
  readonly alg: ViewerSignatureAlgorithm;
  readonly keyId: string;
  /** PEM-encoded PKCS#8 private key (for native Node signing) or optional custom signer. */
  readonly privateKeyPem?: string;
  /** Optional base64 SPKI DER or PEM public key (required when using custom `sign`). */
  readonly publicKey?: string;
  /** Optional custom signing callback (e.g. delegating ML-DSA-65/87 to sorane-trust or HSM). */
  readonly sign?: (payload: Uint8Array) => Uint8Array | Promise<Uint8Array>;
}

export interface VerifyViewerSignatureOptions {
  /** When true, every trusted key matching a signature algorithm (or all specified `requiredAlgorithms`) must verify. */
  readonly requireAllAlgorithms?: readonly ViewerSignatureAlgorithm[];
  /** Optional custom verifier callback (e.g. for ML-DSA-65/87 on runtimes without native OpenSSL ML-DSA). */
  readonly customVerify?: (
    alg: ViewerSignatureAlgorithm,
    payload: Uint8Array,
    signature: Uint8Array,
    publicKeySpkiDer: Uint8Array,
  ) => boolean | Promise<boolean>;
}

export interface ViewerSignatureVerificationResult {
  readonly ok: boolean;
  readonly manifestSha384: string;
  readonly verifiedSignatures: ReadonlyArray<{
    readonly alg: ViewerSignatureAlgorithm;
    readonly keyId: string;
  }>;
  readonly errors: readonly string[];
}

/**
 * Domain-separated signing payload binding schema + manifest SHA-384 + exact raw manifest bytes.
 * Prevents cross-protocol signature replay and catches any whitespace/encoding alteration.
 */
export function buildViewerSignaturePayload(manifestBytes: Uint8Array, manifestSha384?: string): Uint8Array {
  const sri = manifestSha384 ?? computeSha384Sri(manifestBytes);
  const prefix = new TextEncoder().encode(`${VIEWER_SIGNATURE_SCHEMA}\n${sri}\n`);
  const out = new Uint8Array(prefix.byteLength + manifestBytes.byteLength);
  out.set(prefix, 0);
  out.set(manifestBytes, prefix.byteLength);
  return out;
}

function normalizeSpkiDer(keyPemOrB64: string): Uint8Array {
  const trimmed = keyPemOrB64.trim();
  if (trimmed.includes("-----BEGIN")) {
    const keyObj = createPublicKey(trimmed);
    return new Uint8Array(keyObj.export({ type: "spki", format: "der" }) as Buffer);
  }
  const der = Buffer.from(trimmed, "base64");
  if (der.length === 0) {
    throw new Error("Invalid base64 SPKI public key");
  }
  return new Uint8Array(der);
}

function spkiDerToBase64(der: Uint8Array): string {
  return Buffer.from(der).toString("base64");
}

function constantTimeBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

function parseTrustedPublicKey(trusted: TrustedViewerPublicKey): {
  keyId?: string;
  alg: ViewerSignatureAlgorithm;
  spkiDer: Uint8Array;
  spkiB64: string;
  keyObj?: KeyObject;
} {
  if (!SUPPORTED_ALGS.has(trusted.alg)) {
    throw new Error(`Unsupported signature algorithm: ${String(trusted.alg)}`);
  }
  const spkiDer = normalizeSpkiDer(trusted.publicKey);
  let keyObj: KeyObject | undefined;
  try {
    keyObj = createPublicKey({ key: Buffer.from(spkiDer), format: "der", type: "spki" });
  } catch {
    // Allow non-native algorithms (e.g., ML-DSA-87 on Node 22) to verify via `customVerify`.
  }
  return {
    keyId: trusted.keyId,
    alg: trusted.alg,
    spkiDer,
    spkiB64: spkiDerToBase64(spkiDer),
    keyObj,
  };
}

/**
 * Produce a detached `sorane-viewer-signature/1` envelope over raw `viewer-manifest.json`
 * or `site-viewer-manifest.json` bytes. Supports single Ed25519 or hybrid Ed25519 + ML-DSA signatures.
 */
export async function signViewerManifest(
  manifestBytes: Uint8Array,
  signers: readonly SignViewerManifestEntryInput[],
  opts?: { readonly signedAt?: string },
): Promise<ViewerManifestSignatureEnvelope> {
  if (signers.length === 0) {
    throw new Error("signViewerManifest requires at least one signer");
  }
  const manifestSha384 = computeSha384Sri(manifestBytes);
  const payload = buildViewerSignaturePayload(manifestBytes, manifestSha384);
  const entries: ViewerManifestSignatureEntry[] = [];

  for (const signer of signers) {
    if (!SUPPORTED_ALGS.has(signer.alg)) {
      throw new Error(`Unsupported viewer signature algorithm: ${String(signer.alg)}`);
    }
    if (!SAFE_KEY_ID_RE.test(signer.keyId)) {
      throw new Error(`Invalid signer keyId: ${signer.keyId}`);
    }

    let spkiDer: Uint8Array;
    let sigBytes: Uint8Array;

    if (signer.sign) {
      if (!signer.publicKey) {
        throw new Error(`Signer "${signer.keyId}" with custom sign callback must provide publicKey`);
      }
      spkiDer = normalizeSpkiDer(signer.publicKey);
      sigBytes = new Uint8Array(await signer.sign(payload));
    } else {
      if (!signer.privateKeyPem) {
        throw new Error(`Signer "${signer.keyId}" requires privateKeyPem or custom sign callback`);
      }
      const privKey = createPrivateKey(signer.privateKeyPem);
      const pubKey = createPublicKey(privKey);
      spkiDer = new Uint8Array(pubKey.export({ type: "spki", format: "der" }) as Buffer);
      sigBytes = new Uint8Array(cryptoSign(null, Buffer.from(payload), privKey));
    }

    entries.push({
      alg: signer.alg,
      key_id: signer.keyId,
      public_key_spki_b64: spkiDerToBase64(spkiDer),
      signature_b64: Buffer.from(sigBytes).toString("base64"),
    });
  }

  return {
    schema: VIEWER_SIGNATURE_SCHEMA,
    manifest_schema: VIEWER_MANIFEST_SCHEMA,
    manifest_sha384: manifestSha384,
    signed_at: opts?.signedAt ?? new Date().toISOString(),
    signatures: entries,
  };
}

/**
 * Verify a detached `sorane-viewer-signature/1` envelope against caller-pinned trusted public keys (fail-closed).
 * Never trusts an embedded `public_key_spki_b64` unless it byte-matches a pinned entry in `trustedKeys`.
 */
export async function verifyViewerManifestSignature(
  manifestBytes: Uint8Array,
  rawEnvelope: unknown,
  trustedKeys: readonly TrustedViewerPublicKey[],
  opts?: VerifyViewerSignatureOptions,
): Promise<ViewerSignatureVerificationResult> {
  const actualSha384 = computeSha384Sri(manifestBytes);
  const errors: string[] = [];
  const verifiedSignatures: { alg: ViewerSignatureAlgorithm; keyId: string }[] = [];

  if (trustedKeys.length === 0) {
    return {
      ok: false,
      manifestSha384: actualSha384,
      verifiedSignatures,
      errors: ["No trusted public keys provided for signature verification"],
    };
  }

  if (!rawEnvelope || typeof rawEnvelope !== "object") {
    return {
      ok: false,
      manifestSha384: actualSha384,
      verifiedSignatures,
      errors: ["Signature envelope is not a JSON object"],
    };
  }

  const env = rawEnvelope as Partial<ViewerManifestSignatureEnvelope>;
  if (env.schema !== VIEWER_SIGNATURE_SCHEMA) {
    errors.push(`Unsupported signature schema: ${String(env.schema)}`);
  }
  if (env.manifest_schema !== VIEWER_MANIFEST_SCHEMA) {
    errors.push(`Unsupported manifest schema in signature: ${String(env.manifest_schema)}`);
  }
  if (typeof env.manifest_sha384 !== "string" || !isValidSha384Sri(env.manifest_sha384)) {
    errors.push("Signature envelope has invalid manifest_sha384");
  } else if (env.manifest_sha384 !== actualSha384) {
    errors.push(`Signature manifest_sha384 mismatch: expected ${env.manifest_sha384}, actual ${actualSha384}`);
  }
  if (!Array.isArray(env.signatures) || env.signatures.length === 0) {
    errors.push("Signature envelope contains no signatures");
  }
  if (errors.length > 0) {
    return { ok: false, manifestSha384: actualSha384, verifiedSignatures, errors };
  }

  const parsedTrusted = trustedKeys.map(parseTrustedPublicKey);
  const payload = buildViewerSignaturePayload(manifestBytes, actualSha384);

  for (const sig of env.signatures!) {
    if (!sig || typeof sig !== "object") {
      errors.push("Malformed signature entry");
      continue;
    }
    if (!SUPPORTED_ALGS.has(sig.alg)) {
      errors.push(`Unsupported signature algorithm in envelope: ${String(sig.alg)}`);
      continue;
    }
    if (typeof sig.key_id !== "string" || !SAFE_KEY_ID_RE.test(sig.key_id)) {
      errors.push("Malformed signature key_id");
      continue;
    }
    if (typeof sig.public_key_spki_b64 !== "string" || typeof sig.signature_b64 !== "string") {
      errors.push(`Signature "${sig.key_id}" missing public_key_spki_b64 or signature_b64`);
      continue;
    }
    const envSpkiDer = new Uint8Array(Buffer.from(sig.public_key_spki_b64, "base64"));
    const matchingKey = parsedTrusted.find(
      (tk) =>
        tk.alg === sig.alg &&
        (tk.keyId === undefined || tk.keyId === sig.key_id) &&
        constantTimeBytesEqual(tk.spkiDer, envSpkiDer),
    );
    if (!matchingKey) {
      continue;
    }
    const sigBytes = new Uint8Array(Buffer.from(sig.signature_b64, "base64"));
    let valid = false;
    try {
      if (opts?.customVerify && (!matchingKey.keyObj || sig.alg !== "Ed25519")) {
        valid = await opts.customVerify(sig.alg, payload, sigBytes, matchingKey.spkiDer);
      } else if (matchingKey.keyObj) {
        valid = cryptoVerify(null, Buffer.from(payload), matchingKey.keyObj, Buffer.from(sigBytes));
      } else if (opts?.customVerify) {
        valid = await opts.customVerify(sig.alg, payload, sigBytes, matchingKey.spkiDer);
      } else {
        errors.push(`No verifier available for algorithm ${sig.alg} on this runtime`);
        continue;
      }
    } catch (err) {
      errors.push(`Signature verification error for ${sig.key_id}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    if (!valid) {
      errors.push(`Invalid cryptographic signature for key "${sig.key_id}" (${sig.alg})`);
    } else {
      verifiedSignatures.push({ alg: sig.alg, keyId: sig.key_id });
    }
  }

  if (verifiedSignatures.length === 0) {
    if (errors.length === 0) {
      errors.push("No signature in envelope matched any pinned trusted public key");
    }
    return { ok: false, manifestSha384: actualSha384, verifiedSignatures, errors };
  }

  if (opts?.requireAllAlgorithms && opts.requireAllAlgorithms.length > 0) {
    const verifiedAlgs = new Set(verifiedSignatures.map((s) => s.alg));
    for (const reqAlg of opts.requireAllAlgorithms) {
      if (!verifiedAlgs.has(reqAlg)) {
        errors.push(`Required signature algorithm not satisfied: ${reqAlg}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    manifestSha384: actualSha384,
    verifiedSignatures,
    errors,
  };
}

/**
 * Synchronous variant of `verifyViewerManifestSignature` using Node's native `crypto.verify`
 * (Ed25519 on Node 22+, ML-DSA-65/87 on Node 24+). Intended for synchronous `sorane validate`
 * and `sorane build` fail-closed signature verification.
 */
export function verifyViewerManifestSignatureSync(
  manifestBytes: Uint8Array,
  rawEnvelope: unknown,
  trustedKeys: readonly TrustedViewerPublicKey[],
  opts?: { readonly requireAllAlgorithms?: readonly ViewerSignatureAlgorithm[] },
): ViewerSignatureVerificationResult {
  const actualSha384 = computeSha384Sri(manifestBytes);
  const errors: string[] = [];
  const verifiedSignatures: { alg: ViewerSignatureAlgorithm; keyId: string }[] = [];

  if (trustedKeys.length === 0) {
    return {
      ok: false,
      manifestSha384: actualSha384,
      verifiedSignatures,
      errors: ["No trusted public keys provided for signature verification"],
    };
  }
  if (!rawEnvelope || typeof rawEnvelope !== "object") {
    return {
      ok: false,
      manifestSha384: actualSha384,
      verifiedSignatures,
      errors: ["Signature envelope is not a JSON object"],
    };
  }
  const env = rawEnvelope as Partial<ViewerManifestSignatureEnvelope>;
  if (env.schema !== VIEWER_SIGNATURE_SCHEMA) {
    errors.push(`Unsupported signature schema: ${String(env.schema)}`);
  }
  if (env.manifest_schema !== VIEWER_MANIFEST_SCHEMA) {
    errors.push(`Unsupported manifest schema in signature: ${String(env.manifest_schema)}`);
  }
  if (typeof env.manifest_sha384 !== "string" || !isValidSha384Sri(env.manifest_sha384)) {
    errors.push("Signature envelope has invalid manifest_sha384");
  } else if (env.manifest_sha384 !== actualSha384) {
    errors.push(`Signature manifest_sha384 mismatch: expected ${env.manifest_sha384}, actual ${actualSha384}`);
  }
  if (!Array.isArray(env.signatures) || env.signatures.length === 0) {
    errors.push("Signature envelope contains no signatures");
  }
  if (errors.length > 0) {
    return { ok: false, manifestSha384: actualSha384, verifiedSignatures, errors };
  }

  const parsedTrusted = trustedKeys.map(parseTrustedPublicKey);
  const payload = buildViewerSignaturePayload(manifestBytes, actualSha384);

  for (const sig of env.signatures!) {
    if (!sig || typeof sig !== "object") {
      errors.push("Malformed signature entry");
      continue;
    }
    if (!SUPPORTED_ALGS.has(sig.alg)) {
      errors.push(`Unsupported signature algorithm in envelope: ${String(sig.alg)}`);
      continue;
    }
    if (typeof sig.key_id !== "string" || !SAFE_KEY_ID_RE.test(sig.key_id)) {
      errors.push("Malformed signature key_id");
      continue;
    }
    if (typeof sig.public_key_spki_b64 !== "string" || typeof sig.signature_b64 !== "string") {
      errors.push(`Signature "${sig.key_id}" missing public_key_spki_b64 or signature_b64`);
      continue;
    }
    const envSpkiDer = new Uint8Array(Buffer.from(sig.public_key_spki_b64, "base64"));
    const matchingKey = parsedTrusted.find(
      (tk) =>
        tk.alg === sig.alg &&
        (tk.keyId === undefined || tk.keyId === sig.key_id) &&
        constantTimeBytesEqual(tk.spkiDer, envSpkiDer),
    );
    if (!matchingKey) {
      continue;
    }
    const sigBytes = new Uint8Array(Buffer.from(sig.signature_b64, "base64"));
    if (!matchingKey.keyObj) {
      errors.push(`No native synchronous verifier available for algorithm ${sig.alg} on this runtime`);
      continue;
    }
    let valid = false;
    try {
      valid = cryptoVerify(null, Buffer.from(payload), matchingKey.keyObj, Buffer.from(sigBytes));
    } catch (err) {
      errors.push(`Signature verification error for ${sig.key_id}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    if (!valid) {
      errors.push(`Invalid cryptographic signature for key "${sig.key_id}" (${sig.alg})`);
    } else {
      verifiedSignatures.push({ alg: sig.alg, keyId: sig.key_id });
    }
  }

  if (verifiedSignatures.length === 0) {
    if (errors.length === 0) {
      errors.push("No signature in envelope matched any pinned trusted public key");
    }
    return { ok: false, manifestSha384: actualSha384, verifiedSignatures, errors };
  }

  if (opts?.requireAllAlgorithms && opts.requireAllAlgorithms.length > 0) {
    const verifiedAlgs = new Set(verifiedSignatures.map((s) => s.alg));
    for (const reqAlg of opts.requireAllAlgorithms) {
      if (!verifiedAlgs.has(reqAlg)) {
        errors.push(`Required signature algorithm not satisfied: ${reqAlg}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    manifestSha384: actualSha384,
    verifiedSignatures,
    errors,
  };
}
