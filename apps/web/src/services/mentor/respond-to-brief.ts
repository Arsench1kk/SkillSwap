import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import {
  learnerRequests,
  matches,
  mentorBriefs,
  participants,
} from "@/db/schema";
import type { DatabaseTransaction } from "@/db/types";
import { containsContactData, recordEvent } from "@/domain/events";
import { currentDataOrigin } from "@/domain/mentor-brief-page";
import {
  hasLiveMentorBriefLink,
  verifyPrivateLink,
} from "@/domain/private-links";
import {
  transitionLearnerRequest,
  transitionMentorBrief,
} from "@/domain/state-machines";
import { kazakhstanLocalTimeToUtc } from "@/domain/time";
import type { Translator } from "@/src/i18n/translate";

export const briefActionInput = z
  .object({
    action: z.enum(["propose", "decline", "withdraw"]),
    windowIndex: z.union([z.string(), z.null()]).optional(),
    suggestedAt: z.union([z.string(), z.null()]).optional(),
    reasonCode: z.union([z.string(), z.null()]).optional(),
    note: z.union([z.string().max(280), z.null()]).optional(),
  })
  .strict();

const declineReasonCodes = [
  "not_my_skill",
  "no_time_before_deadline",
  "task_unclear",
  "unfamiliar_person",
  "other",
] as const;

type BriefAccess =
  | { kind: "private"; briefId: string; token: string }
  | { kind: "account"; briefId: string; mentorParticipantId: string };

export async function respondToBrief(
  access: BriefAccess,
  input: z.infer<typeof briefActionInput>,
  t: Translator,
) {
  const unavailable = (status = 409) =>
    Response.json({ message: t("briefActionUnavailable") }, { status });

  try {
    const [brief] = await db
      .select({
        id: mentorBriefs.id,
        requestId: mentorBriefs.requestId,
        mentorParticipantId: mentorBriefs.mentorParticipantId,
        templateVersion: mentorBriefs.templateVersion,
        answerBy: mentorBriefs.answerBy,
        status: mentorBriefs.status,
        requestStatus: learnerRequests.status,
        deadlineAt: learnerRequests.deadlineAt,
        mentorRole: participants.role,
        mentorStatus: participants.status,
      })
      .from(mentorBriefs)
      .innerJoin(
        learnerRequests,
        eq(mentorBriefs.requestId, learnerRequests.id),
      )
      .innerJoin(
        participants,
        eq(mentorBriefs.mentorParticipantId, participants.participantId),
      )
      .where(
        and(
          eq(mentorBriefs.id, access.briefId),
          access.kind === "account"
            ? and(
                eq(
                  mentorBriefs.mentorParticipantId,
                  access.mentorParticipantId,
                ),
                hasLiveMentorBriefLink(db, mentorBriefs.id),
              )
            : undefined,
        ),
      )
      .limit(1);
    if (
      !brief ||
      brief.mentorRole !== "mentor" ||
      brief.mentorStatus !== "active"
    )
      return unavailable(410);
    const now = new Date();
    if (
      brief.requestStatus === "cancelled" ||
      brief.answerBy <= now ||
      brief.deadlineAt <= now ||
      ["confirmed", "completed", "no_reply", "expired", "withdrawn"].includes(
        brief.status,
      )
    )
      return unavailable(409);

    const [match, ambiguous] = await db
      .select({
        id: matches.id,
        mentorAcceptedAt: matches.mentorAcceptedAt,
        status: matches.status,
      })
      .from(matches)
      .where(
        and(
          eq(matches.requestId, brief.requestId),
          eq(matches.mentorParticipantId, brief.mentorParticipantId),
        ),
      )
      .limit(2);
    if (!match || ambiguous) return unavailable(409);
    if (
      match.status === "accepted" ||
      brief.requestStatus === "session_scheduled"
    )
      return unavailable(409);

    const eventContext = {
      participantId: brief.mentorParticipantId,
      dataOrigin: currentDataOrigin(),
      templateVersion: brief.templateVersion,
    };

    async function lockResponse(tx: DatabaseTransaction) {
      const [currentBrief] = await tx
        .select({
          status: mentorBriefs.status,
          answerBy: mentorBriefs.answerBy,
        })
        .from(mentorBriefs)
        .where(eq(mentorBriefs.id, brief.id))
        .for("update");
      const [currentRequest] = await tx
        .select({
          status: learnerRequests.status,
          deadlineAt: learnerRequests.deadlineAt,
          windows: learnerRequests.preferredWindows,
        })
        .from(learnerRequests)
        .where(eq(learnerRequests.id, brief.requestId))
        .for("update");
      const [currentMatch] = await tx
        .select({
          humanDecision: matches.humanDecision,
          status: matches.status,
          mentorAcceptedAt: matches.mentorAcceptedAt,
        })
        .from(matches)
        .where(eq(matches.id, match.id))
        .for("update");
      const [mentor] = await tx
        .select({ id: participants.participantId })
        .from(participants)
        .where(
          and(
            eq(participants.participantId, brief.mentorParticipantId),
            eq(participants.role, "mentor"),
            eq(participants.status, "active"),
          ),
        )
        .for("share");
      const at = new Date();
      const live =
        access.kind === "private"
          ? (await verifyPrivateLink(tx, access.token, at)).status === "valid"
          : (
              await tx
                .select({ id: mentorBriefs.id })
                .from(mentorBriefs)
                .where(
                  and(
                    eq(mentorBriefs.id, brief.id),
                    hasLiveMentorBriefLink(tx, brief.id, at),
                  ),
                )
                .limit(1)
            ).length === 1;
      if (
        !mentor ||
        !live ||
        !currentBrief ||
        currentBrief.answerBy <= at ||
        !currentRequest ||
        currentRequest.deadlineAt <= at ||
        !["matching", "matched"].includes(currentRequest.status) ||
        !currentMatch ||
        !["proposed", "declined"].includes(currentMatch.status)
      )
        throw new Error("state_conflict");
      return { currentBrief, currentRequest, currentMatch, at };
    }

    if (input.action === "decline") {
      if (brief.status === "declined") return unavailable(409);
      const reasonCode = declineReasonCodes.find(
        (reason) => reason === input.reasonCode,
      );
      if (!reasonCode) {
        return unavailable(400);
      }
      const note = input.note?.trim() || null;
      if (note && containsContactData(note)) return unavailable(400);
      await db.transaction(async (tx) => {
        await lockResponse(tx);
        const result = await transitionMentorBrief(tx, brief.id, "declined", {
          actor: {
            type: "participant",
            participantId: brief.mentorParticipantId,
          },
          source: "mentor_brief_page",
          reasonCode: "mentor_declined",
        });
        if (!result.ok) throw new Error("state_conflict");
        await tx
          .update(matches)
          .set({ status: "declined" })
          .where(eq(matches.id, match.id));
        await recordEvent(tx, eventContext, {
          eventName: "decline_reason",
          reasonCode,
          note,
        });
      });
      return Response.json({ ok: true });
    }

    if (brief.status === "slot_proposed" && input.action === "withdraw") {
      // This is a new append-only event; the earlier proposal remains in the log.
      await db.transaction(async (tx) => {
        const { currentBrief } = await lockResponse(tx);
        if (currentBrief.status !== "slot_proposed")
          throw new Error("state_conflict");
        const result = await transitionMentorBrief(tx, brief.id, "withdrawn", {
          actor: {
            type: "participant",
            participantId: brief.mentorParticipantId,
          },
          source: "mentor_brief_page",
          reasonCode: "mentor_withdrew_before_confirmation",
        });
        if (!result.ok) throw new Error("state_conflict");
        await tx
          .update(matches)
          .set({ status: "withdrawn" })
          .where(eq(matches.id, match.id));
        await recordEvent(tx, eventContext, { eventName: "mentor_withdrew" });
      });
      return Response.json({ ok: true });
    }
    if (input.action === "withdraw") return unavailable(409);

    const result = await db.transaction(async (tx) => {
      const { currentBrief, currentRequest, currentMatch, at } =
        await lockResponse(tx);

      let proposedAt: Date | null = null;
      if (input.windowIndex === "other" && input.suggestedAt) {
        proposedAt = kazakhstanLocalTimeToUtc(input.suggestedAt);
      } else if (input.windowIndex && /^\d+$/.test(input.windowIndex)) {
        const window = currentRequest.windows[Number(input.windowIndex)];
        if (window) proposedAt = new Date(window.startUtc);
      }
      if (
        !proposedAt ||
        Number.isNaN(proposedAt.getTime()) ||
        proposedAt <= at ||
        proposedAt > currentRequest.deadlineAt
      )
        return "invalid_time" as const;
      if (currentBrief.status === "invited") {
        const viewed = await transitionMentorBrief(
          tx,
          brief.id,
          "viewed",
          {
            actor: {
              type: "participant",
              participantId: brief.mentorParticipantId,
            },
            source: "mentor_brief_page",
            reasonCode: "mentor_opened_brief",
          },
          { input: { eventName: "mentor_viewed" } },
        );
        if (!viewed.ok) throw new Error("state_conflict");
      }
      if (
        currentBrief.status === "invited" ||
        currentBrief.status === "viewed"
      ) {
        const accepted = await transitionMentorBrief(tx, brief.id, "accepted", {
          actor: {
            type: "participant",
            participantId: brief.mentorParticipantId,
          },
          source: "mentor_brief_page",
          reasonCode: "mentor_accepted_brief",
        });
        if (!accepted.ok) throw new Error("state_conflict");
      }
      if (["invited", "viewed", "accepted"].includes(currentBrief.status)) {
        const proposed = await transitionMentorBrief(
          tx,
          brief.id,
          "slot_proposed",
          {
            actor: {
              type: "participant",
              participantId: brief.mentorParticipantId,
            },
            source: "mentor_brief_page",
            reasonCode: "mentor_proposed_time",
          },
        );
        if (!proposed.ok) throw new Error("state_conflict");
      } else if (currentBrief.status === "declined") {
        const proposed = await transitionMentorBrief(
          tx,
          brief.id,
          "slot_proposed",
          {
            actor: {
              type: "participant",
              participantId: brief.mentorParticipantId,
            },
            source: "mentor_brief_page",
            reasonCode: "mentor_changed_decline_to_proposal",
          },
        );
        if (!proposed.ok) throw new Error("state_conflict");
      } else if (currentBrief.status !== "slot_proposed") {
        throw new Error("state_conflict");
      }

      if (currentRequest.status === "matching") {
        if (currentMatch.humanDecision !== "accepted")
          throw new Error("state_conflict");
        const matched = await transitionLearnerRequest(
          tx,
          brief.requestId,
          "matched",
          {
            actor: { type: "system" },
            source: "mentor_brief_page",
            reasonCode: "mentor_proposed_time",
            at,
          },
        );
        if (!matched.ok) throw new Error("state_conflict");
      }

      await tx
        .update(matches)
        .set({
          proposedSlotAt: proposedAt,
          mentorAcceptedAt: currentMatch.mentorAcceptedAt ?? at,
          status: "proposed",
        })
        .where(eq(matches.id, match.id));
      await recordEvent(tx, eventContext, {
        eventName: "mentor_accepted",
        timestampUtc: at,
      });
      await recordEvent(tx, eventContext, {
        eventName: "slot_proposed",
        timestampUtc: at,
      });
    });
    if (result === "invalid_time") return unavailable(400);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "state_conflict")
      return unavailable(409);
    return unavailable(500);
  }
}
