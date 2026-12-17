CREATE TABLE "library_companion_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"library_id" uuid NOT NULL,
	"package_name" text NOT NULL,
	"dev" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_companion_packages_library_id_position_unique" UNIQUE("library_id","position")
);
--> statement-breakpoint
ALTER TABLE "library_companion_packages" ADD CONSTRAINT "library_companion_packages_library_id_libraries_id_fk" FOREIGN KEY ("library_id") REFERENCES "public"."libraries"("id") ON DELETE cascade ON UPDATE no action;