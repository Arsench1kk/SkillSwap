import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db/client";
import {
  events,
  feedback,
  learnerRequests,
  linkTokens,
  matches,
  mentorProfiles,
  sessions,
} from "@/db/schema";
import {
  createParticipant,
  withdrawParticipantConsent,
} from "@/domain/participants";
import { createPrivateLink, verifyPrivateLink } from "@/domain/private-links";
import { getRatingPage } from "@/domain/rating-page";
import { getReportParticipant } from "@/domain/report-page";
import { getSessionPage } from "@/domain/session-page";
import { completeSession } from "./complete-session";
import { publishSession } from "./publish-session";
import { actOnSessionLink, recordSessionNoShow } from "./session-outcomes";
import { cancelLearnerRequest } from "../learner/request-actions";

const meetUrl = "https://meet.google.com/test-meeting";
const hour = 3_600_000;

async function pair() {
  const consentGivenAt = new Date();
  const learner = await createParticipant(db, {
    role: "learner",
    consentGivenAt,
  });
  const mentor = await createParticipant(db, {
    role: "mentor",
    consentGivenAt,
  });
  await db
    .insert(mentorProfiles)
    .values({ participantId: mentor.participantId });
  async function schedule(taskDescription: string, startsAt: Date) {
    const [request] = await db
      .insert(learnerRequests)
      .values({
        participantId: learner.participantId,
        taskDescription,
        taskCategory: "STEM",
        triedAlready: "Checked the example.",
        deadlineAt: new Date(Date.now() + 48 * hour),
        preferredWindows: [],
        status: "session_scheduled",
      })
      .returning();
    const [match] = await db
      .insert(matches)
      .values({
        requestId: request.id,
        mentorParticipantId: mentor.participantId,
        humanDecision: "accepted",
        status: "accepted",
        learnerAcceptedAt: consentGivenAt,
        mentorAcceptedAt: consentGivenAt,
        proposedSlotAt: startsAt,
      })
      .returning();
    const [session] = await db
      .insert(sessions)
      .values({
        matchId: match.id,
        startsAt,
        templateVersion: "l4-v1",
      })
      .returning();
    return session;
  }
  return { learner, mentor, schedule };
}

describe.skipIf(!process.env.DATABASE_URL)(
  "operator meeting publication and completion",
  () => {
    afterAll(() => pool.end());

    it("issues two private links for the selected meeting and retains unambiguous legacy access", async () => {
      const { learner, mentor, schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const first = await schedule(
        "Review the first draft",
        new Date(Date.now() + hour),
      );
      const legacy = await createPrivateLink(db, {
        purpose: "session",
        subjectType: "participant",
        subjectId: learner.participantId,
        expiresAt: new Date(Date.now() + hour),
      });
      await expect(getSessionPage(legacy.token)).resolves.toMatchObject({
        sessionId: first.id,
      });

      const other = await schedule(
        "Review the second draft",
        new Date(Date.now() + 2 * hour),
      );
      const links = await publishSession(db, {
        sessionId: other.id,
        operatorId: operator.participantId,
        meetUrl,
      });
      expect(links.learner.token).not.toBe(links.mentor.token);
      expect(links.expiresAt.getTime()).toBe(
        other.startsAt!.getTime() + 24 * hour,
      );
      await expect(getSessionPage(legacy.token)).resolves.toMatchObject({
        state: "expired",
      });
      for (const [link, person] of [
        [links.learner, learner],
        [links.mentor, mentor],
      ] as const) {
        await expect(getSessionPage(link.token)).resolves.toMatchObject({
          state: "ready",
          sessionId: other.id,
          participantId: person.participantId,
          meetUrl,
        });
        await expect(getReportParticipant(link.token)).resolves.toMatchObject({
          id: person.participantId,
        });
        await expect(
          verifyPrivateLink(db, link.token, links.expiresAt),
        ).resolves.toEqual({ status: "expired" });
      }
      const stranger = await createParticipant(db, {
        role: "learner",
        consentGivenAt: new Date(),
      });
      const mismatched = await createPrivateLink(db, {
        purpose: "session",
        subjectType: "session",
        subjectId: other.id,
        recipientParticipantId: stranger.participantId,
        expiresAt: links.expiresAt,
      });
      await expect(getSessionPage(mismatched.token)).resolves.toMatchObject({
        state: "expired",
      });
      await expect(getReportParticipant(mismatched.token)).resolves.toBeNull();
    });

    it("leaves the meeting unchanged if the operator is inactive", async () => {
      const { schedule } = await pair();
      const operator = await createParticipant(db, {
        role: "operator",
        consentGivenAt: new Date(),
      });
      await withdrawParticipantConsent(db, operator.participantId);
      const meeting = await schedule(
        "Review a chart",
        new Date(Date.now() + hour),
      );
      await expect(
        publishSession(db, {
          sessionId: meeting.id,
          operatorId: operator.participantId,
          meetUrl,
        }),
      ).rejects.toThrow("Active operator required");
      const [stored] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.id, meeting.id));
      expect(stored.meetUrl).toBeNull();
      await expect(
        db
          .select()
          .from(linkTokens)
          .where(eq(linkTokens.subjectId, meeting.id)),
      ).resolves.toEqual([]);
    });

    it("leaves no Meet URL or token if the delivery window already ended", async () => {
      const { schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const old = await schedule(
        "Older meeting",
        new Date(Date.now() - 25 * hour),
      );
      await expect(
        publishSession(db, {
          sessionId: old.id,
          operatorId: operator.participantId,
          meetUrl,
        }),
      ).rejects.toThrow("expiry");
      const [stored] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.id, old.id));
      expect(stored.meetUrl).toBeNull();
      await expect(
        db.select().from(linkTokens).where(eq(linkTokens.subjectId, old.id)),
      ).resolves.toEqual([]);
    });
    it("closes the request and meeting together when the mentor cancels", async () => {
      const { learner, mentor, schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const meeting = await schedule(
        "Review the chart",
        new Date(Date.now() + hour),
      );
      const tokens = await publishSession(db, {
        sessionId: meeting.id,
        operatorId: operator.participantId,
        meetUrl,
      });
      const [match] = await db
        .select()
        .from(matches)
        .where(eq(matches.id, meeting.matchId));
      await expect(
        cancelLearnerRequest(db, {
          requestId: match.requestId,
          dataOrigin: "rehearsal",
        }),
      ).resolves.toEqual({ ok: false, error: "state_changed" });

      const outcomes = await Promise.all([
        actOnSessionLink(db, tokens.mentor.token, "cancel"),
        actOnSessionLink(db, tokens.mentor.token, "cancel"),
      ]);
      expect(outcomes).toEqual(["ok", "ok"]);
      await expect(
        actOnSessionLink(db, tokens.learner.token, "start"),
      ).resolves.toBe("state_changed");
      for (const token of [tokens.learner.token, tokens.mentor.token]) {
        await expect(getSessionPage(token)).resolves.toMatchObject({
          state: "ready",
          completionState: "cancelled",
          meetUrl: null,
          canCancel: false,
        });
      }
      await expect(
        getReportParticipant(tokens.learner.token),
      ).resolves.toMatchObject({ id: learner.participantId });
      const [request] = await db
        .select()
        .from(learnerRequests)
        .where(eq(learnerRequests.id, match.requestId));
      expect(request.status).toBe("cancelled");
      const [stored] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.id, meeting.id));
      expect(stored).toMatchObject({
        completionState: "cancelled",
        meetUrl: null,
      });
      const log = await db
        .select()
        .from(events)
        .where(eq(events.participantId, mentor.participantId));
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({
        eventName: "session_cancelled",
        templateVersion: "l4-v1",
      });
    });

    it("records verified absence only after the slot and blocks completion and rating", async () => {
      const { learner, schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const recent = await schedule(
        "Still time to attend",
        new Date(Date.now() - 60_000),
      );
      const inProgress = await publishSession(db, {
        sessionId: recent.id,
        operatorId: operator.participantId,
        meetUrl,
      });
      await expect(
        actOnSessionLink(db, inProgress.learner.token, "cancel"),
      ).resolves.toBe("state_changed");
      const input = {
        operatorId: operator.participantId,
        absent: "mentor" as const,
      };
      await expect(
        recordSessionNoShow(db, { ...input, sessionId: recent.id }),
      ).rejects.toThrow("Wait until");

      const planned = new Date(Date.now() - hour);
      const meeting = await schedule("Missed meeting", planned);
      const tokens = await publishSession(db, {
        sessionId: meeting.id,
        operatorId: operator.participantId,
        meetUrl,
      });
      await expect(
        recordSessionNoShow(db, {
          ...input,
          operatorId: "O-0000000000",
          sessionId: meeting.id,
        }),
      ).rejects.toThrow("Active operator required");
      await expect(
        actOnSessionLink(db, tokens.learner.token, "start"),
      ).resolves.toBe("ok");
      await recordSessionNoShow(db, { ...input, sessionId: meeting.id });
      await expect(
        recordSessionNoShow(db, { ...input, sessionId: meeting.id }),
      ).rejects.toThrow("already marked");
      await expect(
        completeSession(db, {
          sessionId: meeting.id,
          operatorId: operator.participantId,
          actualStart: planned,
          actualEnd: new Date(planned.getTime() + 45 * 60_000),
        }),
      ).rejects.toThrow("Meeting unavailable");
      await expect(getSessionPage(tokens.learner.token)).resolves.toMatchObject(
        { state: "expired", canReport: true },
      );
      await expect(
        getReportParticipant(tokens.learner.token),
      ).resolves.toMatchObject({ id: learner.participantId });
      await expect(
        db.select().from(feedback).where(eq(feedback.sessionId, meeting.id)),
      ).resolves.toEqual([]);
      const [request] = await db
        .select({ status: learnerRequests.status })
        .from(learnerRequests)
        .innerJoin(matches, eq(matches.requestId, learnerRequests.id))
        .where(eq(matches.id, meeting.matchId));
      expect(request.status).toBe("no_show");
      const log = await db
        .select()
        .from(events)
        .where(eq(events.participantId, learner.participantId));
      expect(
        log.filter((event) => event.eventName === "no_show"),
      ).toMatchObject([
        {
          reasonCode: "mentor_absent",
          actor: operator.participantId,
          templateVersion: "l4-v1",
        },
      ]);
    });

    it("records one actual completion and one learner feedback across repeated commands", async () => {
      const { learner, schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const planned = new Date(Date.now() - hour);
      const meeting = await schedule("Review the chart", planned);
      const actualStart = new Date(planned.getTime() + 10 * 60_000);
      const actualEnd = new Date(actualStart.getTime() + 35 * 60_000);
      const input = {
        sessionId: meeting.id,
        operatorId: operator.participantId,
        actualStart,
        actualEnd,
      };
      const [first, retry] = await Promise.all([
        completeSession(db, input),
        completeSession(db, input),
      ]);
      expect(first.ratingLink).toBeTruthy();
      expect(retry.ratingLink).toBeTruthy();
      expect(first.expiresAt).toEqual(
        new Date(actualEnd.getTime() + 24 * hour),
      );
      expect(first.closesAt).toEqual(new Date(actualEnd.getTime() + 2 * hour));
      const [stored] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.id, meeting.id));
      expect(stored).toMatchObject({
        startsAt: planned,
        actualStartsAt: actualStart,
        endsAt: actualEnd,
        completionState: "completed",
      });
      const [request] = await db
        .select({ status: learnerRequests.status })
        .from(learnerRequests)
        .innerJoin(matches, eq(matches.requestId, learnerRequests.id))
        .where(eq(matches.id, meeting.matchId));
      expect(request.status).toBe("completed");
      const rows = await db
        .select()
        .from(feedback)
        .where(eq(feedback.sessionId, meeting.id));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        participantId: learner.participantId,
        unblocked: null,
        unblockedMissingReason: "incomplete",
      });
      for (const result of [first, retry]) {
        if (!result.ratingLink) throw new Error("Rating link missing");
        await expect(
          getRatingPage(result.ratingLink.token),
        ).resolves.toMatchObject({ state: "form", feedbackId: rows[0].id });
        await expect(
          verifyPrivateLink(db, result.ratingLink.token, result.closesAt),
        ).resolves.toMatchObject({ status: "valid" });
        await expect(
          verifyPrivateLink(db, result.ratingLink.token, result.expiresAt),
        ).resolves.toEqual({ status: "expired" });
      }
      const log = await db
        .select()
        .from(events)
        .where(eq(events.participantId, learner.participantId));
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({
        eventName: "session_completed",
        value: 35,
        actor: operator.participantId,
        timestampUtc: actualEnd,
        templateVersion: "l4-v1",
      });
      await expect(
        completeSession(db, { ...input, actualStart: planned }),
      ).rejects.toThrow("already completed");
    });

    it("requires an active operator and refuses to complete a cancelled meeting", async () => {
      const { schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const now = Date.now();
      const meeting = await schedule("Check the plan", new Date(now - hour));
      const args = {
        sessionId: meeting.id,
        operatorId: operator.participantId,
        actualStart: new Date(now - hour),
        actualEnd: new Date(now - 30 * 60_000),
      };
      await expect(
        completeSession(db, { ...args, operatorId: "O-0000000000" }),
      ).rejects.toThrow("Active operator required");
      await expect(
        completeSession(db, { ...args, actualEnd: new Date(now + hour) }),
      ).rejects.toThrow("already elapsed");
      await db
        .update(sessions)
        .set({ completionState: "cancelled" })
        .where(eq(sessions.id, meeting.id));
      await expect(completeSession(db, args)).rejects.toThrow(
        "Meeting unavailable",
      );
      await expect(
        db.select().from(feedback).where(eq(feedback.sessionId, meeting.id)),
      ).resolves.toEqual([]);
    });

    it("issues a rating link at the inclusive cutoff and rejects a retry one millisecond later", async () => {
      const { schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const cutoff = new Date();
      const actualEnd = new Date(cutoff.getTime() - 2 * hour);
      const actualStart = new Date(actualEnd.getTime() - 45 * 60_000);
      const meeting = await schedule("Review a spreadsheet", actualStart);
      const input = {
        sessionId: meeting.id,
        operatorId: operator.participantId,
        actualStart,
        actualEnd,
      };
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime(cutoff);
        const result = await completeSession(db, input);
        if (!result.ratingLink)
          throw new Error("Expected a link at the cutoff");
        await expect(
          getRatingPage(result.ratingLink.token),
        ).resolves.toMatchObject({ state: "form" });
        vi.setSystemTime(cutoff.getTime() + 1);
        await expect(completeSession(db, input)).resolves.toEqual({
          ratingLink: null,
          reason: "window_closed",
        });
        await expect(
          getRatingPage(result.ratingLink.token),
        ).resolves.toMatchObject({ state: "skipped" });
      } finally {
        vi.useRealTimers();
      }
    });

    it("commits only one outcome when operators report completion and absence concurrently", async () => {
      const { learner, schedule } = await pair();
      const first = await createParticipant(db, { role: "operator" });
      const second = await createParticipant(db, { role: "operator" });
      const actualStart = new Date(Date.now() - hour);
      const meeting = await schedule("Review the chart", actualStart);
      const [completion, absence] = await Promise.allSettled([
        completeSession(db, {
          operatorId: first.participantId,
          sessionId: meeting.id,
          actualStart,
          actualEnd: new Date(actualStart.getTime() + 45 * 60_000),
        }),
        recordSessionNoShow(db, {
          operatorId: second.participantId,
          sessionId: meeting.id,
          absent: "both",
        }),
      ]);
      const completed = completion.status === "fulfilled";
      const rejected = completed ? absence : completion;
      expect(rejected).toMatchObject({
        status: "rejected",
        reason: new Error("Meeting unavailable"),
      });
      expect(absence.status).toBe(completed ? "rejected" : "fulfilled");
      const outcome = completed ? "completed" : "no_show";
      const rows = await db
        .select({
          session: sessions.completionState,
          request: learnerRequests.status,
        })
        .from(sessions)
        .innerJoin(matches, eq(matches.id, sessions.matchId))
        .innerJoin(learnerRequests, eq(learnerRequests.id, matches.requestId))
        .where(eq(sessions.id, meeting.id));
      expect(rows).toEqual([{ session: outcome, request: outcome }]);
      const log = await db
        .select({ name: events.eventName, actor: events.actor })
        .from(events)
        .where(eq(events.participantId, learner.participantId));
      expect(log).toEqual([
        {
          name: completed ? "session_completed" : "no_show",
          actor: completed ? first.participantId : second.participantId,
        },
      ]);
      const ratings = await db
        .select({ id: feedback.id })
        .from(feedback)
        .where(eq(feedback.sessionId, meeting.id));
      expect(ratings).toHaveLength(completed ? 1 : 0);
    });

    it("records a late completion without opening a new feedback window", async () => {
      const { schedule } = await pair();
      const operator = await createParticipant(db, { role: "operator" });
      const actualStart = new Date(Date.now() - 4 * hour);
      const actualEnd = new Date(actualStart.getTime() + 45 * 60_000);
      const meeting = await schedule("Earlier meeting", actualStart);
      await expect(
        completeSession(db, {
          sessionId: meeting.id,
          operatorId: operator.participantId,
          actualStart,
          actualEnd,
        }),
      ).resolves.toEqual({
        ratingLink: null,
        reason: "window_closed",
      });
      const [stored] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.id, meeting.id));
      expect(stored.completionState).toBe("completed");
      await expect(
        db.select().from(feedback).where(eq(feedback.sessionId, meeting.id)),
      ).resolves.toEqual([]);
    });
  },
);
