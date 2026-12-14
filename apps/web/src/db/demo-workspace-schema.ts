import {
  boolean,
  jsonb,
  integer,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  BoardEntry,
  LearningResource,
  LearningStage,
} from "@/src/contracts/learning-workspace";
import { authUsers } from "./auth-schema";
import { demoAgreements } from "./demo-exchange-schema";

export const demoLessonBoards = pgTable("demo_lesson_boards", {
  lessonId: uuid("lesson_id").primaryKey(),
  exchangeId: uuid("exchange_id")
    .notNull()
    .references(() => demoAgreements.id, { onDelete: "cascade" }),
  entries: jsonb().$type<BoardEntry[]>().notNull().default([]),
});

export const demoLessonNotebooks = pgTable(
  "demo_lesson_notebooks",
  {
    accountId: text("account_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").notNull(),
    exchangeId: uuid("exchange_id")
      .notNull()
      .references(() => demoAgreements.id, { onDelete: "cascade" }),
    revision: integer().notNull().default(0),
    notes: text().notNull().default(""),
    resources: jsonb().$type<LearningResource[]>().notNull().default([]),
    stages: jsonb().$type<LearningStage[]>().notNull().default([]),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.lessonId] })],
);

export const demoLibrarySaves = pgTable(
  "demo_library_saves",
  {
    id: uuid().defaultRandom().primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    title: text().notNull(),
    text: text().notNull(),
    skill: text().notNull(),
    source: text().$type<"local" | "live" | "fallback">().notNull(),
    saved: boolean().notNull().default(false),
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("demo_library_account_idx").on(table.accountId)],
);
