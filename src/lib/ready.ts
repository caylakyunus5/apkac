import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/db";
import { sites } from "@/db/schema";
import { ensureRepo, loadRemoteRows } from "./remote";

const shared = globalThis as typeof globalThis & { __apkacReady?: Promise<void> };

async function prepare() {
  for (let attempt = 1; ; attempt++) {
    try {
      await migrate(db, { migrationsFolder: "drizzle" });
      break;
    } catch (error) {
      if (attempt === 30) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  await ensureRepo();
  const rows = await loadRemoteRows();
  if (rows.length > 0) await db.insert(sites).values(rows).onConflictDoNothing();
}

/** Resolves once the schema exists and saved apps have been restored. A failure is retried by the next caller. */
export function ready(): Promise<void> {
  shared.__apkacReady ??= prepare().catch((error) => {
    shared.__apkacReady = undefined;
    console.error("startup failed", error);
    throw error;
  });
  return shared.__apkacReady;
}
