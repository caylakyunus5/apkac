import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { ZipFile } from "yazl";
import { adminRoute, preflight } from "@/lib/admin";
import { getSite } from "@/lib/sites";
import { openArchive } from "@/lib/store";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/** The app's web files as a ZIP that any static host accepts as is. */
export const GET = adminRoute<{ params: Promise<{ slug: string }> }>(async (_request, { params }) => {
  const site = await getSite((await params).slug);
  if (!site?.webRoot) return Response.json({ error: "Bu APK'da web dosyası yok." }, { status: 404 });

  const source = await openArchive(site.id);
  const root = site.webRoot;
  const output = new ZipFile();
  for (const name of source.names()) {
    if (!name.startsWith(root)) continue;
    const path = name.slice(root.length);
    if (path === "cordova.js" || path === "cordova_plugins.js") continue;
    output.addReadStreamLazy(path, (callback) => {
      source.stream(name).then(
        (stream) => callback(null, stream),
        (error) => callback(error, null as never),
      );
    });
  }
  const html = (await source.read(`${root}index.html`)).toString("utf8");
  if (/cordova\.js/.test(html)) {
    output.addBuffer(await readFile(join(process.cwd(), "public", "runtime", "cordova.js")), "cordova.js");
  }
  output.on("error", (error) => (output.outputStream as Readable).destroy(error as Error));
  output.end();

  return new Response(Readable.toWeb(output.outputStream as Readable) as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${site.slug}.zip"`,
      "Cache-Control": "no-store",
    },
  });
});
