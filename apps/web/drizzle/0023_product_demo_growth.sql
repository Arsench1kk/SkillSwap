CREATE TABLE "demo_referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inviter_id" text NOT NULL,
	"invited_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"qualified_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	CONSTRAINT "demo_referrals_invited_id_unique" UNIQUE("invited_id"),
	CONSTRAINT "demo_referral_distinct_accounts" CHECK ("demo_referrals"."invited_id" <> "demo_referrals"."inviter_id")
);
--> statement-breakpoint
ALTER TABLE "demo_referrals" ADD CONSTRAINT "demo_referrals_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_referrals" ADD CONSTRAINT "demo_referrals_invited_id_user_id_fk" FOREIGN KEY ("invited_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_referrals_inviter" ON "demo_referrals" USING btree ("inviter_id","created_at");