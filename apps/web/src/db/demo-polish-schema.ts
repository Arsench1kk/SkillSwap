import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { DemoLearningResult } from "@/src/contracts/demo-ai";
import { authUsers } from "./auth-schema";
import { demoProfiles } from "./demo-schema";

export const demoLearningMaterials = pgTable(
  "demo_learning_materials",
  {
    accountId: text("account_id").notNull(),
    lessonId: uuid("lesson_id").notNull(),
    kind: text().$type<"plan" | "next">().notNull(),
    result: jsonb().$type<DemoLearningResult>().notNull(),
  },
  (table) => [
    primaryKey({
      name: "demo_learning_materials_pkey",
      columns: [table.accountId, table.lessonId, table.kind],
    }),
    foreignKey({
      name: "demo_learning_materials_account_id_fkey",
      columns: [table.accountId],
      foreignColumns: [authUsers.id],
    }).onDelete("cascade"),
    check("demo_learning_materials_kind", sql`kind IN ('plan', 'next')`),
  ],
);

export const demoTrustReviews = pgTable(
  "demo_trust_reviews",
  {
    id: uuid().defaultRandom().primaryKey(),
    accountId: text("account_id").notNull(),
    profileId: uuid("profile_id").notNull(),
    kind: text().$type<"skill" | "report">().notNull(),
    subject: text().notNull(),
    state: text()
      .$type<"pending" | "approved" | "dismissed">()
      .notNull()
      .default("pending"),
    source: text().$type<"profile" | "message">(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    reviewerId: text("reviewer_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    note: text(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "demo_trust_reviews_account_id_fkey",
      columns: [table.accountId],
      foreignColumns: [authUsers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "demo_trust_reviews_profile_id_fkey",
      columns: [table.profileId],
      foreignColumns: [demoProfiles.id],
    }).onDelete("cascade"),
    check("demo_trust_kind", sql`kind IN ('skill', 'report')`),
    check(
      "demo_trust_state",
      sql`state IN ('pending', 'approved', 'dismissed')`,
    ),
    unique("demo_trust_unique_request").on(
      table.accountId,
      table.profileId,
      table.kind,
      table.subject,
    ),
    index("demo_trust_profile_idx").on(
      table.profileId,
      table.kind,
      table.state,
    ),
  ],
);
