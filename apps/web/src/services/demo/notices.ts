import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { DemoNoticeKind } from "@/src/contracts/demo-communications";
import { db } from "@/src/db/client";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { demoNotifications } from "@/src/db/demo-communications-schema";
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

export async function listNotifications(owner: string) {
  const [notifications, [count]] = await Promise.all([
    db
      .select({
        id: demoNotifications.id,
        kind: demoNotifications.kind,
        exchangeId: demoNotifications.agreementId,
        threadId: demoNotifications.threadId,
        partner: sql<
          string | null
        >`CASE WHEN ${demoAgreements.initiatorId} = ${owner} THEN ${demoAgreements.partnerName} ELSE ${demoAgreements.initiatorName} END`,
        createdAt: demoNotifications.createdAt,
        readAt: demoNotifications.readAt,
      })
      .from(demoNotifications)
      .leftJoin(
        demoAgreements,
        eq(demoNotifications.agreementId, demoAgreements.id),
      )
      .where(eq(demoNotifications.ownerId, owner))
      .orderBy(desc(demoNotifications.createdAt))
      .limit(100),
    db
      .select({ unread: sql<number>`count(*)::int` })
      .from(demoNotifications)
      .where(
        and(
          eq(demoNotifications.ownerId, owner),
          isNull(demoNotifications.readAt),
        ),
      ),
  ]);
  return { notifications, unread: count.unread };
}

export async function markNotifications(owner: string, id?: string) {
  await db
    .update(demoNotifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(demoNotifications.ownerId, owner),
        isNull(demoNotifications.readAt),
        id ? eq(demoNotifications.id, id) : undefined,
      ),
    );
  return listNotifications(owner);
}
