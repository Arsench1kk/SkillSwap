import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { demoNoticeKinds } from "../contracts/demo-communications";
import { authUsers } from "./auth-schema";
import { demoAgreements } from "./demo-exchange-schema";

export const demoNoticeKind = pgEnum("demo_notice_kind", demoNoticeKinds);
export const demoNotifications = pgTable(
  "demo_notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    agreementId: uuid("agreement_id").references(() => demoAgreements.id, {
      onDelete: "cascade",
    }),
    kind: demoNoticeKind("kind").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [index("demo_notices_owner").on(table.ownerId, table.createdAt)],
);

export const demoMessages = pgTable(
  "demo_messages",
  {
    id: uuid("id").primaryKey(),
    agreementId: uuid("agreement_id")
      .notNull()
      .references(() => demoAgreements.id, { onDelete: "cascade" }),
    senderId: text("sender_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    index("demo_messages_agreement").on(table.agreementId, table.sentAt),
  ],
);

export const demoReviews = pgTable(
  "demo_reviews",
  {
    agreementId: uuid("agreement_id")
      .notNull()
      .references(() => demoAgreements.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").notNull(),
    reviewerId: text("reviewer_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    useful: integer("useful").notNull(),
    trust: integer("trust").notNull(),
    outcome: text("outcome").notNull(),
    publicReview: boolean("public_review").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.lessonId, table.reviewerId] }),
    index("demo_reviews_recipient").on(table.recipientId),
    check(
      "demo_review_bounded_scores",
      sql`${table.useful} BETWEEN 1 AND 5 AND ${table.trust} BETWEEN 1 AND 5`,
    ),
  ],
);
