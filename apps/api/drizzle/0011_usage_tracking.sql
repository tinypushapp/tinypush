-- Guards let this run on databases that applied an earlier draft of it.
CREATE TABLE IF NOT EXISTS "usage_monthly" (
	"organization_id" uuid NOT NULL,
	"period" text NOT NULL,
	"notifications_sent" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_monthly_organization_id_period_pk" PRIMARY KEY("organization_id","period")
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "plan" text DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "preview_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "usage_monthly" DROP CONSTRAINT IF EXISTS "usage_monthly_organization_id_organizations_id_fk";--> statement-breakpoint
ALTER TABLE "usage_monthly" ADD CONSTRAINT "usage_monthly_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Early-preview orgs were promised at least 30 days' notice before paid plans.
UPDATE "organizations" SET "preview_until" = now() + interval '30 days';
