import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { DemoNoticeKind } from "@/src/contracts/demo-communications";
import {
  noticeDefaults,
  noticeSettings,
  type NoticeSettings,
} from "@/src/contracts/demo-notice-settings";
import { db } from "@/src/db/client";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import {
  demoConversations,
  demoMessages,
  demoNotifications,
  demoNoticePreferences,
} from "@/src/db/demo-communications-schema";
import { demoProfiles } from "@/src/db/demo-schema";
import { earnedMedals } from "./achievements";
import type { DemoTransaction } from "./wallet";

export async function notifyDemoRecipients(
  tx: DemoTransaction,
  owners: readonly string[],
  kind: DemoNoticeKind,
  agreementId?: string,
) {
  if (!owners.length) return;
  await tx
    .insert(demoNotifications)
    .values(
      [...new Set(owners)].map((ownerId) => ({ ownerId, kind, agreementId })),
    );
}

export async function notificationPreferences(
  owner: string,
  save?: NoticeSettings,
) {
  if (save) {
    await db
      .insert(demoNoticePreferences)
      .values({ ownerId: owner, settings: save })
      .onConflictDoUpdate({
        target: demoNoticePreferences.ownerId,
        set: { settings: save },
      });
    return save;
  }
  const [row] = await db
    .select()
    .from(demoNoticePreferences)
    .where(eq(demoNoticePreferences.ownerId, owner));
  const data = noticeSettings.safeParse(row?.settings);
  return data.success ? data.data : noticeDefaults;
}

const category = {
  message: "messages",
  message_request: "messages",
  offer: "offers",
  reminder: "reminders",
  wallet: "wallet",
  achievement: "achievements",
} as const;

async function syncDerivedNotices(owner: string, prefs: NoticeSettings) {
  const [scheduled, medals] = await Promise.all([
    db
      .select({ id: demoAgreements.id, lessons: demoAgreements.lessons })
      .from(demoAgreements)
      .where(
        and(
          or(
            eq(demoAgreements.initiatorId, owner),
            eq(demoAgreements.partnerId, owner),
          ),
          or(
            eq(demoAgreements.status, "scheduled"),
            eq(demoAgreements.status, "in_progress"),
          ),
        ),
      ),
    prefs.achievements ? earnedMedals(owner) : [],
  ]);
  const now = Date.now();
  const upcoming = new Map(
    scheduled.flatMap((exchange) =>
      exchange.lessons
        .filter(
          (row) => row.status === "scheduled" && Date.parse(row.startsAt) > now,
        )
        .map(
          (lesson) =>
            [
              "lesson:" + lesson.id + ":" + lesson.startsAt,
              { exchange: exchange.id, lesson },
            ] as const,
        ),
    ),
  );
  const changes: (typeof demoNotifications.$inferInsert)[] = [];
  if (prefs.reminders)
    for (const [eventKey, { exchange, lesson }] of upcoming) {
      if (Date.parse(lesson.startsAt) - now <= prefs.lead * 60000)
        changes.push({
          ownerId: owner,
          eventKey,
          kind: "reminder",
          agreementId: exchange,
          reference: lesson.id,
        });
    }
  for (const medal of medals)
    changes.push({
      ownerId: owner,
      eventKey: "medal:" + medal.id,
      kind: "achievement",
      reference: medal.id,
    });
  if (changes.length)
    await db
      .insert(demoNotifications)
      .values(changes)
      .onConflictDoNothing({
        target: [demoNotifications.ownerId, demoNotifications.eventKey],
      });
  return upcoming;
}

export async function listNotifications(owner: string) {
  const settings = await notificationPreferences(owner);
  const upcoming = await syncDerivedNotices(owner, settings);
  const senderId = sql<string>`case when demo_conversations.left_id = ${owner} then demo_conversations.right_id else demo_conversations.left_id end`;
  const rows = await db
    .select({
      id: demoNotifications.id,
      kind: demoNotifications.kind,
      exchangeId: demoNotifications.agreementId,
      threadId: demoNotifications.threadId,
      eventKey: demoNotifications.eventKey,
      reference: demoNotifications.reference,
      partner: sql<
        string | null
      >`case when ${demoProfiles.accountId} is not null then ${demoProfiles.details}->>'displayName'
        when ${demoAgreements.initiatorId} = ${owner} then ${demoAgreements.partnerName} else ${demoAgreements.initiatorName} end`,
      synthetic: demoProfiles.synthetic,
      avatar: sql<
        string | null
      >`case when ${demoProfiles.details} ? 'avatarImage' then '/api/demo/profile-media/' || ${demoProfiles.id} || '?kind=avatar' end`,
      body: demoMessages.body,
      createdAt: demoNotifications.createdAt,
      readAt: demoNotifications.readAt,
    })
    .from(demoNotifications)
    .leftJoin(
      demoAgreements,
      eq(demoNotifications.agreementId, demoAgreements.id),
    )
    .leftJoin(
      demoConversations,
      eq(demoNotifications.threadId, demoConversations.id),
    )
    .leftJoin(demoProfiles, eq(demoProfiles.accountId, senderId))
    .leftJoin(demoMessages, eq(demoMessages.id, demoNotifications.messageId))
    .where(eq(demoNotifications.ownerId, owner))
    .orderBy(desc(demoNotifications.createdAt))
    .limit(160);
  const grouped = new Map<string, number>();
  const out = rows.flatMap(({ eventKey, body, ...notice }) => {
    const pref = category[notice.kind as keyof typeof category];
    if (pref && !settings[pref]) return [];
    const scheduled =
      notice.kind === "reminder" ? upcoming.get(eventKey ?? "") : undefined;
    if (notice.kind === "reminder" && !scheduled) return [];
    const key =
      notice.kind === "message" && !notice.readAt && notice.threadId
        ? notice.threadId
        : undefined;
    if (key) {
      if (grouped.has(key)) return [];
      grouped.set(key, 1);
    }
    return [
      { ...notice, excerpt: body?.slice(0, 110), lesson: scheduled?.lesson },
    ];
  });
  return {
    notifications: out.slice(0, 100),
    unread: out.filter((row) => !row.readAt).length,
    settings,
  };
}

export async function markNotifications(owner: string, id?: string) {
  const [target] = id
    ? await db
        .select({
          thread: demoNotifications.threadId,
          kind: demoNotifications.kind,
        })
        .from(demoNotifications)
        .where(
          and(
            eq(demoNotifications.ownerId, owner),
            eq(demoNotifications.id, id),
          ),
        )
    : [];
  const affected =
    target?.thread && target.kind === "message"
      ? and(
          eq(demoNotifications.threadId, target.thread),
          eq(demoNotifications.kind, "message"),
        )
      : id
        ? eq(demoNotifications.id, id)
        : undefined;
  await db
    .update(demoNotifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(demoNotifications.ownerId, owner),
        isNull(demoNotifications.readAt),
        affected,
      ),
    );
  return listNotifications(owner);
}
