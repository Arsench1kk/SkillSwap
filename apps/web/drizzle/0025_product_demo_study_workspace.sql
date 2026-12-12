CREATE TABLE "demo_lesson_boards" (
	"lesson_id" uuid PRIMARY KEY NOT NULL,
	"exchange_id" uuid NOT NULL,
	"entries" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "demo_lesson_notebooks" (
	"account_id" text NOT NULL,
	"lesson_id" uuid NOT NULL,
	"exchange_id" uuid NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"resources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"stages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "demo_lesson_notebooks_account_id_lesson_id_pk" PRIMARY KEY("account_id","lesson_id")
);
--> statement-breakpoint
CREATE TABLE "demo_library_saves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"skill" text NOT NULL,
	"source" text NOT NULL,
	"saved" boolean DEFAULT false NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "demo_lesson_boards" ADD CONSTRAINT "demo_lesson_boards_exchange_id_demo_agreements_id_fk" FOREIGN KEY ("exchange_id") REFERENCES "public"."demo_agreements"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "demo_lesson_notebooks" ADD CONSTRAINT "demo_lesson_notebooks_account_id_user_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "demo_lesson_notebooks" ADD CONSTRAINT "demo_lesson_notebooks_exchange_id_demo_agreements_id_fk" FOREIGN KEY ("exchange_id") REFERENCES "public"."demo_agreements"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "demo_library_saves" ADD CONSTRAINT "demo_library_saves_account_id_user_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "demo_library_account_idx" ON "demo_library_saves" USING btree ("account_id");
