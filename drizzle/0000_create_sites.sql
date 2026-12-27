CREATE TABLE "sites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"tagline" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"accent" text NOT NULL,
	"allow_download" boolean DEFAULT true NOT NULL,
	"mode" text NOT NULL,
	"engine" text NOT NULL,
	"web_root" text,
	"remote_url" text,
	"package_name" text NOT NULL,
	"version_name" text,
	"min_sdk" integer,
	"target_sdk" integer,
	"abis" jsonb NOT NULL,
	"permissions" jsonb NOT NULL,
	"size_bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"icon" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sites_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE INDEX "sites_package_idx" ON "sites" USING btree ("package_name");--> statement-breakpoint
CREATE INDEX "sites_updated_idx" ON "sites" USING btree ("updated_at");