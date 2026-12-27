import { createWriteStream } from "node:fs";
import { access, mkdir, rename, rm, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebStream } from "node:stream/web";
import { openPromise } from "yauzl";

const RELEASE_TAG = "v0.0.1";
const RELEASE_BASE = `https://github.com/Aditya1404Sal/wasmdroid/releases/download/${RELEASE_TAG}/`;
const PAGE_ZIP_URL = `${RELEASE_BASE}wasmdroid-page.zip`;

const DIR =
  process.env.WASMDROID_DIR ||
  (process.env.NODE_ENV === "production"
    ? join(/* turbopackIgnore: true */ process.cwd(), "wasmdroid-page")
    : join(/* turbopackIgnore: true */ process.cwd(), ".data", "wasmdroid-page"));

/** Snapshot and disk files live on GitHub Releases and are streamed on demand with byte-range support. */
export const REMOTE_ASSETS: Record<string, string> = {
  "files/distros/android-25b3694716302df8.erofs": `${RELEASE_BASE}android-25b3694716302df8.erofs`,
  "lineage/v6/1080/light/home.kwsnap.gz": `${RELEASE_BASE}set-1080-4cpus-home.kwsnap.gz`,
  "lineage/v6/1080/light/data.kwsparse.gz": `${RELEASE_BASE}set-1080-4cpus-data.kwsparse.gz`,
  "lineage/v6/1080/light-8/home.kwsnap.gz": `${RELEASE_BASE}set-1080-8cpus-home.kwsnap.gz`,
  "lineage/v6/1080/light-8/data.kwsparse.gz": `${RELEASE_BASE}set-1080-8cpus-data.kwsparse.gz`,
  "lineage/v6/1440/light/home.kwsnap.gz": `${RELEASE_BASE}set-1440-4cpus-home.kwsnap.gz`,
  "lineage/v6/1440/light/data.kwsparse.gz": `${RELEASE_BASE}set-1440-4cpus-data.kwsparse.gz`,
  "lineage/v6/1440/light-8/home.kwsnap.gz": `${RELEASE_BASE}set-1440-8cpus-home.kwsnap.gz`,
  "lineage/v6/1440/light-8/data.kwsparse.gz": `${RELEASE_BASE}set-1440-8cpus-data.kwsparse.gz`,
};

export const ISOLATION_HEADERS: Record<string, string> = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
};

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

export const mimeFor = (path: string) => MIME[extname(path).toLowerCase()] ?? "application/octet-stream";

const shared = globalThis as typeof globalThis & { __wasmdroidReady?: Promise<string> };

async function exists(path: string) {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function downloadAndExtract(): Promise<string> {
  if (await exists(join(/* turbopackIgnore: true */ DIR, "index.html"))) return DIR;

  // Docker build extracts into /app/wasmdroid-page; fall back to downloading in dev/preview.
  const builtIn = join(/* turbopackIgnore: true */ process.cwd(), "wasmdroid-page");
  if (builtIn !== DIR && (await exists(join(/* turbopackIgnore: true */ builtIn, "index.html")))) return builtIn;

  const parent = resolve(DIR, "..");
  await mkdir(parent, { recursive: true });
  const zipPath = join(/* turbopackIgnore: true */ parent, `wasmdroid-${Date.now()}.zip`);
  const stageDir = join(/* turbopackIgnore: true */ parent, `wasmdroid-stage-${Date.now()}`);

  try {
    const response = await fetch(PAGE_ZIP_URL, { redirect: "follow" });
    if (!response.ok || !response.body) {
      throw new Error(`wasmdroid paketi indirilemedi (${response.status})`);
    }
    await pipeline(Readable.fromWeb(response.body as unknown as WebStream), createWriteStream(zipPath));

    await mkdir(stageDir, { recursive: true });
    const zip = await openPromise(zipPath, { autoClose: false });
    try {
      for await (const entry of zip.eachEntry()) {
        if (entry.fileName.endsWith("/")) continue;
        const target = resolve(stageDir, entry.fileName);
        if (!target.startsWith(stageDir + "/")) continue;
        await mkdir(resolve(target, ".."), { recursive: true });
        const stream = await zip.openReadStreamPromise(entry);
        await pipeline(stream, createWriteStream(target));
      }
    } finally {
      zip.close();
    }

    await rm(DIR, { recursive: true, force: true });
    await rename(stageDir, DIR);
    return DIR;
  } catch (error) {
    await rm(stageDir, { recursive: true, force: true });
    throw error;
  } finally {
    await rm(zipPath, { force: true });
  }
}

export function ensureWasmdroidDir(): Promise<string> {
  shared.__wasmdroidReady ??= downloadAndExtract().catch((error) => {
    shared.__wasmdroidReady = undefined;
    throw error;
  });
  return shared.__wasmdroidReady;
}

export async function resolveWasmdroidFile(relPath: string): Promise<{ fullPath: string; size: number } | null> {
  const clean = relPath.replace(/^\/+/, "");
  if (!clean || clean.split("/").includes("..")) return null;
  const root = await ensureWasmdroidDir();
  const fullPath = resolve(root, clean);
  if (!fullPath.startsWith(root + "/")) return null;
  const info = await stat(fullPath).catch(() => null);
  if (!info?.isFile()) return null;
  return { fullPath, size: info.size };
}

/** Streams a local wasmdroid asset with COOP/COEP isolation headers. */
export async function serveLocalAsset(relPath: string, extraHeaders: Record<string, string> = {}): Promise<Response> {
  const found = await resolveWasmdroidFile(relPath);
  if (!found) return new Response("Dosya bulunamadı", { status: 404, headers: ISOLATION_HEADERS });

  const { createReadStream } = await import("node:fs");
  const stream = Readable.toWeb(createReadStream(found.fullPath)) as ReadableStream<Uint8Array>;
  const immutable = relPath.startsWith("assets/") && !relPath.endsWith(".json");
  return new Response(stream, {
    headers: {
      ...ISOLATION_HEADERS,
      "Content-Type": mimeFor(found.fullPath),
      "Content-Length": String(found.size),
      "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
      ...extraHeaders,
    },
  });
}

/** Proxies a byte-range or full file request from GitHub Releases without buffering in memory. */
export async function streamRemoteAsset(key: string, request: Request): Promise<Response> {
  const remoteUrl = REMOTE_ASSETS[key];
  if (!remoteUrl) return new Response("Dosya bulunamadı", { status: 404, headers: ISOLATION_HEADERS });

  const forward: Record<string, string> = {};
  const range = request.headers.get("range");
  if (range) forward.Range = range;
  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch) forward["If-None-Match"] = ifNoneMatch;

  const upstream = await fetch(remoteUrl, { headers: forward, redirect: "follow" });
  const headers = new Headers({
    ...ISOLATION_HEADERS,
    "x-wasmdroid": "1",
    "Cache-Control": "public, max-age=86400",
  });
  for (const name of ["content-type", "content-length", "content-range", "accept-ranges", "etag"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has("content-type")) headers.set("content-type", "application/octet-stream");
  if (!headers.has("accept-ranges")) headers.set("accept-ranges", "bytes");

  return new Response(upstream.body, { status: upstream.status, headers });
}
