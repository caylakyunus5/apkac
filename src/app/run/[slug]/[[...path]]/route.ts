import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { contentType, extension, resolveFile, rewriteCss, rewriteHtml, usesRootPaths } from "@/lib/runtime";
import { SANDBOX } from "@/lib/sandbox";
import { getSite } from "@/lib/sites";
import { openArchive } from "@/lib/store";

export const dynamic = "force-dynamic";

const MAX_SCRIPT_BYTES = 16 * 1024 * 1024;

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Security-Policy": `sandbox ${SANDBOX}`,
  "Referrer-Policy": "unsafe-url",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

const notFound = () => new Response("Dosya bulunamadı", { status: 404, headers: HEADERS });

const decode = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

/** The sandbox makes every request cross-origin, so custom request headers trigger a preflight. */
export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...HEADERS,
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Max-Age": "86400",
    },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; path?: string[] }> }) {
  const { slug, path = [] } = await params;
  const site = await getSite(slug);
  if (!site?.webRoot) return notFound();

  const requested = path.map(decode).join("/");
  const prefix = `/run/${slug}`;

  if (/(^|\/)cordova\.js$/.test(requested)) {
    const stub = await readFile(join(process.cwd(), "public", "runtime", "cordova.js"));
    return new Response(new Uint8Array(stub), { headers: { ...HEADERS, "Content-Type": contentType("cordova.js") } });
  }

  let zip;
  try {
    zip = await openArchive(site.id);
  } catch {
    return notFound();
  }

  const file = resolveFile(zip, site.webRoot, requested);
  if (!file) return notFound();

  const etag = `"${site.sha256.slice(0, 16)}-${zip.entries.get(file)?.crc32.toString(16)}-3"`;
  const headers = { ...HEADERS, "Content-Type": contentType(file), "Cache-Control": "no-cache", ETag: etag };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });

  const type = extension(file);
  if (type === "html" || type === "htm") {
    const entry = (await zip.read(`${site.webRoot}index.html`)).toString("utf8");
    const html = (await zip.read(file)).toString("utf8");
    return new Response(rewriteHtml(html, prefix, usesRootPaths(entry)), { headers });
  }
  // Scripts are included because bundlers put url("/…") values for inline styles in them.
  if (type === "css" || ((type === "js" || type === "mjs") && zip.size(file) < MAX_SCRIPT_BYTES)) {
    return new Response(rewriteCss((await zip.read(file)).toString("utf8"), prefix), { headers });
  }

  const size = zip.size(file);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && size > 0 && size < 64 * 1024 * 1024) {
    // Audio and video elements seek with range requests.
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
    if (start > end) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    }
    const part = (await zip.read(file)).subarray(start, end + 1);
    return new Response(new Uint8Array(part), {
      status: 206,
      headers: { ...headers, "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${size}` },
    });
  }

  const stream = Readable.toWeb(await zip.stream(file)) as ReadableStream<Uint8Array>;
  return new Response(stream, { headers: { ...headers, "Accept-Ranges": "bytes", "Content-Length": String(size) } });
}
