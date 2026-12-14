import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { walletKinds } from "../contracts/demo-economy";
import { authUsers } from "./auth-schema";

export const demoWalletKind = pgEnum("demo_wallet_kind", walletKinds);

export const demoWallets = pgTable(
  "demo_wallets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .unique()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    available: integer("available").notNull().default(0),
    reserved: integer("reserved").notNull().default(0),
  },
  (table) => [
    check(
      "demo_wallet_nonnegative",
      sql`${table.available} >= 0 AND ${table.reserved} >= 0`,
    ),
  ],
);

export const demoWalletEntries = pgTable(
  "demo_wallet_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => demoWallets.id, { onDelete: "cascade" }),
    kind: demoWalletKind("kind").notNull(),
    operation: text("operation").notNull(),
    availableDelta: integer("available_delta").notNull(),
    reservedDelta: integer("reserved_delta").notNull(),
    referenceId: text("reference_id"),
    amountKzt: integer("amount_kzt"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("demo_wallet_entry_operation").on(table.walletId, table.operation),
    index("demo_wallet_entry_history").on(table.walletId, table.createdAt),
  ],
);
