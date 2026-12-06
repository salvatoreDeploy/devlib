ALTER TABLE "libraries" ADD COLUMN "ecosystem" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "package_name" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "latest_version" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "deprecated" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "package_description" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "license" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "homepage_url" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "repository_url" text;--> statement-breakpoint
ALTER TABLE "libraries" ADD COLUMN "package_checked_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "libraries_ecosystem_package_name_unique" ON "libraries" USING btree ("ecosystem","package_name") WHERE "libraries"."package_name" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "libraries" ADD CONSTRAINT "libraries_ecosystem_valid" CHECK ("libraries"."ecosystem" IS NULL OR "libraries"."ecosystem" IN ('npm', 'pypi'));--> statement-breakpoint
ALTER TABLE "libraries" ADD CONSTRAINT "libraries_package_link_complete" CHECK (("libraries"."ecosystem" IS NULL) = ("libraries"."package_name" IS NULL));