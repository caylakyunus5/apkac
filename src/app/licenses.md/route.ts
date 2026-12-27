import { serveLocalAsset } from "@/lib/wasmdroid";

export const dynamic = "force-dynamic";

export async function GET() {
  return serveLocalAsset("licenses.md");
}
