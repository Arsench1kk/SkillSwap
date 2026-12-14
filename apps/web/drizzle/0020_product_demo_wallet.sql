CREATE TYPE "public"."demo_wallet_kind" AS ENUM('welcome', 'profile_reward', 'reserve', 'release', 'lesson_transfer', 'compensation_transfer', 'swap_bonus', 'referral_reward', 'challenge_reward', 'topup_succeeded', 'topup_failed', 'topup_cancelled');--> statement-breakpoint
CREATE TABLE "demo_wallet_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wallet_id" uuid NOT NULL,
	"kind" "demo_wallet_kind" NOT NULL,
	"operation" text NOT NULL,
	"available_delta" integer NOT NULL,
	"reserved_delta" integer NOT NULL,
	"reference_id" text,
	"amount_kzt" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_wallet_entry_operation" UNIQUE("wallet_id","operation")
);
--> statement-breakpoint
CREATE TABLE "demo_wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"available" integer DEFAULT 0 NOT NULL,
	"reserved" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "demo_wallets_owner_id_unique" UNIQUE("owner_id"),
	CONSTRAINT "demo_wallet_nonnegative" CHECK ("demo_wallets"."available" >= 0 AND "demo_wallets"."reserved" >= 0)
);
--> statement-breakpoint
ALTER TABLE "demo_wallet_entries" ADD CONSTRAINT "demo_wallet_entries_wallet_id_demo_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."demo_wallets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_wallets" ADD CONSTRAINT "demo_wallets_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_wallet_entry_history" ON "demo_wallet_entries" USING btree ("wallet_id","created_at");
--> statement-breakpoint
CREATE TRIGGER demo_wallet_entries_append_only
  BEFORE UPDATE OR DELETE ON demo_wallet_entries
  FOR EACH ROW EXECUTE FUNCTION reject_immutable_record_mutation();
