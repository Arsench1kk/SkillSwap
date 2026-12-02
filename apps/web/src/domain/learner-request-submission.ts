import { db } from "@/db/client";
import { learnerRequests, participantContacts } from "@/db/schema";
import { ensureAccountParticipant } from "@/domain/account-participants";
import { createParticipant } from "@/domain/participants";
import { recordEvent } from "@/domain/events";
import { createPrivateLink } from "@/domain/private-links";
import { transitionLearnerRequest } from "@/domain/state-machines";
import { kazakhstanLocalTimeToUtc } from "@/domain/time";
import { z } from "zod";
import { getPublishedMentorProfile } from "../services/profile/published-mentor-profiles";
import {
  addCalendarDays,
  almatyDate,
  contactIsValid,
  type LearnerRequestInput,
  validDateOnly,
} from "@/domain/learner-request-submission-rules";

// The pure rules live in learner-request-submission-rules.ts so the browser
// form can use them. Re-exported here to keep existing imports working.
export {
  addCalendarDays,
  contactIsValid,
  learnerRequestInputSchema,
  validDateOnly,
  type LearnerRequestInput,
} from "@/domain/learner-request-submission-rules";

export async function submitLearnerRequest(
  input: LearnerRequestInput,
  options: { authUserId?: string; preferredMentorPublicId?: string } = {},
) {
  if (!validDateOnly(input.deadline)) throw new Error("invalid_deadline");
  if (!contactIsValid(input.contactType, input.contact))
    throw new Error("invalid_contact");

  const now = new Date();
  const deadlineEnd = kazakhstanLocalTimeToUtc(`${input.deadline}T23:59`);
  const today = almatyDate(now);
  const eligibleDeadline =
    deadlineEnd !== null &&
    input.deadline >= today &&
    input.deadline <= addCalendarDays(today, 14);

  const windows = input.windows.map(({ start, end }) => {
    const startUtc = kazakhstanLocalTimeToUtc(start);
    const endUtc = kazakhstanLocalTimeToUtc(end);
    return startUtc && endUtc ? { startUtc, endUtc } : null;
  });
  if (
    windows.some(
      (window) =>
        !window || window.startUtc <= now || window.endUtc <= window.startUtc,
    )
  ) {
    throw new Error("invalid_time_window");
  }

  const origin = z
    .enum(["real_pilot", "constructed", "rehearsal"])
    .catch("rehearsal")
    .parse(process.env.SKILLSWAP_DATA_ORIGIN);

  return db.transaction(async (tx) => {
    const learner = options.authUserId
      ? await ensureAccountParticipant(tx, {
          authUserId: options.authUserId,
          role: "learner",
          consentGivenAt: now,
        })
      : await createParticipant(tx, { role: "learner", consentGivenAt: now });

    const contact = {
      participantId: learner.participantId,
      contactType: input.contactType,
      value: input.contact,
    };

    const taskCategory = input.category === "other" ? null : input.category;
    const eventContext = {
      participantId: learner.participantId,
      dataOrigin: origin,
    };
    await recordEvent(tx, eventContext, {
      eventName: "request_submitted",
      experiment: null,
      taskCategory,
      sourceChannel: "web",
    });
    await recordEvent(tx, eventContext, {
      eventName: "eligibility_checked",
      experiment: null,
      taskCategory,
      reasonCode:
        input.category === "other"
          ? "unsupported_category"
          : eligibleDeadline
            ? "eligible"
            : "deadline_outside_14_days",
    });

    if (input.category === "other") {
      await tx.insert(participantContacts).values(contact);
      return { status: "ineligible" as const, reason: "category" as const };
    }

    const preference =
      options.authUserId && options.preferredMentorPublicId
        ? await getPublishedMentorProfile(tx, options.preferredMentorPublicId)
        : null;
    const preferenceUnavailable = Boolean(
      options.authUserId && options.preferredMentorPublicId && !preference,
    );

    const [createdRequest] = await tx
      .insert(learnerRequests)
      .values({
        participantId: learner.participantId,
        taskCategory: input.category,
        taskDescription: input.task,
        triedAlready: input.tried,
        deadlineAt: deadlineEnd!,
        preferredWindows: windows.map((window) => ({
          startUtc: window!.startUtc.toISOString(),
          endUtc: window!.endUtc.toISOString(),
        })),
        giveBack: input.giveBack || null,
        preferredMentorPublicId: preference?.publicId,
      })
      .returning({ id: learnerRequests.id });
    await tx.insert(participantContacts).values({
      ...contact,
      learnerRequestId: createdRequest.id,
    });

    const submitted = await transitionLearnerRequest(
      tx,
      createdRequest.id,
      "submitted",
      {
        actor: { type: "participant", participantId: learner.participantId },
        source: "L1",
        reasonCode: "request_submitted",
        at: now,
      },
    );
    if (!submitted.ok) throw new Error("state_conflict");

    if (!eligibleDeadline) {
      const ineligible = await transitionLearnerRequest(
        tx,
        createdRequest.id,
        "ineligible",
        {
          actor: { type: "system" },
          source: "L1",
          reasonCode: "deadline_outside_14_days",
          at: now,
        },
      );
      if (!ineligible.ok) throw new Error("state_conflict");
      return {
        status: "ineligible" as const,
        reason: "deadline" as const,
        requestId: createdRequest.id,
        ...(preferenceUnavailable && { preferenceUnavailable: true as const }),
      };
    }

    const eligible = await transitionLearnerRequest(
      tx,
      createdRequest.id,
      "eligible",
      {
        actor: { type: "system" },
        source: "L1",
        reasonCode: "eligibility_checked",
        at: now,
      },
    );
    if (!eligible.ok) throw new Error("state_conflict");
    const privateLink = await createPrivateLink(tx, {
      purpose: "learner_status",
      subjectType: "learner_request",
      subjectId: createdRequest.id,
      expiresAt: new Date(now.getTime() + 30 * 86_400_000),
    });
    return {
      status: "eligible" as const,
      requestId: createdRequest.id,
      token: privateLink.token,
      ...(preferenceUnavailable && { preferenceUnavailable: true as const }),
    };
  });
}
