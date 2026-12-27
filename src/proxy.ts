import { NextResponse, type NextRequest } from "next/server";

/**
 * 1) Maps "/_android/*" to "/emu-android/*" because Next.js treats "_"-prefixed folders as private.
 * 2) Module scripts and stylesheets inside an app may ask for "/assets/…". The referrer says which app is
 * asking, so the request is sent on to that app's folder.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/_android/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/emu-android/" + url.pathname.slice("/_android/".length);
    return NextResponse.rewrite(url);
  }

  const referrer = request.headers.get("referer") ?? "";
  const slug = /^https?:\/\/[^/]+\/run\/([a-z0-9-]+)\//.exec(referrer)?.[1];
  if (!slug) return NextResponse.next();
  return new NextResponse(null, {
    status: 307,
    headers: {
      Location: `/run/${slug}${request.nextUrl.pathname}${request.nextUrl.search}`,
      "Access-Control-Allow-Origin": "*",
      "Referrer-Policy": "unsafe-url",
    },
  });
}

export const config = {
  matcher: [
    "/_android/:path*",
    {
      source: "/((?!run/|api/|runtime/|emu|emu-android/|assets/|lineage/|files/|session).*)",
      has: [{ type: "header", key: "referer", value: ".*/run/.*" }],
    },
  ],
};
