import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat, statfs, truncate, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebStream } from "node:stream/web";
import { ApkError } from "./apk/analyze";
import { ApkZip } from "./apk/zip";
import { MAX_UPLOAD_BYTES } from "./limits";
import { fetchRemoteApk, remoteEnabled } from "./remote";

const ROOT = process.env.APK_STORAGE_DIR || join(/* turbopackIgnore: true */ process.cwd(), ".data", "apks");
const MIN_FREE_BYTES = 700 * 1024 * 1024;
const CACHE_LIMIT_BYTES = 1.5 * 1024 ** 3;
const OPEN_ARCHIVES = 12;

export const apkPath = (id: string) => join(/* turbopackIgnore: true */ ROOT, `${id}.apk`);

const partPath = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new ApkError("Geçersiz yükleme.");
  return join(/* turbopackIgnore: true */ ROOT, `${id}.part`);
};

const sizeOf = (path: string) =>
  stat(path).then(
    (info) => info.size,
    () => null,
  );

async function removeStaleParts() {
  for (const name of await readdir(ROOT)) {
    if (!name.endsWith(".part")) continue;
    const path = join(/* turbopackIgnore: true */ ROOT, name);
    const info = await stat(path).catch(() => null);
    if (info && Date.now() - info.mtimeMs > 60 * 60 * 1000) await rm(path, { force: true });
  }
}

export async function startUpload(size: number): Promise<string> {
  if (!Number.isInteger(size) || size <= 0) throw new ApkError("Dosya boş görünüyor.");
  if (size > MAX_UPLOAD_BYTES) throw new ApkError("Dosya çok büyük. Üst sınır 300 MB.");
  await mkdir(ROOT, { recursive: true });
  await removeStaleParts();
  const disk = await statfs(ROOT);
  if (disk.bavail * disk.bsize < MIN_FREE_BYTES + size) throw new ApkError("Sunucuda geçici yer kalmadı.");
  const id = randomUUID();
  await writeFile(partPath(id), "");
  return id;
}

/** Appends one chunk. Sending the same chunk again after a dropped connection is safe. */
export async function appendChunk(id: string, offset: number, body: ReadableStream<Uint8Array>) {
  const path = partPath(id);
  const current = await sizeOf(path);
  if (current === null) throw new ApkError("Yükleme zaman aşımına uğradı. Baştan dene.");
  if (!Number.isInteger(offset) || offset < 0 || offset > current) throw new ApkError("Parça sırası bozuldu. Baştan dene.");
  if (offset < current) await truncate(path, offset);

  let size = offset;
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) return done(new ApkError("Dosya çok büyük. Üst sınır 300 MB."));
      done(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(body as unknown as WebStream), meter, createWriteStream(path, { flags: "r+", start: offset }));
  return size;
}

export async function finishUpload(id: string) {
  const path = partPath(id);
  const size = await sizeOf(path);
  if (!size) throw new ApkError("Yüklenen dosya bulunamadı. Baştan dene.");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return { path, size, sha256: hash.digest("hex") };
}

export const discard = (path: string) => rm(path, { force: true });

const archives = new Map<string, Promise<ApkZip>>();
const downloads = new Map<string, Promise<void>>();

export async function forgetArchive(id: string) {
  const open = archives.get(id);
  archives.delete(id);
  // yauzl keeps the descriptor alive until streams already in flight have finished.
  await open?.then(
    (zip) => zip.close(),
    () => undefined,
  );
}

export async function keepUpload(path: string, id: string) {
  await forgetArchive(id);
  await rename(path, apkPath(id));
}

/** Keeps the downloaded copies under the limit, oldest use first. Only when another copy exists remotely. */
async function trimCache(keep: string) {
  const files = await Promise.all(
    (await readdir(ROOT))
      .filter((name) => name.endsWith(".apk"))
      .map(async (name) => ({ id: name.slice(0, -4), info: await stat(apkPath(name.slice(0, -4))) })),
  );
  let total = files.reduce((sum, file) => sum + file.info.size, 0);
  for (const file of files.sort((a, b) => a.info.mtimeMs - b.info.mtimeMs)) {
    if (total <= CACHE_LIMIT_BYTES) break;
    if (file.id === keep) continue;
    await removeApk(file.id);
    total -= file.info.size;
  }
}

/** Returns the APK's local path, downloading it first if this server does not have it yet. */
export async function localApk(id: string): Promise<string | null> {
  const path = apkPath(id);
  if ((await sizeOf(path)) !== null) {
    if (remoteEnabled) await utimes(path, new Date(), new Date()).catch(() => undefined);
    return path;
  }
  if (!remoteEnabled) return null;
  let pending = downloads.get(id);
  if (!pending) {
    pending = mkdir(ROOT, { recursive: true })
      .then(() => fetchRemoteApk(id, path))
      .then(() => trimCache(id))
      .finally(() => downloads.delete(id));
    downloads.set(id, pending);
  }
  await pending;
  return path;
}

export const hasApk = async (id: string) => remoteEnabled || (await sizeOf(apkPath(id))) !== null;

/** Open archives are kept around, because one page load reads dozens of files from the same APK. */
export function openArchive(id: string): Promise<ApkZip> {
  const cached = archives.get(id);
  if (cached) {
    archives.delete(id);
    archives.set(id, cached);
    return cached;
  }
  const opening = localApk(id).then((path) => {
    if (!path) throw new Error("APK not available");
    return ApkZip.open(path);
  });
  archives.set(id, opening);
  opening.catch(() => archives.delete(id));
  if (archives.size > OPEN_ARCHIVES) void forgetArchive(archives.keys().next().value!);
  return opening;
}

export async function removeApk(id: string) {
  await forgetArchive(id);
  await rm(apkPath(id), { force: true });
}
