-- IF NOT EXISTS: some databases applied an earlier draft of this migration.
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "allow_overage" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "billing_customer_id" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "billing_subscription_id" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "billing_event_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "billing_on_hold_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "plan_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "usage_monthly" ADD COLUMN IF NOT EXISTS "overage_units" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "usage_monthly" ADD COLUMN IF NOT EXISTS "overage_claimed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "usage_monthly" ADD COLUMN IF NOT EXISTS "overage_reported" integer DEFAULT 0 NOT NULL;