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
  mentorProfiles,
  skillEvidence,
} from "@/db/schema";
import { ensureAccountParticipant } from "@/domain/account-participants";
import { createParticipant } from "@/domain/participants";
import { revokePrivateLink } from "@/domain/private-links";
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
    await db
      .insert(authUsers)
      .values({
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

    await revokePrivateLink(db, invite.link.id);
    expect((await read()).status).toBe(404);
    expect((await write()).status).toBe(410);
    expect(
      (await (await list(new Request(endpoint))).json()).invitations[0],
    ).toMatchObject({ taskDescription: "", state: "expired" });
  });
});
