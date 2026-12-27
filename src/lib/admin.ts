import { createHash, timingSafeEqual } from "node:crypto";
import { ApkError } from "./apk/analyze";

const MAX_FAILURES = 10;
const LOCK_MS = 10 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

const digest = (value: string) => createHash("sha256").update(value).digest();

/** The admin panel lives on its own site, so these routes answer that one origin across domains. */
function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || origin !== process.env.ADMIN_ORIGIN) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Expose-Headers": "Content-Disposition",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export const preflight = (request: Request) => new Response(null, { status: 204, headers: corsHeaders(request) });

function check(request: Request): Response | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return Response.json({ error: "Yönetici şifresi sunucuda ayarlanmamış." }, { status: 503 });

  const address =
    request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "local";
  const record = failures.get(address);
  if (record && record.count >= MAX_FAILURES && record.until > Date.now()) {
    return Response.json({ error: "Çok fazla yanlış deneme. 10 dakika sonra tekrar dene." }, { status: 429 });
  }

  const given = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  if (timingSafeEqual(digest(given), digest(password))) {
    failures.delete(address);
    return null;
  }
  const count = record && record.until > Date.now() ? record.count + 1 : 1;
  failures.set(address, { count, until: Date.now() + LOCK_MS });
  return Response.json({ error: "Şifre yanlış." }, { status: 401 });
}

/** Wraps an admin handler with the password check, cross-origin headers and readable errors. */
export function adminRoute<C>(handler: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    let response = check(request);
    if (!response) {
      try {
        response = await handler(request, context);
      } catch (error) {
        if (error instanceof ApkError) response = Response.json({ error: error.message }, { status: 422 });
        else {
          console.error("admin request failed", error);
          response = Response.json({ error: "Sunucuda bir sorun oldu. Biraz sonra tekrar dene." }, { status: 500 });
        }
      }
    }
    for (const [name, value] of Object.entries(corsHeaders(request))) response.headers.set(name, value);
    return response;
  };
}
