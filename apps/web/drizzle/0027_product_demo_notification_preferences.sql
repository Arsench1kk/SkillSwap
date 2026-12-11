ALTER TYPE "public"."demo_notice_kind" ADD VALUE 'reminder';--> statement-breakpoint
ALTER TYPE "public"."demo_notice_kind" ADD VALUE 'achievement';--> statement-breakpoint
CREATE TABLE "demo_notice_preferences" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"settings" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD COLUMN "event_key" text;--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD COLUMN "reference" text;--> statement-breakpoint
ALTER TABLE "demo_notice_preferences" ADD CONSTRAINT "demo_notice_preferences_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD CONSTRAINT "demo_notices_event" UNIQUE("owner_id","event_key");