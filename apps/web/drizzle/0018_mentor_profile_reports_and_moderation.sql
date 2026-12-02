ALTER TYPE "public"."event_name" ADD VALUE 'mentor_profile_reported';--> statement-breakpoint
ALTER TYPE "public"."event_name" ADD VALUE 'mentor_profile_restricted';--> statement-breakpoint
ALTER TYPE "public"."event_name" ADD VALUE 'mentor_profile_restriction_lifted';--> statement-breakpoint
CREATE TABLE "mentor_profile_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mentor_public_id" uuid NOT NULL,
	"reporter_account_id" text,
	"category" "report_category" NOT NULL,
	"details" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_replied_at" timestamp with time zone,
	"first_replied_by" text,
	CONSTRAINT "mentor_profile_report_reply_pair" CHECK (("mentor_profile_reports"."first_replied_at" is null) = ("mentor_profile_reports"."first_replied_by" is null))
);
--> statement-breakpoint
ALTER TABLE "mentor_profile_reports" ADD CONSTRAINT "mentor_profile_reports_profile_fk" FOREIGN KEY ("mentor_public_id") REFERENCES "public"."mentor_profiles"("public_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_profile_reports" ADD CONSTRAINT "mentor_profile_reports_reporter_account_id_user_id_fk" FOREIGN KEY ("reporter_account_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_profile_reports" ADD CONSTRAINT "mentor_profile_reports_replied_by_fk" FOREIGN KEY ("first_replied_by") REFERENCES "public"."participants"("participant_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentor_profile_reports_pending_idx" ON "mentor_profile_reports" USING btree ("created_at","id") WHERE "mentor_profile_reports"."first_replied_at" is null;
