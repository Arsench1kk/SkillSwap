import { and, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import type {
  DemoFeedbackInput,
  DemoMessageInput,
} from "@/src/contracts/demo-communications";
import { db } from "@/src/db/client";
import {
  demoMessages,
  demoNotifications,
  demoReviews,
} from "@/src/db/demo-communications-schema";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { containsContactData } from "@/src/domain/events";
import { DemoExchangeError } from "./exchanges";
import { notifyDemoRecipients } from "./notices";
import { recordDemoEvent } from "./profiles";
import { lockWallets } from "./wallet";

const messageFields = {
  id: demoMessages.id,
  sender: demoMessages.senderId,
  body: demoMessages.body,
  sentAt: demoMessages.sentAt,
  readAt: demoMessages.readAt,
};

const reviewFields = {
  useful: demoReviews.useful,
  trust: demoReviews.trust,
  outcome: demoReviews.outcome,
  publicReview: demoReviews.publicReview,
};

function parties(owner: string) {
  return or(
    eq(demoAgreements.initiatorId, owner),
    eq(demoAgreements.partnerId, owner),
  );
}

async function agreementContext(owner: string, id: string) {
  const [agreement] = await db
    .select()
    .from(demoAgreements)
    .where(and(eq(demoAgreements.id, id), parties(owner)))
    .limit(1);
  if (!agreement) throw new DemoExchangeError("not_found");
  const initiates = owner === agreement.initiatorId;
  return {
    agreement,
    peer: initiates ? agreement.partnerId : agreement.initiatorId,
    partner: initiates ? agreement.partnerName : agreement.initiatorName,
  };
}

export async function listMessages(owner: string, exchange?: string) {
  const context = exchange ? await agreementContext(owner, exchange) : null;
  const thread = context
    ? await db.transaction(async (tx) => {
        const agreementId = context.agreement.id;
        const readAt = new Date();
        await tx
          .update(demoMessages)
          .set({ readAt })
          .where(
            and(
              eq(demoMessages.agreementId, agreementId),
              ne(demoMessages.senderId, owner),
              isNull(demoMessages.readAt),
            ),
          );
        await tx
          .update(demoNotifications)
          .set({ readAt })
          .where(
            and(
              eq(demoNotifications.agreementId, agreementId),
              eq(demoNotifications.ownerId, owner),
              eq(demoNotifications.kind, "message"),
              isNull(demoNotifications.readAt),
            ),
          );
        const messages = await tx
          .select(messageFields)
          .from(demoMessages)
          .where(eq(demoMessages.agreementId, agreementId))
          .orderBy(desc(demoMessages.sentAt), desc(demoMessages.id))
          .limit(100);
        return {
          id: agreementId,
          partner: context.partner,
          messages: messages.reverse().map(({ sender, ...message }) => ({
            ...message,
            mine: sender === owner,
          })),
        };
      })
    : null;

  const rows = await db
    .select({
      id: demoAgreements.id,
      partner: sql<string>`CASE WHEN ${demoAgreements.initiatorId} = ${owner} THEN ${demoAgreements.partnerName} ELSE ${demoAgreements.initiatorName} END`,
      unread: sql<number>`(SELECT count(*)::int FROM ${demoMessages}
      WHERE ${demoMessages.agreementId} = ${demoAgreements.id}
      AND ${demoMessages.senderId} <> ${owner} AND ${demoMessages.readAt} IS NULL)`,
    })
    .from(demoAgreements)
    .where(parties(owner))
    .orderBy(desc(demoAgreements.createdAt))
    .limit(100);
  return { threads: rows, thread };
}

export async function sendMessage(owner: string, input: DemoMessageInput) {
  const { agreement, peer } = await agreementContext(owner, input.exchangeId);
  if (containsContactData(input.body))
    throw new DemoExchangeError("invalid_offer");
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(demoMessages)
      .values({
        id: input.id,
        agreementId: agreement.id,
        senderId: owner,
        body: input.body,
      })
      .onConflictDoNothing()
      .returning(messageFields);
    if (created) {
      await notifyDemoRecipients(tx, [peer], "message", agreement.id);
      const { sender, ...message } = created;
      return { ...message, mine: sender === owner };
    }
    const [existing] = await tx
      .select(messageFields)
      .from(demoMessages)
      .where(
        and(
          eq(demoMessages.id, input.id),
          eq(demoMessages.senderId, owner),
          eq(demoMessages.agreementId, agreement.id),
        ),
      );
    if (!existing) throw new DemoExchangeError("changed");
    const { sender, ...message } = existing;
    return { ...message, mine: sender === owner };
  });
}

async function feedbackContext(
  owner: string,
  exchange: string,
  lessonId: string,
) {
  const context = await agreementContext(owner, exchange);
  const lesson = context.agreement.lessons.find(({ id }) => id === lessonId);
  if (!lesson) throw new DemoExchangeError("not_found");
  const closesAt = lesson.confirmedAt
    ? new Date(lesson.confirmedAt).getTime() + 48 * 3_600_000
    : (context.agreement.deadlineAt?.getTime() ?? 0);
  return {
    ...context,
    lesson,
    open: lesson.status === "confirmed" && Date.now() <= closesAt,
  };
}

export async function readFeedback(
  owner: string,
  exchange: string,
  lessonId: string,
) {
  const { open, partner, lesson, agreement } = await feedbackContext(
    owner,
    exchange,
    lessonId,
  );
  const [feedback] = await db
    .select(reviewFields)
    .from(demoReviews)
    .where(
      and(
        eq(demoReviews.lessonId, lessonId),
        eq(demoReviews.reviewerId, owner),
      ),
    )
    .limit(1);
  return {
    feedback: feedback ?? null,
    canReview: open && !feedback,
    partner,
    skill: lesson.skill,
    learner:
      (lesson.teacher === "initiator"
        ? agreement.partnerId
        : agreement.initiatorId) === owner,
  };
}

export async function submitFeedback(
  owner: string,
  exchange: string,
  lessonId: string,
  input: DemoFeedbackInput,
) {
  const { agreement, peer, lesson, open } = await feedbackContext(
    owner,
    exchange,
    lessonId,
  );
  if (!open) throw new DemoExchangeError("not_allowed");
  if (containsContactData(input.outcome))
    throw new DemoExchangeError("invalid_offer");

  await db.transaction(async (tx) => {
    const [first] = await tx
      .insert(demoReviews)
      .values({
        agreementId: agreement.id,
        lessonId,
        reviewerId: owner,
        recipientId: peer,
        ...input,
      })
      .onConflictDoNothing()
      .returning({ lessonId: demoReviews.lessonId });
    if (!first) return;
    const actor = (await lockWallets(tx, [owner])).get(owner)!;
    const teaches =
      (lesson.teacher === "initiator"
        ? agreement.initiatorId
        : agreement.partnerId) === owner;
    await recordDemoEvent(tx, "feedback_submitted", actor.id, {
      agreementId: agreement.id,
      sessionId: lessonId,
      usefulScore: input.useful,
      trustScore: input.trust,
      reviewerRole: teaches ? "teacher" : "learner",
    });
  });
  return readFeedback(owner, exchange, lessonId);
}
