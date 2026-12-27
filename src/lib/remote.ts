/**
 * Permanent storage in a private Hugging Face dataset, for hosts whose disk is wiped on every restart.
 * Without HF_TOKEN and HF_DATASET the local disk and database are the only copy.
 */
import { createRepo, deleteFiles, downloadFile, listFiles, uploadFiles } from "@huggingface/hub";
import { createWriteStream, openAsBlob } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebStream } from "node:stream/web";
import type { Site } from "@/db/schema";

const accessToken = process.env.HF_TOKEN ?? "";
const dataset = process.env.HF_DATASET;

export const remoteEnabled = Boolean(accessToken && dataset);

const repo = { type: "dataset" as const, name: dataset ?? "" };
const apkKey = (id: string) => `apks/${id}.apk`;
const rowKey = (id: string) => `sites/${id}.json`;

export async function ensureRepo() {
  if (!remoteEnabled) return;
  try {
    await createRepo({ repo, accessToken, private: true });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode !== 409) throw error;
  }
}

/** Writes the record, and the APK with it when a file path is given, as one commit. */
export async function saveRemote(site: Site, apkFile?: string) {
  if (!remoteEnabled) return;
  const files: Array<{ path: string; content: Blob }> = [
    { path: rowKey(site.id), content: new Blob([JSON.stringify(site)]) },
  ];
  if (apkFile) files.push({ path: apkKey(site.id), content: await openAsBlob(apkFile) });
  // The default Xet transfer buffers several times more memory than a small server has to spare.
  await uploadFiles({ repo, accessToken, files, useXet: false, commitTitle: `save ${site.slug}` });
}

export async function deleteRemote(site: Site) {
  if (!remoteEnabled) return;
  await deleteFiles({ repo, accessToken, paths: [rowKey(site.id), apkKey(site.id)], commitTitle: `delete ${site.slug}` });
}

export async function loadRemoteRows(): Promise<Site[]> {
  if (!remoteEnabled) return [];
  const paths: string[] = [];
  try {
    for await (const file of listFiles({ repo, accessToken, path: "sites" })) {
      if (file.type === "file" && file.path.endsWith(".json")) paths.push(file.path);
    }
  } catch (error) {
    // The folder does not exist until the first app is published.
    if ((error as { statusCode?: number }).statusCode === 404) return [];
    throw error;
  }

  const rows: Site[] = [];
  for (let i = 0; i < paths.length; i += 8) {
    const batch = await Promise.all(
      paths.slice(i, i + 8).map(async (path) => {
        const blob = await downloadFile({ repo, accessToken, path, xet: false });
        if (!blob) return null;
        const row = JSON.parse(await blob.text()) as Site;
        return { ...row, createdAt: new Date(row.createdAt), updatedAt: new Date(row.updatedAt) };
      }),
    );
    rows.push(...batch.filter((row) => row !== null));
  }
  return rows;
}

export async function fetchRemoteApk(id: string, destination: string) {
  const blob = await downloadFile({ repo, accessToken, path: apkKey(id), xet: false });
  if (!blob) throw new Error(`APK missing from storage: ${id}`);
  const temporary = `${destination}.download`;
  try {
    await pipeline(Readable.fromWeb(blob.stream() as unknown as WebStream), createWriteStream(temporary));
    await rename(temporary, destination);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}
