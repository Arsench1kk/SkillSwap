import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  jsonb,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import {
  demoExchangeKinds,
  demoExchangeStatuses,
  type DemoExchange,
  type DemoLessonStatus,
} from "../contracts/demo-exchanges";
import { authUsers } from "./auth-schema";

export type StoredLesson = {
  id: string;
  skill: string;
  teacher: "initiator" | "partner";
  startsAt: string;
  startedAt?: string;
  status: DemoLessonStatus;
  confirmedAt?: string;
  outsideAvailability?: boolean;
  previousStartsAt?: string;
};

export const demoExchangeKind = pgEnum("demo_exchange_kind", demoExchangeKinds);
export const demoExchangeStatus = pgEnum(
  "demo_exchange_status",
  demoExchangeStatuses,
);

export const demoAgreements = pgTable(
  "demo_agreements",
  {
    id: uuid("id").primaryKey(),
    initiatorId: text("initiator_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    partnerId: text("partner_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    initiatorName: text("initiator_name").notNull(),
    partnerName: text("partner_name").notNull(),
    kind: demoExchangeKind("kind").notNull(),
    status: demoExchangeStatus("status").notNull().default("proposed"),
    goal: text("goal").notNull(),
    revision: integer("revision").notNull().default(1),
    authorId: text("author_id").notNull(),
    cost: integer("cost").notNull(),
    funded: boolean("funded").notNull().default(false),
    lessons: jsonb("lessons").$type<StoredLesson[]>().notNull(),
    cancellationBy: text("cancellation_by"),
    dispute: jsonb("dispute").$type<DemoExchange["dispute"]>(),
    resolution: text("resolution"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "demo_exchange_distinct_parties",
      sql`${table.initiatorId} <> ${table.partnerId}`,
    ),
    check("demo_exchange_cost_positive", sql`${table.cost} > 0`),
    index("demo_exchange_initiator").on(table.initiatorId, table.createdAt),
    index("demo_exchange_partner").on(table.partnerId, table.createdAt),
  ],
);

export const demoAdmins = pgTable("demo_admins", {
  id: uuid("id").defaultRandom().notNull().unique(),
  accountId: text("account_id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
});
