import { adminRoute, preflight } from "@/lib/admin";
import { listSites } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

export const GET = adminRoute(async () => Response.json({ sites: await listSites() }));
