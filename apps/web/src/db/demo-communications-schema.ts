import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  unique,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import {
  demoNoticeKinds,
  type MessagePrivacy,
  type SharedMaterial,
} from "../contracts/demo-communications";
import type { NoticeSettings } from "@/src/contracts/demo-notice-settings";
import { authUsers } from "./auth-schema";
import { demoAgreements } from "./demo-exchange-schema";

const date = (name: string) => timestamp(name, { withTimezone: true });
const user = (name: string) =>
  text(name)
    .notNull()
    .references(() => authUsers.id, { onDelete: "cascade" });

export const demoConversations = pgTable(
  "demo_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    left: user("left_id"),
    right: user("right_id"),
    requestedBy: user("requested_by"),
    state: text().$type<"open" | "pending" | "declined">().notNull(),
    createdAt: date("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("demo_conversations_pair").on(table.left, table.right),
    index("demo_conversations_right").on(table.right),
    index("demo_conversations_requests").on(table.requestedBy, table.createdAt),
    check("demo_conversations_distinct", sql`${table.left} <> ${table.right}`),
    check(
      "demo_conversations_sender",
      sql`${table.requestedBy} IN (${table.left}, ${table.right})`,
    ),
    check(
      "demo_conversations_state",
      sql`${table.state} IN ('open','pending','declined')`,
    ),
  ],
);
export const demoMessagePreferences = pgTable(
  "demo_message_preferences",
  {
    ownerId: user("owner_id").primaryKey(),
    privacy: text().$type<MessagePrivacy>().notNull().default("requests"),
  },
  (table) => [
    check(
      "demo_message_privacy",
      sql`${table.privacy} IN ('everyone','requests','partners')`,
    ),
  ],
);
export const demoConversationPreferences = pgTable(
  "demo_conversation_preferences",
  {
    ownerId: user("owner_id"),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => demoConversations.id, { onDelete: "cascade" }),
    blocked: boolean().notNull().default(false),
    muted: boolean().notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.ownerId, table.threadId] })],
);
export const demoConversationReports = pgTable(
  "demo_conversation_reports",
  {
    ownerId: user("owner_id"),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => demoConversations.id, { onDelete: "cascade" }),
    reason: text().notNull(),
    createdAt: date("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.ownerId, table.threadId] })],
);

export const demoNoticePreferences = pgTable("demo_notice_preferences", {
  ownerId: user("owner_id").primaryKey(),
  settings: jsonb().$type<NoticeSettings>().notNull(),
});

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
    threadId: uuid("thread_id").references(() => demoConversations.id, {
      onDelete: "cascade",
    }),
    messageId: uuid("message_id"),
    eventKey: text("event_key"),
    reference: text(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    index("demo_notices_owner").on(table.ownerId, table.createdAt),
    unique("demo_notices_event").on(table.ownerId, table.eventKey),
  ],
);

export const demoMessages = pgTable(
  "demo_messages",
  {
    id: uuid("id").primaryKey(),
    agreementId: uuid("agreement_id").references(() => demoAgreements.id, {
      onDelete: "cascade",
    }),
    threadId: uuid("thread_id").references(() => demoConversations.id, {
      onDelete: "cascade",
    }),
    replyTo: uuid("reply_to"),
    editedAt: date("edited_at"),
    deletedAt: date("deleted_at"),
    pinnedAt: date("pinned_at"),
    material: jsonb().$type<SharedMaterial>(),
    senderId: text("sender_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    index("demo_messages_thread").on(table.threadId, table.sentAt),
    check(
      "demo_messages_context",
      sql`${table.agreementId} IS NOT NULL OR ${table.threadId} IS NOT NULL`,
    ),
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
