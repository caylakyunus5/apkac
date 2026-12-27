import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sites, type Site } from "@/db/schema";
import { adminRoute, preflight } from "@/lib/admin";
import { deleteRemote, saveRemote } from "@/lib/remote";
import { getSite, toClient } from "@/lib/sites";
import { removeApk } from "@/lib/store";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

type Context = { params: Promise<{ slug: string }> };

const missing = () => Response.json({ error: "Bu uygulama bulunamadı." }, { status: 404 });

export const PATCH = adminRoute<Context>(async (request, { params }) => {
  const site = await getSite((await params).slug);
  if (!site) return missing();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Geçersiz istek." }, { status: 400 });

  const next: Site = { ...site, updatedAt: new Date() };
  if (typeof body.title === "string") {
    const title = body.title.trim().slice(0, 80);
    if (!title) return Response.json({ error: "Uygulama adı boş olamaz." }, { status: 400 });
    next.title = title;
  }
  if (typeof body.tagline === "string") next.tagline = body.tagline.trim().slice(0, 140);
  if (typeof body.description === "string") next.description = body.description.trim().slice(0, 4000);
  if (typeof body.accent === "string" && /^#[0-9a-f]{6}$/i.test(body.accent)) next.accent = body.accent.toLowerCase();
  if (typeof body.allowDownload === "boolean") next.allowDownload = body.allowDownload;
  if (body.mode === "android") next.mode = "android";
  if (body.mode === "web" && site.webRoot) next.mode = "web";
  if (body.mode === "remote" && site.remoteUrl) next.mode = "remote";

  await saveRemote(next);
  await db.update(sites).set(next).where(eq(sites.id, site.id));
  return Response.json({ site: toClient(next) });
});

export const DELETE = adminRoute<Context>(async (_request, { params }) => {
  const site = await getSite((await params).slug);
  if (!site) return missing();
  await deleteRemote(site);
  await db.delete(sites).where(eq(sites.id, site.id));
  await removeApk(site.id);
  return Response.json({ ok: true });
});
