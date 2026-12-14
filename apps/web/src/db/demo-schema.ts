import type { DemoAiFallback } from "@/src/contracts/demo-ai";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { DemoOnboardingDraft } from "../contracts/demo-onboarding";
import type { DemoProfileInput } from "../contracts/demo-profile";
import { authUsers } from "./auth-schema";

export const demoProfiles = pgTable(
  "demo_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: text("account_id")
      .unique()
      .references(() => authUsers.id, {
        onDelete: "cascade",
      }),
    details: jsonb("details")
      .$type<Omit<DemoProfileInput, "visible">>()
      .notNull(),
    synthetic: boolean("synthetic").notNull().default(false),
    visible: boolean("visible").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("demo_profiles_visible").on(table.visible),
    check(
      "demo_profiles_owner_or_fixture",
      sql`${table.accountId} IS NOT NULL OR ${table.synthetic}`,
    ),
  ],
);

export const demoSavedProfiles = pgTable(
  "demo_saved_profiles",
  {
    accountId: text("account_id")
      .notNull()
      .references(() => authUsers.id, {
        onDelete: "cascade",
      }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => demoProfiles.id, {
        onDelete: "cascade",
      }),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.profileId] }),
    index("demo_saved_profiles_profile_id").on(table.profileId),
  ],
);

export type DemoEventKind =
  | "onboarding_completed"
  | "search_performed"
  | "match_requested"
  | "match_results_shown"
  | "match_selected"
  | "coins_issued"
  | "coins_reserved"
  | "coins_released"
  | "coins_transferred"
  | "topup_started"
  | "topup_succeeded"
  | "topup_failed"
  | "offer_revised"
  | "session_no_show_verified"
  | "skill_review_requested"
  | "profile_reported"
  | "trust_review_resolved"
  | "offer_sent"
  | "offer_accepted"
  | "offer_declined"
  | "offer_expired"
  | "session_scheduled"
  | "session_started"
  | "session_confirmed"
  | "exchange_cancelled"
  | "exchange_completed"
  | "dispute_opened"
  | "dispute_resolved"
  | "feedback_submitted"
  | "signup_completed"
  | "referral_attributed"
  | "referral_qualified"
  | "reward_claimed";
export type DemoEventProperties = {
  resultCount?: number;
  revision?: number;
  filteredByCity?: boolean;
  filteredByLanguage?: boolean;
  savedOnly?: boolean;
  matchRequestId?: string;
  mutualCount?: number;
  category?: "design" | "data" | "programming" | "languages" | "other";
  incoming?: boolean;
  beneficiaryId?: string;
  candidateIds?: string[];
  engineMode?: "local" | "live";
  engineFallback?: DemoAiFallback;
  offerKind?: "SWAP" | "LESSON";
  transactionId?: string;
  amount?: number;
  amountKzt?: number;
  reason?: string;
  agreementId?: string;
  sessionId?: string;
  usefulScore?: number;
  trustScore?: number;
  source?: "direct" | "referral";
  reviewerRole?: "learner" | "teacher";
};

export const demoEvents = pgTable(
  "demo_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventName: text("event_name").$type<DemoEventKind>().notNull(),
    actorProfileId: uuid("actor_profile_id"),
    operationKey: text("operation_key").unique(),
    properties: jsonb("properties").$type<DemoEventProperties>().notNull(),
    dataset: text("dataset")
      .$type<"observed_demo" | "synthetic_history">()
      .notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("demo_events_dataset_time").on(table.dataset, table.occurredAt),
  ],
);

export const demoOnboardingDrafts = pgTable("demo_onboarding_drafts", {
  accountId: text("account_id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  details: jsonb("details").$type<DemoOnboardingDraft>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
