CREATE TABLE "demo_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_name" text NOT NULL,
	"actor_profile_id" uuid,
	"operation_key" text,
	"properties" jsonb NOT NULL,
	"dataset" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_events_operation_key_unique" UNIQUE("operation_key")
);
--> statement-breakpoint
CREATE TABLE "demo_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text,
	"details" jsonb NOT NULL,
	"synthetic" boolean DEFAULT false NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_profiles_account_id_unique" UNIQUE("account_id"),
	CONSTRAINT "demo_profiles_owner_or_fixture" CHECK ("demo_profiles"."account_id" IS NOT NULL OR "demo_profiles"."synthetic")
);
--> statement-breakpoint
CREATE TABLE "demo_saved_profiles" (
	"account_id" text NOT NULL,
	"profile_id" uuid NOT NULL,
	CONSTRAINT "demo_saved_profiles_account_id_profile_id_pk" PRIMARY KEY("account_id","profile_id")
);
--> statement-breakpoint
ALTER TABLE "demo_profiles" ADD CONSTRAINT "demo_profiles_account_id_user_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_saved_profiles" ADD CONSTRAINT "demo_saved_profiles_account_id_user_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_saved_profiles" ADD CONSTRAINT "demo_saved_profiles_profile_id_demo_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."demo_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_events_dataset_time" ON "demo_events" USING btree ("dataset","occurred_at");--> statement-breakpoint
CREATE INDEX "demo_profiles_visible" ON "demo_profiles" USING btree ("visible");--> statement-breakpoint
CREATE INDEX "demo_saved_profiles_profile_id" ON "demo_saved_profiles" USING btree ("profile_id");
--> statement-breakpoint
CREATE TRIGGER demo_events_append_only
  BEFORE UPDATE OR DELETE ON demo_events
  FOR EACH ROW EXECUTE FUNCTION reject_immutable_record_mutation();
