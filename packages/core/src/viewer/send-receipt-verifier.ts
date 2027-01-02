import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml } from "../render/render.ts";
import {
  buildViewerIntegrityManifest,
  entryFromBytes,
  type BuiltViewerIntegrityManifest,
} from "./viewer-integrity.ts";

export const SEND_RECEIPT_VERIFIER_ASSETS_SUBDIR = "assets/send-receipt-verifier";

function bundledAssetsDir(): string {
  return fileURLToPath(new URL("../../assets/send-receipt-verifier", import.meta.url).href);
}

export interface SendReceiptVerifierIntegrity {
  readonly cssIntegrity: string;
  readonly mjsIntegrity: string;
  readonly manifestSha384: string;
  readonly manifestJson: string;
}

let cachedIntegrity: SendReceiptVerifierIntegrity | null = null;

/** Compute deterministic SHA-384 SRI and `sorane-viewer-manifest/1` manifest for bundled PQC receipt verifier assets. */
export function getSendReceiptVerifierIntegrity(): SendReceiptVerifierIntegrity {
  if (cachedIntegrity) return cachedIntegrity;
  const srcDir = bundledAssetsDir();
  const cssPath = join(srcDir, "send-receipt-verifier.css");
  const mjsPath = join(srcDir, "send-receipt-verifier.mjs");
  const cssBytes = new Uint8Array(readFileSync(cssPath));
  const mjsBytes = new Uint8Array(readFileSync(mjsPath));
  const cssEntry = entryFromBytes(cssBytes);
  const mjsEntry = entryFromBytes(mjsBytes);
  const built: BuiltViewerIntegrityManifest = buildViewerIntegrityManifest({
    viewerId: "@sorane/send-receipt-verifier",
    mode: "embedded",
    protocolVersion: 1,
    files: {
      "send-receipt-verifier.css": cssEntry,
      "send-receipt-verifier.mjs": mjsEntry,
    },
  });
  cachedIntegrity = {
    cssIntegrity: cssEntry.sha384,
    mjsIntegrity: mjsEntry.sha384,
    manifestSha384: built.sha384,
    manifestJson: built.json,
  };
  return cachedIntegrity;
}

/** Return true when a page's frontmatter selects the built-in offline soraneSend PQC receipt verifier view. */
export function isSendReceiptVerifierView(frontmatter: Record<string, unknown>): boolean {
  return frontmatter.view === "send-receipt-verifier";
}

export interface BuildSendReceiptVerifierMountOptions {
  readonly lang?: string;
  readonly siteTitle?: string;
  readonly sendDid?: string;
  readonly sendKeyHash?: string;
}

/**
 * Build the semantic, strict-CSP mount container for the client-side
 * `soraneSend` offline PQC receipt & certificate verifier.
 * Requires zero external network calls (`connect-src 'self'`) and zero
 * `'unsafe-inline'` / `'unsafe-eval'` / `'wasm-unsafe-eval'`.
 */
export function buildSendReceiptVerifierMount(
  rootPrefix: string,
  opts: BuildSendReceiptVerifierMountOptions = {},
): string {
  const lang = opts.lang ?? "ja";
  const ja = !lang.toLowerCase().startsWith("en");
  const integrity = getSendReceiptVerifierIntegrity();
  const manifestUrl = `${rootPrefix}${SEND_RECEIPT_VERIFIER_ASSETS_SUBDIR}/viewer-manifest.json`;

  const privacyBadge = ja
    ? "完全ローカル検証（サーバー送信なし）"
    : "100% offline in-browser verification";
  const privacyNote = ja
    ? "読み込んだ受領証 JSON および原本ファイルはブラウザ内だけで耐量子暗号（ML-DSA-65 等）署名・SHA-256 検証され、外部サーバーへ送信されません。"
    : "Receipt JSON and optional original files are verified strictly inside your browser (ML-DSA-65 PQC signatures & SHA-256) and are never uploaded.";
  const dropHeading = ja
    ? "soraneSend 受領証 JSON をここにドロップ、または選択"
    : "Drop a soraneSend receipt JSON here, or choose a file";
  const dropHint = ja
    ? "対応形式: 3層証跡バンドル（sorane.delivery.receipt_bundle.v1）および問い合わせフォーム等で発行された単体 L1 / L2 / L3 受領証 VC JSON"
    : "Supports 3-layer receipt bundles (sorane.delivery.receipt_bundle.v1) and standalone L1 / L2 / L3 W3C receipt credential JSON";
  const pickReceiptLabel = ja ? "受領証 JSON を選択" : "Choose receipt JSON";
  const pickDocLabel = ja
    ? "原本ファイルで doc_sha256 照合（任意）"
    : "Verify original file SHA-256 (optional)";
  const profileLabel = ja ? "検証ポリシー" : "Verification policy";
  const noscriptMsg = ja
    ? "この検証ページはブラウザ内で耐量子暗号署名を検証するため JavaScript を有効にしてください。"
    : "Enable JavaScript to verify post-quantum receipt signatures in your browser.";

  const attrs = [
    `data-sorane-send-receipt-verifier="true"`,
    `data-lang="${ja ? "ja" : "en"}"`,
    `data-manifest-url="${escapeHtml(manifestUrl)}"`,
    `data-manifest-integrity="${escapeHtml(integrity.manifestSha384)}"`,
    ...(opts.siteTitle ? [`data-site-title="${escapeHtml(opts.siteTitle)}"`] : []),
    ...(opts.sendDid ? [`data-send-did="${escapeHtml(opts.sendDid)}"`] : []),
    ...(opts.sendKeyHash ? [`data-send-key-hash="${escapeHtml(opts.sendKeyHash)}"`] : []),
  ].join(" ");

  const orgPinNote = opts.sendDid
    ? `<p class="srv-org-pin">${
        ja
          ? `このサイトの公開組織鍵（<code>/.well-known/sorane-send.json</code>）と自動照合します: <code>${escapeHtml(opts.sendKeyHash ?? opts.sendDid)}</code>`
          : `Automatically cross-checks against this site's published organization key (<code>/.well-known/sorane-send.json</code>): <code>${escapeHtml(opts.sendKeyHash ?? opts.sendDid)}</code>`
      }</p>`
    : "";

  return (
    `<section class="srv-root" ${attrs} aria-label="${ja ? "soraneSend 受領証オフライン検証" : "soraneSend Offline Receipt Verifier"}">` +
    `<div class="srv-privacy" role="note">` +
    `<span class="srv-privacy-badge">${escapeHtml(privacyBadge)}</span>` +
    `<p class="srv-privacy-text">${escapeHtml(privacyNote)}</p>` +
    orgPinNote +
    `</div>` +
    `<div class="srv-dropzone" data-srv-dropzone tabindex="0" role="region" aria-label="${escapeHtml(dropHeading)}">` +
    `<p class="srv-drop-title">${escapeHtml(dropHeading)}</p>` +
    `<p class="srv-drop-hint">${escapeHtml(dropHint)}</p>` +
    `<div class="srv-controls">` +
    `<label class="srv-btn srv-btn-primary">` +
    `<span>${escapeHtml(pickReceiptLabel)}</span>` +
    `<input type="file" data-srv-receipt-input accept=".json,application/json" hidden>` +
    `</label>` +
    `<label class="srv-btn">` +
    `<span>${escapeHtml(pickDocLabel)}</span>` +
    `<input type="file" data-srv-doc-input hidden>` +
    `</label>` +
    `</div>` +
    `</div>` +
    `<div class="srv-options">` +
    `<label class="srv-option-group">` +
    `<span>${escapeHtml(profileLabel)}:</span>` +
    `<select class="srv-select" data-srv-profile>` +
    `<option value="gov-pqc-2027" selected>gov-pqc-2027 (${ja ? "耐量子必須・既定" : "PQC-required, default"})</option>` +
    `<option value="compat-default">compat-default (${ja ? "移行互換・ES256 許容" : "Compatibility, allows ES256"})</option>` +
    `</select>` +
    `</label>` +
    `</div>` +
    `<p class="srv-status" data-srv-status role="status" aria-live="polite" aria-atomic="true"></p>` +
    `<div class="srv-result" data-srv-result hidden></div>` +
    `<noscript><p class="srv-noscript">${escapeHtml(noscriptMsg)}</p></noscript>` +
    `</section>`
  );
}

/** Build `<head>` tags with SHA-384 SRI for the client-side `soraneSend` offline receipt verifier page. */
export function buildSendReceiptVerifierHead(rootPrefix: string): readonly string[] {
  const base = `${rootPrefix}${SEND_RECEIPT_VERIFIER_ASSETS_SUBDIR}`;
  const integrity = getSendReceiptVerifierIntegrity();
  return [
    `<link rel="stylesheet" href="${escapeHtml(base)}/send-receipt-verifier.css" integrity="${escapeHtml(integrity.cssIntegrity)}" crossorigin="anonymous">`,
    `<script type="module" src="${escapeHtml(base)}/send-receipt-verifier.mjs" integrity="${escapeHtml(integrity.mjsIntegrity)}" crossorigin="anonymous"></script>`,
  ];
}

/** Copy offline receipt verifier JS & CSS assets and emit SHA-384 `viewer-manifest.json` into `dist/assets/send-receipt-verifier/`. */
export function emitSendReceiptVerifierAssets(outDir: string): SendReceiptVerifierIntegrity {
  const srcDir = bundledAssetsDir();
  const destDir = join(outDir, SEND_RECEIPT_VERIFIER_ASSETS_SUBDIR);
  mkdirSync(destDir, { recursive: true });
  for (const file of ["send-receipt-verifier.mjs", "send-receipt-verifier.css"]) {
    const src = join(srcDir, file);
    if (!existsSync(src)) {
      throw new Error(`send-receipt-verifier asset not found: ${src}`);
    }
    copyFileSync(src, join(destDir, file));
  }
  const integrity = getSendReceiptVerifierIntegrity();
  writeFileSync(join(destDir, "viewer-manifest.json"), integrity.manifestJson, "utf8");
  return integrity;
}
