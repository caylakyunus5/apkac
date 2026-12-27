import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/** In production this table is a cache: the permanent copy of each row lives in remote storage. */
export const sites = pgTable(
  "sites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),

    title: text("title").notNull(),
    tagline: text("tagline").notNull().default(""),
    description: text("description").notNull().default(""),
    accent: text("accent").notNull(),
    allowDownload: boolean("allow_download").notNull().default(true),

    /** "web": bundled web app runs in place, "remote": wraps a live website, "android": needs a virtual phone. */
    mode: text("mode").$type<"web" | "remote" | "android">().notNull(),
    engine: text("engine").notNull(),
    webRoot: text("web_root"),
    remoteUrl: text("remote_url"),

    packageName: text("package_name").notNull(),
    versionName: text("version_name"),
    minSdk: integer("min_sdk"),
    targetSdk: integer("target_sdk"),
    abis: jsonb("abis").$type<string[]>().notNull(),
    permissions: jsonb("permissions").$type<string[]>().notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    sha256: text("sha256").notNull(),
    /** PNG, base64 encoded. */
    icon: text("icon"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sites_package_idx").on(table.packageName), index("sites_updated_idx").on(table.updatedAt)],
);

export type Site = typeof sites.$inferSelect;
