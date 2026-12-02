import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { GET } from "../../../app/api/account/sessions/route";
import { db, pool } from "@/db/client";
import {
  authUsers,
  learnerRequests,
  matches,
  mentorProfiles,
  sessions,
} from "@/db/schema";
import { ensureAccountParticipant } from "@/domain/account-participants";
import { withdrawParticipantConsent } from "@/domain/participants";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

describe.skipIf(!process.env.DATABASE_URL)("account session list", () => {
  afterAll(() => pool.end());

  it("returns exactly the confirmed meetings for the account and role, without meeting links", async () => {
    const fixtureDate = new Date();
    async function createAccount(role: "learner" | "mentor") {
      const id = randomUUID();
      await db
        .insert(authUsers)
        .values({
          id,
          name: "Synthetic account",
          email: `${id}@example.test`,
          activeRole: role,
        });
      const participant = await ensureAccountParticipant(db, {
        authUserId: id,
        role,
        consentGivenAt: fixtureDate,
      });
      return { id, activeRole: role, ...participant };
    }
    const learner = await createAccount("learner");
    const stranger = await createAccount("learner");
    const mentor = await createAccount("mentor");
    await db
      .insert(mentorProfiles)
      .values({ participantId: mentor.participantId });
    const startsAt = new Date(Date.now() + 3_600_000);
    async function fixture(
      participantId: string,
      state: "confirmed" | "cancelled" | "unconfirmed",
    ) {
      const [request] = await db
        .insert(learnerRequests)
        .values({
          participantId,
          taskCategory: "STEM",
          taskDescription: "Plot a series",
          triedAlready: "Checked the columns",
          deadlineAt: new Date(Date.now() + 172_800_000),
          preferredWindows: [],
        })
        .returning();
      const [match] = await db
        .insert(matches)
        .values({
          requestId: request.id,
          mentorParticipantId: mentor.participantId,
          humanDecision: "accepted",
          learnerAcceptedAt: state === "unconfirmed" ? undefined : fixtureDate,
          mentorAcceptedAt: fixtureDate,
          status: state === "cancelled" ? "withdrawn" : "accepted",
        })
        .returning();
      const [session] = await db
        .insert(sessions)
        .values({
          matchId: match.id,
          templateVersion: "l4-v1",
          startsAt,
          meetUrl: "https://meet.google.com/abc-defg-hij",
          completionState: state === "cancelled" ? "cancelled" : "scheduled",
        })
        .returning();
      return session.id;
    }
    const selfId = await fixture(learner.participantId, "confirmed");
    const otherId = await fixture(stranger.participantId, "cancelled");
    await fixture(learner.participantId, "unconfirmed");

    const request = () => new Request("http://localhost/api/account/sessions");
    expect((await GET(request())).status).toBe(401);

    const read = async (user: { id: string; activeRole: string }) => {
      getSession.mockResolvedValue({ user });
      return GET(request());
    };
    const own = await read(learner);
    expect(own.headers.get("cache-control")).toBe("private, no-store");
    await expect(own.json()).resolves.toEqual({
      sessions: [
        {
          id: selfId,
          task: "Plot a series",
          startsAt: startsAt.toISOString(),
          completionState: "scheduled",
        },
      ],
    });
    const shared = await (await read(mentor)).json();
    expect(shared.sessions.map(({ id }: { id: string }) => id)).toEqual(
      [selfId, otherId].sort(),
    );
    expect(JSON.stringify(shared)).not.toContain("meet.google.com");
    await expect(
      (await read({ ...learner, activeRole: "mentor" })).json(),
    ).resolves.toEqual({ sessions: [] });
    await withdrawParticipantConsent(db, learner.participantId);
    expect((await read(learner)).status).toBe(403);
  });
});
