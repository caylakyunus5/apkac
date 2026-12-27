import { randomBytes } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { sites, type Site } from "@/db/schema";
import { ready } from "./ready";

const TURKISH: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

export function makeSlug(title: string) {
  const base = title
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (letter) => TURKISH[letter])
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return `${base || "uygulama"}-${randomBytes(3).toString("hex")}`;
}

export const getSite = cache(async (slug: string): Promise<Site | null> => {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  await ready();
  const [site] = await db.select().from(sites).where(eq(sites.slug, slug)).limit(1);
  return site ?? null;
});

export async function listSites() {
  await ready();
  const rows = await db.select().from(sites).orderBy(desc(sites.updatedAt)).limit(500);
  return rows.map(toClient);
}

/** The virtual phone runs 64-bit ARM code only; apps without native code run anywhere. */
export const runsOnVirtualPhone = (abis: string[]) => abis.length === 0 || abis.includes("arm64-v8a");

export function toClient(site: Site) {
  return {
    slug: site.slug,
    title: site.title,
    tagline: site.tagline,
    description: site.description,
    accent: site.accent,
    allowDownload: site.allowDownload,
    mode: site.mode,
    engine: site.engine,
    hasWebFiles: site.webRoot !== null,
    remoteUrl: site.remoteUrl,
    packageName: site.packageName,
    versionName: site.versionName,
    minSdk: site.minSdk,
    abis: site.abis,
    virtualPhone: runsOnVirtualPhone(site.abis),
    sizeBytes: site.sizeBytes,
    hasIcon: site.icon !== null,
    version: site.updatedAt.getTime(),
  };
}

export type ClientSite = ReturnType<typeof toClient>;
