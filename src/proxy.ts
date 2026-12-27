import { NextResponse, type NextRequest } from "next/server";

/**
 * Module scripts and stylesheets inside an app may ask for "/assets/…". The referrer says which app is
 * asking, so the request is sent on to that app's folder.
 */
export function proxy(request: NextRequest) {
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
    {
      source: "/((?!run/|api/|runtime/).*)",
      has: [{ type: "header", key: "referer", value: ".*/run/.*" }],
    },
  ],
};
