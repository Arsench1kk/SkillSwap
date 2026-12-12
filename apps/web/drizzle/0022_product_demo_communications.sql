CREATE TYPE "public"."demo_notice_kind" AS ENUM('offer', 'accepted', 'message', 'session', 'wallet', 'dispute', 'resolved');--> statement-breakpoint
CREATE TABLE "demo_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"agreement_id" uuid NOT NULL,
	"sender_id" text NOT NULL,
	"body" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "demo_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"agreement_id" uuid,
	"kind" "demo_notice_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "demo_reviews" (
	"agreement_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"reviewer_id" text NOT NULL,
	"recipient_id" text NOT NULL,
	"useful" integer NOT NULL,
	"trust" integer NOT NULL,
	"outcome" text NOT NULL,
	"public_review" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_reviews_lesson_id_reviewer_id_pk" PRIMARY KEY("lesson_id","reviewer_id"),
	CONSTRAINT "demo_review_bounded_scores" CHECK ("demo_reviews"."useful" BETWEEN 1 AND 5 AND "demo_reviews"."trust" BETWEEN 1 AND 5)
);
--> statement-breakpoint
ALTER TABLE "demo_messages" ADD CONSTRAINT "demo_messages_agreement_id_demo_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."demo_agreements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_messages" ADD CONSTRAINT "demo_messages_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD CONSTRAINT "demo_notifications_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD CONSTRAINT "demo_notifications_agreement_id_demo_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."demo_agreements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_reviews" ADD CONSTRAINT "demo_reviews_agreement_id_demo_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."demo_agreements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_reviews" ADD CONSTRAINT "demo_reviews_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_reviews" ADD CONSTRAINT "demo_reviews_recipient_id_user_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_messages_agreement" ON "demo_messages" USING btree ("agreement_id","sent_at");--> statement-breakpoint
CREATE INDEX "demo_notices_owner" ON "demo_notifications" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "demo_reviews_recipient" ON "demo_reviews" USING btree ("recipient_id");