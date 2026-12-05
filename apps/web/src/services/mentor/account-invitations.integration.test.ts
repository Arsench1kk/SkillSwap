import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { GET as list } from "../../../app/api/account/mentor-invitations/route";
import {
  GET,
  POST,
} from "../../../app/api/account/mentor-invitations/[id]/route";
import { db, pool } from "@/db/client";
import {
  authUsers,
  events,
  learnerRequests,
  matches,
  mentorBriefs,
  mentorProfiles,
  sessions,
  skillEvidence,
} from "@/db/schema";
import { ensureAccountParticipant } from "@/domain/account-participants";
import { createParticipant } from "@/domain/participants";
import { createPrivateLink, revokePrivateLink } from "@/domain/private-links";
import { getMentorBriefPage } from "@/domain/mentor-brief-page";
import { formatKazakhstanTime } from "@/domain/time";
import { confirmLearnerMatch } from "../learner/request-actions";
import { issueMentorBrief } from "./issue-mentor-brief";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

describe.skipIf(!process.env.DATABASE_URL)("account mentor invitations", () => {
  afterAll(() => pool.end());

  it("authorizes a real invite, shares M2 actions and respects private-link revocation", async () => {
    const now = new Date();
    const operator = await createParticipant(db, { role: "operator" });
    const learner = await createParticipant(db, {
      role: "learner",
      consentGivenAt: now,
    });
    const id = randomUUID();
    await db.insert(authUsers).values({
      id,
      name: "Synthetic Mentor",
      email: `${id}@example.test`,
      activeRole: "mentor",
    });
    const mentor = await ensureAccountParticipant(db, {
      authUserId: id,
      role: "mentor",
      consentGivenAt: now,
    });
    await db
      .insert(mentorProfiles)
      .values({ participantId: mentor.participantId });
    const [skill] = await db
      .insert(skillEvidence)
      .values({
        mentorParticipantId: mentor.participantId,
        category: "STEM",
        topic: "Spreadsheet charts",
        proofType: "project",
        verificationState: "verified",
        verifiedAt: now,
        verifiedBy: operator.participantId,
      })
      .returning({ id: skillEvidence.id });
    const start = new Date(Date.now() + 3_600_000);
    const [request] = await db
      .insert(learnerRequests)
      .values({
        participantId: learner.participantId,
        taskCategory: "STEM",
        taskDescription: "Review a chart with private@example.test",
        triedAlready: "Checked the formula",
        status: "eligible",
        deadlineAt: new Date(Date.now() + 72 * 3_600_000),
        preferredWindows: [
          {
            startUtc: start.toISOString(),
            endUtc: new Date(start.getTime() + 3_600_000).toISOString(),
          },
        ],
      })
      .returning();
    const invite = await issueMentorBrief(db, {
      operatorId: operator.participantId,
      requestId: request.id,
      skillId: skill.id,
      reason: "Topic matches",
    });
    const endpoint = "http://localhost/api/account/mentor-invitations";
    const context = { params: Promise.resolve({ id: invite.briefId }) };
    const read = () =>
      GET(new Request(`${endpoint}/${invite.briefId}`), context);
    const write = () =>
      POST(
        new Request(`${endpoint}/${invite.briefId}`, {
          method: "POST",
          body: JSON.stringify({ action: "propose", windowIndex: "0" }),
        }),
        context,
      );
    expect((await read()).status).toBe(401);
    getSession.mockResolvedValue({ user: { id, activeRole: "learner" } });
    expect((await read()).status).toBe(403);
    getSession.mockResolvedValue({
      user: { id: randomUUID(), activeRole: "mentor" },
    });
    expect((await read()).status).toBe(404);
    expect((await write()).status).toBe(404);

    getSession.mockResolvedValue({ user: { id, activeRole: "mentor" } });
    const inbox = await (await list(new Request(endpoint))).json();
    expect(inbox).toEqual({
      invitations: [
        {
          id: invite.briefId,
          taskDescription: "Review a chart with •••",
          answerBy: invite.answerBy.toISOString(),
          state: "unanswered",
        },
      ],
    });
    const detail = await (await read()).json();
    expect(detail.brief).toMatchObject({ state: "unanswered" });
    expect(detail.brief).not.toHaveProperty("token");
    expect((await write()).status).toBe(200);
    expect((await (await read()).json()).brief.state).toBe("answered");
    const views = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.participantId, mentor.participantId),
          eq(events.eventName, "mentor_viewed"),
        ),
      );
    expect(views).toHaveLength(1);

    const snapshotTime = Date.now();
    const hour = 3_600_000;
    const at = (hours: number) => new Date(snapshotTime + hours * hour);
    const addInvitation = async (
      status: (typeof mentorBriefs.$inferInsert)["status"],
      sentAt: number,
      answerBy: number,
      deadline: number,
      requestStatus: (typeof learnerRequests.$inferInsert)["status"] = "matching",
    ) => {
      const [row] = await db
        .insert(learnerRequests)
        .values({
          participantId: learner.participantId,
          taskCategory: "STEM",
          taskDescription: "Synthetic sorting fixture",
          triedAlready: "Checked the source",
          status: requestStatus,
          deadlineAt: at(deadline),
          preferredWindows: [],
        })
        .returning({ id: learnerRequests.id });
      const [brief] = await db
        .insert(mentorBriefs)
        .values({
          requestId: row.id,
          mentorParticipantId: mentor.participantId,
          templateVersion: "m2-sort-test-v1",
          sentAt: at(sentAt),
          answerBy: at(answerBy),
          status,
        })
        .returning({ id: mentorBriefs.id });
      await createPrivateLink(db, {
        purpose: "mentor_brief",
        subjectType: "mentor_brief",
        subjectId: brief.id,
        expiresAt: at(48),
      });
      return brief.id;
    };
    const [
      urgent,
      newerTie,
      olderTie,
      normal,
      expired,
      declined,
      withdrawn,
      cancelled,
      confirmed,
    ] = await Promise.all([
      addInvitation("viewed", -6, 30, 1),
      addInvitation("invited", -3, 4, 20),
      addInvitation("invited", -4, 4, 20),
      addInvitation("invited", -5, 12, 20),
      addInvitation("invited", -1, -0.5, 20),
      addInvitation("declined", -2, 12, 20),
      addInvitation("withdrawn", -7, 12, 20),
      addInvitation("invited", -8, 12, 20, "cancelled"),
      addInvitation("confirmed", -9, 12, 20, "session_scheduled"),
    ]);
    const { invitations } = await (await list(new Request(endpoint))).json();
    expect(
      invitations.map(({ id, state }: { id: string; state: string }) => [
        id,
        state,
      ]),
    ).toEqual([
      [urgent, "unanswered"],
      [newerTie, "unanswered"],
      [olderTie, "unanswered"],
      [normal, "unanswered"],
      [invite.briefId, "answered"],
      [expired, "expired"],
      [declined, "declined"],
      [withdrawn, "withdrawn"],
      [cancelled, "cancelled"],
      [confirmed, "confirmed"],
    ]);
    expect(invitations[0].answerBy).toBe(at(1).toISOString());
    expect(invitations[4]).toMatchObject({
      proposedSlotAt: start.toISOString(),
    });
    expect(invitations[5]).not.toHaveProperty("proposedSlotAt");

    const [match] = await db
      .select({ id: matches.id })
      .from(matches)
      .where(eq(matches.requestId, request.id));
    await expect(
      confirmLearnerMatch(db, {
        requestId: request.id,
        dataOrigin: "rehearsal",
        proposal: { matchId: match.id, startsAt: start.toISOString() },
      }),
    ).resolves.toEqual({ ok: true });
    const setMeeting = (
      startsAt: Date | null,
      completionState: "scheduled" | "cancelled" = "scheduled",
    ) =>
      db
        .update(sessions)
        .set({ startsAt, completionState })
        .where(eq(sessions.matchId, match.id));
    const savedStart = at(2);
    await setMeeting(savedStart);
    const confirmedDetail = (await (await read()).json()).brief;
    expect(confirmedDetail).toMatchObject({
      state: "confirmed",
      confirmedTime: formatKazakhstanTime(savedStart, "en"),
      showSessionLinkNote: true,
    });
    expect(confirmedDetail).not.toHaveProperty("proposedSlot");
    expect(confirmedDetail).not.toHaveProperty("token");
    expect(confirmedDetail).not.toHaveProperty("meetUrl");
    await expect(
      getMentorBriefPage(invite.link.token, "ru"),
    ).resolves.toMatchObject({
      state: "confirmed",
      confirmedTime: formatKazakhstanTime(savedStart, "ru"),
      showSessionLinkNote: true,
    });
    expect((await write()).status).toBe(409);

    await setMeeting(null);
    expect((await (await read()).json()).brief).toMatchObject({
      state: "confirmed",
      showSessionLinkNote: false,
    });
    expect((await (await read()).json()).brief).not.toHaveProperty(
      "confirmedTime",
    );
    await setMeeting(at(-25));
    expect((await read()).status).toBe(404);
    await expect(getMentorBriefPage(invite.link.token)).resolves.toMatchObject({
      state: "expired",
    });
    await setMeeting(savedStart, "cancelled");
    expect((await (await read()).json()).brief).toMatchObject({
      state: "cancelled",
    });
    await expect(getMentorBriefPage(invite.link.token)).resolves.toMatchObject({
      state: "cancelled",
    });

    await revokePrivateLink(db, invite.link.id);
    expect((await read()).status).toBe(404);
    expect((await write()).status).toBe(410);
    expect(
      (await (await list(new Request(endpoint))).json()).invitations.find(
        ({ id }: { id: string }) => id === invite.briefId,
      ),
    ).toMatchObject({ taskDescription: "", state: "expired" });
  });
});
