import { and, eq, or } from "drizzle-orm";
import type { DemoFeedbackInput } from "@/src/contracts/demo-communications";
import { db } from "@/src/db/client";
import { demoReviews } from "@/src/db/demo-communications-schema";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { containsContactData } from "@/src/domain/events";
import { DemoExchangeError } from "./exchanges";
import { recordDemoEvent } from "./profiles";
import { lockWallets } from "./wallet";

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
