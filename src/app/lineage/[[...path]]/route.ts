import { ISOLATION_HEADERS, serveLocalAsset, streamRemoteAsset } from "@/lib/wasmdroid";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  const rel = ["lineage", ...path].join("/");
  const local = await serveLocalAsset(rel, { "x-wasmdroid": "1" });
  if (local.status !== 404) return local;
  const remote = await streamRemoteAsset(rel, request);
  if (remote.status !== 404) return remote;
  return new Response("Dosya bulunamadı", { status: 404, headers: ISOLATION_HEADERS });
}
