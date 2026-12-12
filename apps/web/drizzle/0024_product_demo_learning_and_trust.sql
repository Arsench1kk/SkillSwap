CREATE TABLE "demo_learning_materials" (
  "account_id" text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "lesson_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "result" jsonb NOT NULL,
  CONSTRAINT "demo_learning_materials_pkey" PRIMARY KEY ("account_id", "lesson_id", "kind"),
  CONSTRAINT "demo_learning_materials_kind" CHECK ("kind" IN ('plan', 'next'))
);
--> statement-breakpoint
CREATE TABLE "demo_trust_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "account_id" text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "profile_id" uuid NOT NULL REFERENCES "demo_profiles" ("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "subject" text NOT NULL,
  "state" text NOT NULL DEFAULT 'pending',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "demo_trust_unique_request" UNIQUE ("account_id", "profile_id", "kind", "subject"),
  CONSTRAINT "demo_trust_kind" CHECK ("kind" IN ('skill', 'report')),
  CONSTRAINT "demo_trust_state" CHECK ("state" IN ('pending', 'approved', 'dismissed'))
);
--> statement-breakpoint
CREATE INDEX "demo_trust_profile_idx" ON "demo_trust_reviews" ("profile_id", "kind", "state");
