CREATE TABLE "demo_onboarding_drafts" (
	"account_id" text PRIMARY KEY NOT NULL,
	"details" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "demo_trust_reviews" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "demo_trust_reviews" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "demo_trust_reviews" ADD COLUMN "reviewer_id" text;--> statement-breakpoint
ALTER TABLE "demo_trust_reviews" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "demo_onboarding_drafts" ADD CONSTRAINT "demo_onboarding_drafts_account_id_user_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_trust_reviews" ADD CONSTRAINT "demo_trust_reviews_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;