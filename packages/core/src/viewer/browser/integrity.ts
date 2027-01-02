// SPDX-License-Identifier: MIT

const ZIP_EXT_RE = /\.zip$/i;
export const SHA384_SRI_RE = /^sha384-[A-Za-z0-9+/]{64}$/;

export function isZipBytes(bytes: Uint8Array, filename = ""): boolean {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05)
  ) {
    return true;
  }
  return ZIP_EXT_RE.test(filename);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

export function triggerDownload(
  filename: string,
  content: BlobPart,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function baseStem(filename: string): string {
  return (filename || "document").replace(/\.[^.]+$/, "") || "document";
}

export function decodeBase64Bytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function bytesToBase64Local(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export async function computeSha384SriBrowser(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("SubtleCrypto is required for viewer SHA-384 verification");
  }
  const digest = new Uint8Array(await subtle.digest("SHA-384", bytes));
  return `sha384-${bytesToBase64Local(digest)}`;
}

export function formatShortSri(sri: unknown): string {
  if (typeof sri === "string" && sri.startsWith("sha384-") && sri.length > 20) {
    const body = sri.slice("sha384-".length);
    return `sha384-${body.slice(0, 8)}…${body.slice(-6)}`;
  }
  return String(sri || "");
}

export async function fetchVerifiedBytes(
  url: string,
  expectedSri: string,
  label: string,
): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof expectedSri !== "string" || !SHA384_SRI_RE.test(expectedSri)) {
    throw new Error(`Invalid expected SHA-384 SRI for ${label}`);
  }
  const res = await fetch(url, {
    integrity: expectedSri,
    credentials: "same-origin",
    redirect: "error",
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
