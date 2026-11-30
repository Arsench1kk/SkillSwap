import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { GET, PATCH } from "../../../app/api/account/mentor-profile/route";
import { POST as join } from "../../../app/api/mentor/join/route";
import { GET as publicProfile } from "../../../app/api/mentor/profiles/[publicId]/route";
import { db, pool } from "@/db/client";
import { authUsers, events, mentorProfiles, skillEvidence } from "@/db/schema";
import { findAccountParticipant } from "@/domain/account-participants";
import { setMentorStudentStatus } from "@/domain/mentor-student-status";
import {
  createParticipant,
  withdrawParticipantConsent,
} from "@/domain/participants";
import { setSkillVerification } from "@/domain/skill-verification";
import { toKazakhstanDateTimeInput } from "@/domain/time";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

const endpoint = "http://localhost/api/account/mentor-profile";

function update(input: object) {
  return PATCH(
    new Request(endpoint, { method: "PATCH", body: JSON.stringify(input) }),
  );
}

function guest(publicId: string) {
  return publicProfile(
    new Request(`http://localhost/api/mentor/profiles/${publicId}`),
    {
      params: Promise.resolve({ publicId }),
    },
  );
}

describe.skipIf(!process.env.DATABASE_URL)("account mentor profile", () => {
  afterAll(() => pool.end());

  it("creates a hidden profile through M1, authorizes editing, and publishes only after verification", async () => {
    expect((await GET(new Request(endpoint))).status).toBe(401);
    const authUserId = randomUUID();
    await db.insert(authUsers).values({
      id: authUserId,
      name: "Test account",
      email: `${authUserId}@example.test`,
      activeRole: "mentor",
    });
    const signIn = (activeRole: "mentor" | "learner", id = authUserId) =>
      getSession.mockResolvedValue({ user: { id, activeRole } });

    signIn("learner");
    expect((await update({ action: "publish" })).status).toBe(403);
    signIn("mentor");
    await expect((await GET(new Request(endpoint))).json()).resolves.toEqual({
      profile: null,
    });

    const hour = 3_600_000;
    const now = Date.now();
    const submit = () =>
      join(
        new Request("http://localhost/api/mentor/join", {
          method: "POST",
          headers: { "x-forwarded-for": "198.51.100.37" },
          body: JSON.stringify({
            displayName: "Example Mentor",
            category: "STEM",
            topic: "Spreadsheet formulas",
            proofType: "link",
            proofReference: "https://example.test/private-evidence",
            availability: [2, 4].map((offset) => ({
              start: toKazakhstanDateTimeInput(new Date(now + offset * hour)),
              end: toKazakhstanDateTimeInput(
                new Date(now + (offset + 1) * hour),
              ),
            })),
            contactType: "telegram",
            contact: "@synthetic_mentor",
            consent: true,
          }),
        }),
      );
    const joined = await submit();
    expect(joined.status).toBe(201);
    await expect(joined.json()).resolves.toEqual({
      ok: true,
      accountLinked: true,
    });
    expect((await submit()).status).toBe(200);

    const { profile } = await (await GET(new Request(endpoint))).json();
    expect(profile).toMatchObject({
      publication: "hidden",
      canPublish: false,
      skills: [],
    });
    expect((await guest(profile.publicId)).status).toBe(404);
    expect((await update({ action: "publish" })).status).toBe(409);
    expect(
      (await update({ action: "hide", participantId: randomUUID() })).status,
    ).toBe(400);

    const save = {
      action: "save",
      displayName: "Aida Example",
      city: "astana",
      experience: "I work with formulas.",
    };
    for (const experience of ["+7 701 123 45 67", "example.test/portfolio"]) {
      expect((await update({ ...save, experience })).status).toBe(400);
    }
    signIn("mentor", randomUUID());
    expect((await update(save)).status).toBe(409);
    signIn("mentor");
    expect((await update(save)).status).toBe(200);
    expect((await update(save)).status).toBe(200);

    const mentor = await findAccountParticipant(db, {
      authUserId,
      role: "mentor",
    });
    const mentorId = mentor!.participantId;
    const evidence = await db
      .select()
      .from(skillEvidence)
      .where(eq(skillEvidence.mentorParticipantId, mentorId));
    expect(evidence).toHaveLength(1);
    const operator = await createParticipant(db, { role: "operator" });
    await setMentorStudentStatus(db, {
      operatorId: operator.participantId,
      mentorId,
      state: "verified",
    });
    expect((await update({ action: "publish" })).status).toBe(409);
    await setSkillVerification(db, {
      operatorParticipantId: operator.participantId,
      skillEvidenceId: evidence[0].id,
      state: "verified",
    });
    const publication = await Promise.all([
      update({ action: "publish" }),
      update({ action: "publish" }),
    ]);
    expect(publication.map((response) => response.status)).toEqual([200, 200]);
    await expect((await guest(profile.publicId)).json()).resolves.toEqual({
      profile: {
        publicId: profile.publicId,
        displayName: save.displayName,
        city: save.city,
        experience: save.experience,
        skills: ["Spreadsheet formulas"],
      },
    });
    expect((await update({ action: "hide" })).status).toBe(200);
    expect((await guest(profile.publicId)).status).toBe(404);

    await db
      .update(mentorProfiles)
      .set({ publication: "restricted" })
      .where(eq(mentorProfiles.participantId, mentorId));
    expect((await update({ action: "hide" })).status).toBe(409);
    expect((await update({ action: "publish" })).status).toBe(409);
    expect((await guest(profile.publicId)).status).toBe(404);

    await withdrawParticipantConsent(db, mentorId);
    expect((await GET(new Request(endpoint))).status).toBe(403);
    expect((await update(save)).status).toBe(403);

    const audit = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.participantId, mentorId),
          inArray(events.eventName, [
            "mentor_profile_updated",
            "mentor_profile_visibility_changed",
          ]),
        ),
      );
    expect(audit).toHaveLength(3);
    expect(
      audit.map(({ eventName, reasonCode }) => [eventName, reasonCode]),
    ).toEqual(
      expect.arrayContaining([
        ["mentor_profile_updated", null],
        ["mentor_profile_visibility_changed", "published"],
        ["mentor_profile_visibility_changed", "hidden"],
      ]),
    );
    expect(
      audit.every(
        ({ note, role, timestampUtc }) =>
          note === null && role === "mentor" && timestampUtc instanceof Date,
      ),
    ).toBe(true);
  });
});
