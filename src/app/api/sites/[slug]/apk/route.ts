import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { getSite } from "@/lib/sites";
import { localApk } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const site = await getSite((await params).slug);
  if (!site || !site.allowDownload) return new Response("Bu APK indirmeye kapalı.", { status: 404 });
  const path = await localApk(site.id).catch(() => null);
  if (!path) return new Response("APK dosyası şu an alınamıyor. Biraz sonra tekrar dene.", { status: 503 });

  const stream = Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String((await stat(path)).size),
      "Content-Disposition": `attachment; filename="${site.slug}.apk"`,
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
