import { readFile } from "node:fs/promises";
import { ISOLATION_HEADERS, resolveWasmdroidFile } from "@/lib/wasmdroid";

export const dynamic = "force-dynamic";

export async function GET() {
  const found = await resolveWasmdroidFile("index.html");
  if (!found) return new Response("Emülatör yüklenemedi.", { status: 503, headers: ISOLATION_HEADERS });

  const raw = await readFile(found.fullPath, "utf8");
  const injected = raw.replace(
    "</head>",
    '<script src="/runtime/auto-apk.js"></script></head>',
  );

  return new Response(injected, {
    headers: {
      ...ISOLATION_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Robots-Tag": "noindex",
    },
  });
}
