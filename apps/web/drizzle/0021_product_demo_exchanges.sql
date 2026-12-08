CREATE TYPE "public"."demo_exchange_kind" AS ENUM('SWAP', 'LESSON');--> statement-breakpoint
CREATE TYPE "public"."demo_exchange_status" AS ENUM('proposed', 'scheduled', 'in_progress', 'disputed', 'completed', 'cancelled', 'declined', 'expired', 'resolved');--> statement-breakpoint
CREATE TABLE "demo_admins" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text PRIMARY KEY NOT NULL,
	CONSTRAINT "demo_admins_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE TABLE "demo_agreements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"initiator_id" text NOT NULL,
	"partner_id" text NOT NULL,
	"initiator_name" text NOT NULL,
	"partner_name" text NOT NULL,
	"kind" "demo_exchange_kind" NOT NULL,
	"status" "demo_exchange_status" DEFAULT 'proposed' NOT NULL,
	"goal" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"author_id" text NOT NULL,
	"cost" integer NOT NULL,
	"funded" boolean DEFAULT false NOT NULL,
	"lessons" jsonb NOT NULL,
	"cancellation_by" text,
	"dispute" jsonb,
	"resolution" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"deadline_at" timestamp with time zone,
	CONSTRAINT "demo_exchange_distinct_parties" CHECK ("demo_agreements"."initiator_id" <> "demo_agreements"."partner_id"),
	CONSTRAINT "demo_exchange_cost_positive" CHECK ("demo_agreements"."cost" > 0)
);
--> statement-breakpoint
ALTER TABLE "demo_admins" ADD CONSTRAINT "demo_admins_account_id_user_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_agreements" ADD CONSTRAINT "demo_agreements_initiator_id_user_id_fk" FOREIGN KEY ("initiator_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_agreements" ADD CONSTRAINT "demo_agreements_partner_id_user_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_exchange_initiator" ON "demo_agreements" USING btree ("initiator_id","created_at");--> statement-breakpoint
CREATE INDEX "demo_exchange_partner" ON "demo_agreements" USING btree ("partner_id","created_at");