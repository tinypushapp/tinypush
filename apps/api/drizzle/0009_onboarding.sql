ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "onboarding_completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "onboarding_profile" jsonb;--> statement-breakpoint
UPDATE "users" SET "onboarding_completed_at" = "created_at", "terms_accepted_at" = "created_at" WHERE "onboarding_completed_at" IS NULL;