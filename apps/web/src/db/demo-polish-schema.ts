import {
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
    accountId: text("account_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").notNull(),
    kind: text().$type<"plan" | "next">().notNull(),
    result: jsonb().$type<DemoLearningResult>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.lessonId, table.kind] }),
  ],
);

export const demoTrustReviews = pgTable(
  "demo_trust_reviews",
  {
    id: uuid().defaultRandom().primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => demoProfiles.id, { onDelete: "cascade" }),
    kind: text().$type<"skill" | "report">().notNull(),
    subject: text().notNull(),
    state: text()
      .$type<"pending" | "approved" | "dismissed">()
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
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
