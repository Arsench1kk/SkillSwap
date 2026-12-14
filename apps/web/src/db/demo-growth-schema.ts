import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "./auth-schema";

export const demoReferrals = pgTable(
  "demo_referrals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    invitedId: text("invited_id")
      .notNull()
      .unique()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    qualifiedAt: timestamp("qualified_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "demo_referral_distinct_accounts",
      sql`${table.invitedId} <> ${table.inviterId}`,
    ),
    index("demo_referrals_inviter").on(table.inviterId, table.createdAt),
  ],
);
