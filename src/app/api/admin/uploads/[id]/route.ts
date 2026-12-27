import { adminRoute, preflight } from "@/lib/admin";
import { publishUpload } from "@/lib/publish";
import { toClient } from "@/lib/sites";
import { appendChunk } from "@/lib/store";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

type Context = { params: Promise<{ id: string }> };

export const PUT = adminRoute<Context>(async (request, { params }) => {
  if (!request.body) return Response.json({ error: "Parça boş geldi." }, { status: 400 });
  const offset = Number(new URL(request.url).searchParams.get("offset"));
  return Response.json({ received: await appendChunk((await params).id, offset, request.body) });
});

export const POST = adminRoute<Context>(async (_request, { params }) => {
  const { site, updated } = await publishUpload((await params).id);
  return Response.json({ site: toClient(site), updated }, { status: 201 });
});
