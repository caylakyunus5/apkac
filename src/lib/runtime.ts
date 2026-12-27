import type { ApkZip } from "./apk/zip";

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  xhtml: "application/xhtml+xml",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  map: "application/json; charset=utf-8",
  webmanifest: "application/manifest+json",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  xml: "application/xml",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  bmp: "image/bmp",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
  wasm: "application/wasm",
  pdf: "application/pdf",
};

export const extension = (path: string) => /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? "";
export const contentType = (path: string) => TYPES[extension(path)] ?? "application/octet-stream";

/** Finds the file for a URL path the way a static host with single-page-app support would. */
export function resolveFile(zip: ApkZip, root: string, path: string): string | null {
  const clean = path.replace(/^\/+|\/+$/g, "");
  if (clean.split("/").includes("..")) return null;
  const candidates = clean
    ? [clean, `${clean}/index.html`, `${clean}.html`, ...(extension(clean) ? [] : ["index.html"])]
    : ["index.html"];
  const match = candidates.find((candidate) => zip.has(root + candidate));
  return match ? root + match : null;
}

const ABSOLUTE_ATTRIBUTE = /\s(?:src|href)\s*=\s*["']?\/(?!\/)/i;

/** True when the app was built to be served from "/", as opposed to using relative paths. */
export function usesRootPaths(html: string) {
  return ABSOLUTE_ATTRIBUTE.test(html.replace(/<a\s[^>]*>/gi, "")) || /<base[^>]+href\s*=\s*["']?\//i.test(html);
}

export function rewriteCss(css: string, prefix: string) {
  return css
    .replace(/url\(\s*((?:\\*["']|&quot;|&#x27;|&#39;)?)\/(?=[\w.-])/gi, `url($1${prefix}/`)
    .replace(/(@import\s+["'])\/(?!\/)/gi, `$1${prefix}/`);
}

export function rewriteHtml(html: string, prefix: string, root: boolean) {
  const body = rewriteCss(html, prefix)
    .replace(/<base\b[^>]*>/gi, "")
    .replace(/<(?!a\s|\/|!)([a-z][\w-]*)((?:\s[^>]*)?)>/gi, (_tag, name: string, attrs: string) => {
      const rewritten = attrs.replace(
        /(\s(?:src|href|poster|data-src)\s*=\s*["']?)\/(?!\/)/gi,
        (_match, before: string) => `${before}${prefix}/`,
      );
      return `<${name}${rewritten}>`;
    });

  const head = [
    root ? `<base href="${prefix}/">` : "",
    `<script>window.__APK=${JSON.stringify({ prefix, root })}</script>`,
    `<script src="/runtime/idb.js"></script>`,
    `<script src="/runtime/shim.js"></script>`,
  ].join("");
  if (/<head[^>]*>/i.test(body)) return body.replace(/<head[^>]*>/i, (tag) => tag + head);
  if (/<html[^>]*>/i.test(body)) return body.replace(/<html[^>]*>/i, (tag) => `${tag}<head>${head}</head>`);
  return /^\s*<!doctype[^>]*>/i.test(body)
    ? body.replace(/^\s*<!doctype[^>]*>/i, (tag) => tag + head)
    : `<!doctype html>${head}${body}`;
}
