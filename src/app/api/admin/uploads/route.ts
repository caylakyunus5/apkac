import { adminRoute, preflight } from "@/lib/admin";
import { startUpload } from "@/lib/store";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/** Large files arrive in pieces, because hosting proxies cap the size of a single request. */
export const POST = adminRoute(async (request) => {
  const body = (await request.json().catch(() => null)) as { size?: unknown } | null;
  const id = await startUpload(Number(body?.size));
  return Response.json({ id, chunkSize: 8 * 1024 * 1024 }, { status: 201 });
});
