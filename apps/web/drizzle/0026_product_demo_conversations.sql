ALTER TYPE "public"."demo_notice_kind" ADD VALUE 'message_request' BEFORE 'session';--> statement-breakpoint
CREATE TABLE "demo_conversation_preferences" (
	"owner_id" text NOT NULL,
	"thread_id" uuid NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	CONSTRAINT "demo_conversation_preferences_owner_id_thread_id_pk" PRIMARY KEY("owner_id","thread_id")
);
--> statement-breakpoint
CREATE TABLE "demo_conversation_reports" (
	"owner_id" text NOT NULL,
	"thread_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_conversation_reports_owner_id_thread_id_pk" PRIMARY KEY("owner_id","thread_id")
);
--> statement-breakpoint
CREATE TABLE "demo_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"left_id" text NOT NULL,
	"right_id" text NOT NULL,
	"requested_by" text NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_conversations_pair" UNIQUE("left_id","right_id"),
	CONSTRAINT "demo_conversations_distinct" CHECK ("demo_conversations"."left_id" <> "demo_conversations"."right_id"),
	CONSTRAINT "demo_conversations_sender" CHECK ("demo_conversations"."requested_by" IN ("demo_conversations"."left_id", "demo_conversations"."right_id")),
	CONSTRAINT "demo_conversations_state" CHECK ("demo_conversations"."state" IN ('open','pending','declined'))
);
--> statement-breakpoint
CREATE TABLE "demo_message_preferences" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"privacy" text DEFAULT 'requests' NOT NULL,
	CONSTRAINT "demo_message_privacy" CHECK ("demo_message_preferences"."privacy" IN ('everyone','requests','partners'))
);
--> statement-breakpoint
ALTER TABLE "demo_messages" ALTER COLUMN "agreement_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "demo_messages" ADD COLUMN "thread_id" uuid;--> statement-breakpoint
ALTER TABLE "demo_messages" ADD COLUMN "reply_to" uuid;--> statement-breakpoint
ALTER TABLE "demo_messages" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "demo_messages" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "demo_messages" ADD COLUMN "pinned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "demo_messages" ADD COLUMN "material" jsonb;--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD COLUMN "thread_id" uuid;--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD COLUMN "message_id" uuid;--> statement-breakpoint
ALTER TABLE "demo_conversation_preferences" ADD CONSTRAINT "demo_conversation_preferences_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_conversation_preferences" ADD CONSTRAINT "demo_conversation_preferences_thread_id_demo_conversations_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."demo_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_conversation_reports" ADD CONSTRAINT "demo_conversation_reports_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_conversation_reports" ADD CONSTRAINT "demo_conversation_reports_thread_id_demo_conversations_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."demo_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_conversations" ADD CONSTRAINT "demo_conversations_left_id_user_id_fk" FOREIGN KEY ("left_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_conversations" ADD CONSTRAINT "demo_conversations_right_id_user_id_fk" FOREIGN KEY ("right_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_conversations" ADD CONSTRAINT "demo_conversations_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_message_preferences" ADD CONSTRAINT "demo_message_preferences_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_conversations_right" ON "demo_conversations" USING btree ("right_id");--> statement-breakpoint
CREATE INDEX "demo_conversations_requests" ON "demo_conversations" USING btree ("requested_by","created_at");--> statement-breakpoint
ALTER TABLE "demo_messages" ADD CONSTRAINT "demo_messages_thread_id_demo_conversations_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."demo_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_notifications" ADD CONSTRAINT "demo_notifications_thread_id_demo_conversations_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."demo_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_messages_thread" ON "demo_messages" USING btree ("thread_id","sent_at");--> statement-breakpoint
ALTER TABLE "demo_messages" ADD CONSTRAINT "demo_messages_context" CHECK ("demo_messages"."agreement_id" IS NOT NULL OR "demo_messages"."thread_id" IS NOT NULL);--> statement-breakpoint
INSERT INTO demo_conversations (left_id, right_id, requested_by, state, created_at)
SELECT DISTINCT ON (
  LEAST(a.initiator_id COLLATE "C", a.partner_id COLLATE "C"),
  GREATEST(a.initiator_id COLLATE "C", a.partner_id COLLATE "C")
)
  LEAST(a.initiator_id COLLATE "C", a.partner_id COLLATE "C"),
  GREATEST(a.initiator_id COLLATE "C", a.partner_id COLLATE "C"),
  a.initiator_id,
  'open',
  m.sent_at
FROM demo_messages m JOIN demo_agreements a ON a.id = m.agreement_id
ORDER BY 1, 2, m.sent_at, m.id
ON CONFLICT (left_id, right_id) DO NOTHING;
--> statement-breakpoint
UPDATE demo_messages m SET thread_id = c.id
FROM demo_agreements a JOIN demo_conversations c ON
  c.left_id = LEAST(a.initiator_id COLLATE "C", a.partner_id COLLATE "C")
  AND c.right_id = GREATEST(a.initiator_id COLLATE "C", a.partner_id COLLATE "C")
WHERE m.agreement_id = a.id;
