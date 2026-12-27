import { ISOLATION_HEADERS } from "@/lib/wasmdroid";

export const dynamic = "force-dynamic";

export async function POST() {
  return Response.json(
    { ok: true },
    {
      headers: {
        ...ISOLATION_HEADERS,
        "x-wasmdroid": "1",
        "Cache-Control": "no-store",
      },
    },
  );
}
