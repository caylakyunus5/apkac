import { serveLocalAsset } from "@/lib/wasmdroid";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  return serveLocalAsset(["_android", ...path].join("/"));
}
