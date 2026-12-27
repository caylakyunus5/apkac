import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sites, type Site } from "@/db/schema";
import { analyzeApk } from "./apk/analyze";
import { ready } from "./ready";
import { remoteEnabled, saveRemote } from "./remote";
import { makeSlug } from "./sites";
import { apkPath, discard, finishUpload, keepUpload, removeApk } from "./store";

const DEFAULT_ACCENT = "#10316b";

/**
 * Turns a finished upload into a public app. Uploading a package that is already published updates that
 * page in place, so its address and texts stay as they were.
 */
export async function publishUpload(uploadId: string) {
  await ready();
  const upload = await finishUpload(uploadId);
  try {
    const { icon, accent, label, ...facts } = await analyzeApk(upload.path);
    const known = facts.packageName !== "bilinmeyen.paket";
    const [existing] = known
      ? await db.select().from(sites).where(eq(sites.packageName, facts.packageName)).limit(1)
      : [];

    const now = new Date();
    const file = { ...facts, sizeBytes: upload.size, sha256: upload.sha256, updatedAt: now };
    const row: Site = existing
      ? {
          ...existing,
          ...file,
          mode: existing.mode === "android" ? "android" : facts.mode,
          icon: icon?.toString("base64") ?? existing.icon,
        }
      : {
          ...file,
          id: randomUUID(),
          slug: makeSlug(label),
          title: label,
          tagline: "",
          description: "",
          accent: accent ?? DEFAULT_ACCENT,
          allowDownload: true,
          icon: icon?.toString("base64") ?? null,
          createdAt: now,
        };

    await keepUpload(upload.path, row.id);
    try {
      await saveRemote(row, apkPath(row.id));
    } catch (error) {
      // Drop the local copy so it cannot drift from what is stored.
      if (remoteEnabled || !existing) await removeApk(row.id);
      throw error;
    }
    await db.insert(sites).values(row).onConflictDoUpdate({ target: sites.id, set: row });
    return { site: row, updated: Boolean(existing) };
  } finally {
    await discard(upload.path);
  }
}
