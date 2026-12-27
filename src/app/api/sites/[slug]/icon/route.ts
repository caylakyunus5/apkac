import { getSite } from "@/lib/sites";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const site = await getSite((await params).slug);
  if (!site?.icon) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(site.icon, "base64")), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
