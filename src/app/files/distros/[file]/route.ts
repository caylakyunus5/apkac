import { streamRemoteAsset } from "@/lib/wasmdroid";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return streamRemoteAsset(`files/distros/${file}`, request);
}
