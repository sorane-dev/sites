import { createHash } from "node:crypto";

export interface GoogleAnalyticsTag {
  readonly html: string;
  readonly scriptHash: string;
}

export function buildGoogleAnalyticsTag(
  measurementId: string | undefined,
): GoogleAnalyticsTag | undefined {
  if (measurementId === undefined) return undefined;
  if (typeof measurementId !== "string" || !/^G-[A-Z0-9]+$/.test(measurementId)) {
    throw new Error("site.google_analytics_id must be a GA4 measurement ID (G-...)");
  }

  const script = [
    "window.dataLayer = window.dataLayer || [];",
    "function gtag(){window.dataLayer.push(arguments);}",
    "gtag('js', new Date());",
    `gtag('config', '${measurementId}');`,
  ].join("\n");
  return {
    html: `<script async src="https://www.googletagmanager.com/gtag/js?id=${measurementId}"></script>\n<script>${script}</script>`,
    scriptHash: `'sha256-${createHash("sha256").update(script).digest("base64")}'`,
  };
}
