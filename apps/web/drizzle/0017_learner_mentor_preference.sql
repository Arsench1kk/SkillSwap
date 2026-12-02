ALTER TABLE "learner_requests" ADD COLUMN "preferred_mentor_public_id" uuid;--> statement-breakpoint
ALTER TABLE "learner_requests" ADD CONSTRAINT "learner_requests_preferred_mentor_fk" FOREIGN KEY ("preferred_mentor_public_id") REFERENCES "public"."mentor_profiles"("public_id") ON DELETE set null ON UPDATE no action;
