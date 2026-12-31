CREATE TABLE "articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "articles_slug_unique" UNIQUE("slug"),
	CONSTRAINT "articles_category_valid" CHECK ("articles"."category" IN ('decisions', 'versioning', 'security', 'guides', 'open_source')),
	CONSTRAINT "articles_status_valid" CHECK ("articles"."status" IN ('draft', 'published')),
	CONSTRAINT "articles_published_complete" CHECK ("articles"."status" <> 'published' OR ("articles"."published_at" IS NOT NULL AND "articles"."summary" <> '' AND "articles"."body" <> ''))
);
--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;