import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import type { SoraneConfig } from "../config/config.ts";
import { escapeHtml } from "../render/render.ts";

export interface PwaConfig {
  readonly short_name?: string;
  readonly theme_color?: string;
  readonly background_color?: string;
  readonly icon_192: string;
  readonly icon_512: string;
  /** Additional files to make available offline, relative to the output directory. */
  readonly precache?: readonly string[];
}

const MANIFEST = "manifest.webmanifest";
const REGISTER = "assets/pwa-register.mjs";
const OFFLINE = "assets/pwa-offline.html";
const SW_MARKER = "/* sorane PWA service worker — generated */";
const SEARCH_FILES = [
  "assets/search.mjs",
  "assets/webmcp.mjs",
  "assets/webmcp.css",
  "assets/ai-answer.mjs",
  "assets/search-index.json",
  "assets/webmcp-content.json",
];

function filePath(path: unknown): string {
  if (
    typeof path !== "string" ||
    /[\\:#?%\u0000-\u0020]/u.test(path) ||
    path.split("/").some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new Error("build.pwa paths must be files relative to the output directory");
  }
  return path;
}

const fileUrl = (path: string) => path.split("/").map(encodeURIComponent).join("/");

function assertPngSize(data: Buffer, path: string, size: number): void {
  if (
    data.length < 24 ||
    data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    data.toString("ascii", 12, 16) !== "IHDR" ||
    data.readUInt32BE(16) !== size ||
    data.readUInt32BE(20) !== size
  ) {
    throw new Error("PWA icon must be a " + size + "×" + size + " PNG: " + path);
  }
}

export function buildPwaHead(rootPrefix: string, pwa: PwaConfig): string[] {
  const safePrefix = escapeHtml(rootPrefix);
  const icon = fileUrl(filePath(pwa.icon_192));
  return [
    '<link rel="manifest" href="' + safePrefix + MANIFEST + '">',
    '<link rel="apple-touch-icon" href="' + safePrefix + icon + '">',
    ...(pwa.theme_color
      ? ['<meta name="theme-color" content="' + escapeHtml(pwa.theme_color) + '">']
      : []),
    '<script type="module" src="' + safePrefix + REGISTER + '"></script>',
  ];
}

const registerScript = [
  'if ("serviceWorker" in navigator && isSecureContext) {',
  '  const worker = new URL("../sw.js", import.meta.url);',
  '  navigator.serviceWorker.register(worker, { updateViaCache: "none" }).catch(() => {});',
  "}",
  "",
].join("\n");

function serviceWorker(version: string, files: readonly string[]): string {
  return [
    SW_MARKER,
    "const SCOPE = new URL(self.registration.scope);",
    'const PREFIX = "sorane-pwa:" + SCOPE.href + ":";',
    "const CACHE = PREFIX + " + JSON.stringify(version) + ";",
    "const OFFLINE = new URL(" + JSON.stringify(OFFLINE) + ", SCOPE).href;",
    "const ASSETS = new Set(" + JSON.stringify(files) + ".map(path => new URL(path, SCOPE).href));",
    "",
    'self.addEventListener("install", (event) => {',
    "  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(",
    '    [...ASSETS].map(url => new Request(url, { cache: "reload", credentials: "omit" })),',
    "  )).then(() => self.skipWaiting()));",
    "});",
    'self.addEventListener("activate", (event) => {',
    "  event.waitUntil(caches.keys().then(keys => Promise.all(",
    "    keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)),",
    "  )).then(() => self.clients.claim()));",
    "});",
    'self.addEventListener("fetch", (event) => {',
    "  const request = event.request;",
    '  if (request.method !== "GET" || request.headers.has("Authorization") || request.headers.has("Range")) return;',
    "  const url = new URL(request.url);",
    "  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;",
    '  if (request.mode === "navigate") {',
    "    url.search = '';",
    "    url.hash = '';",
    '    if (url.pathname.endsWith("/")) url.pathname += "index.html";',
    "    event.respondWith(fetch(request).catch(async () => {",
    "      const cache = await caches.open(CACHE);",
    "      if (ASSETS.has(url.href)) {",
    "        const page = await cache.match(url.href);",
    "        if (page) return page;",
    "      }",
    "      return url.href === OFFLINE ? Response.error() : Response.redirect(OFFLINE);",
    "    }));",
    "  } else if (ASSETS.has(url.href)) {",
    "    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.href)) || fetch(request)));",
    "  }",
    "});",
    "",
  ].join("\n");
}

/** Finalize the manifest and offline cache from the public files on disk. */
export function emitPwaAssets(
  outDir: string,
  config: SoraneConfig,
  additionalFiles: readonly string[] = [],
): void {
  const pwa = config.build.pwa;
  if (!pwa) return;
  const icons = [pwa.icon_192, pwa.icon_512].map(filePath);
  if (icons[0] === icons[1]) throw new Error("build.pwa requires two distinct PNG icons");
  if (pwa.precache !== undefined && !Array.isArray(pwa.precache)) {
    throw new Error("build.pwa.precache must be an array of output files");
  }
  const searchFiles = existsSync(join(outDir, "assets/search-index.json"))
    ? SEARCH_FILES.filter((path) => existsSync(join(outDir, path)))
    : [];
  const required = [
    ...new Set(
      [
        "index.html",
        "assets/main.css",
        ...icons,
        ...searchFiles,
        ...(pwa.precache ?? []),
        ...additionalFiles,
      ].map(filePath),
    ),
  ];
  for (const path of required) {
    if (path === "sw.js" || path === MANIFEST || path === REGISTER || path === OFFLINE) {
      throw new Error("build.pwa.precache references a generated PWA file: " + path);
    }
  }
  const manifest = {
    id: "./",
    start_url: "./",
    scope: "./",
    display: "standalone",
    lang: config.site.lang,
    name: config.site.title,
    short_name: pwa.short_name ?? config.site.title,
    theme_color: pwa.theme_color ?? "#ffffff",
    background_color: pwa.background_color ?? "#ffffff",
    icons: icons.map((src, i) => ({
      src: fileUrl(src),
      sizes: i === 0 ? "192x192" : "512x512",
      type: "image/png",
    })),
  };
  const ja = config.site.lang.startsWith("ja");
  const title = ja ? "オフライン" : "Offline";
  const message = ja
    ? "このページはオフラインで利用できません。保存済みのページは引き続き開けます。"
    : "This page is unavailable offline. You can still open saved pages.";
  const home = ja ? "トップページに戻る" : "Back to home";
  const offline =
    '<!doctype html><html lang="' +
    escapeHtml(config.site.lang) +
    '"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">' +
    "<title>" +
    title +
    "</title></head><body><main><h1>" +
    title +
    "</h1><p>" +
    message +
    '</p><p><a href="../index.html">' +
    home +
    "</a></p></main></body></html>\n";
  const content = [
    [MANIFEST, JSON.stringify(manifest, null, 2) + "\n"],
    [REGISTER, registerScript],
    [OFFLINE, offline],
  ] as const;
  const hash = createHash("sha256");
  const root = realpathSync(outDir);
  for (const path of required) {
    const output = join(root, path);
    if (!existsSync(output)) throw new Error("Missing PWA precache file: " + path);
    const resolved = relative(root, realpathSync(output));
    if (isAbsolute(resolved) || resolved === ".." || resolved.startsWith(".." + sep)) {
      throw new Error("PWA precache file is outside the output directory: " + path);
    }
    const data = readFileSync(output);
    if (path === icons[0]) assertPngSize(data, path, 192);
    if (path === icons[1]) assertPngSize(data, path, 512);
    hash
      .update(path + "\0")
      .update(data)
      .update("\0");
  }
  for (const [path, body] of content) {
    hash
      .update(path + "\0")
      .update(body)
      .update("\0");
    writeFileSync(join(outDir, path), body, "utf8");
  }
  // Include the runtime in the fingerprint as well as the bytes it caches.
  const urls = [...required, ...content.map(([path]) => path)].map(fileUrl);
  hash.update(serviceWorker("", urls));
  writeFileSync(
    join(outDir, "sw.js"),
    serviceWorker(hash.digest("hex").slice(0, 16), urls),
    "utf8",
  );
}

export function removePwaAssets(outDir: string): void {
  const register = join(outDir, REGISTER);
  if (!existsSync(register) || readFileSync(register, "utf8") !== registerScript) return;
  for (const path of [REGISTER, MANIFEST, OFFLINE]) rmSync(join(outDir, path), { force: true });
  const worker = join(outDir, "sw.js");
  if (existsSync(worker) && readFileSync(worker, "utf8").startsWith(SW_MARKER)) rmSync(worker);
}
