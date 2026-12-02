import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { GET as search } from "../../../app/api/account/mentors/route";
import { GET as detail } from "../../../app/api/mentor/profiles/[publicId]/route";
import { db, pool } from "@/db/client";
import {
  mentorProfiles,
  participantContacts,
  skillEvidence,
} from "@/db/schema";
import {
  createParticipant,
  withdrawParticipantConsent,
} from "@/domain/participants";
import { setMentorStudentStatus } from "@/domain/mentor-student-status";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

function guestRequest(publicId: string) {
  return detail(
    new Request(`http://localhost/api/mentor/profiles/${publicId}`),
    { params: Promise.resolve({ publicId }) },
  );
}

function searchRequest(params: Record<string, string>) {
  return search(
    new Request(
      `http://localhost/api/account/mentors?${new URLSearchParams(params)}`,
    ),
  );
}

function signIn() {
  getSession.mockResolvedValue({
    user: { id: "synthetic-profile-search-account", activeRole: "learner" },
  });
}

async function profile(options: {
  name: string;
  city?: "almaty" | "astana";
  publication?: "hidden" | "published" | "restricted";
  topic?: string;
  experience?: string;
}) {
  const consentGivenAt = new Date();
  const operator = await createParticipant(db, { role: "operator" });
  const mentor = await createParticipant(db, {
    role: "mentor",
    consentGivenAt,
  });
  const [row] = await db
    .insert(mentorProfiles)
    .values({
      participantId: mentor.participantId,
      displayName: options.name,
      city: options.city ?? "almaty",
      publication: options.publication ?? "published",
      experienceStatement: options.experience,
      studentStatusVerified: true,
      studentStatusCheckedAt: consentGivenAt,
      studentStatusCheckedBy: operator.participantId,
    })
    .returning({ publicId: mentorProfiles.publicId });
  if (options.topic) {
    await db.insert(skillEvidence).values({
      mentorParticipantId: mentor.participantId,
      category: "STEM",
      topic: options.topic,
      proofType: "project",
      proofReference: "https://example.test/private-work",
      verificationState: "verified",
      verifiedAt: consentGivenAt,
      verifiedBy: operator.participantId,
    });
  }
  return {
    publicId: row.publicId,
    mentorId: mentor.participantId,
    operatorId: operator.participantId,
  };
}

describe.skipIf(!process.env.DATABASE_URL)(
  "published mentor profile endpoints",
  () => {
    afterEach(() => getSession.mockReset());
    afterAll(() => pool.end());

    it("shows a published profile to a guest with only approved fields and verified topics", async () => {
      const row = await profile({
        name: "Aida Profile Test",
        topic: "Spreadsheet formulas",
        experience: "Email me privately at team@example.test",
      });
      await db.insert(participantContacts).values({
        participantId: row.mentorId,
        contactType: "telegram",
        value: "@private_mentor_handle",
      });
      await db.insert(skillEvidence).values([
        {
          mentorParticipantId: row.mentorId,
          category: "STEM",
          topic: "Unverified Graphs",
          proofType: "project",
        },
        {
          mentorParticipantId: row.mentorId,
          category: "STEM",
          topic: "Private Topic @private_mentor_handle",
          proofType: "project",
          verificationState: "verified",
          verifiedAt: new Date(),
          verifiedBy: row.operatorId,
        },
      ]);

      const response = await guestRequest(row.publicId);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("x-robots-tag")).toBe("noindex");
      await expect(response.json()).resolves.toEqual({
        profile: {
          publicId: row.publicId,
          displayName: "Aida Profile Test",
          city: "almaty",
          experience: null,
          skills: ["Spreadsheet formulas"],
        },
      });
      signIn();
      for (const q of ["Private Topic", "Unverified Graphs"]) {
        await expect((await searchRequest({ q })).json()).resolves.toEqual({
          profiles: [],
          hasMore: false,
        });
      }
    });

    it("requires sign-in and searches name or skill in alphabetical order with a city filter", async () => {
      const suffix = randomUUID().slice(0, 8);
      const params = { q: `  skIlL-fiNdEr-${suffix}  ` };
      const zara = await profile({
        name: "Zara Search Test",
        topic: `Skill-Finder-${suffix} exercise`,
      });
      const alia = await profile({
        name: `Alia Skill-Finder-${suffix}`,
        city: "astana",
        topic: "Data modelling",
      });
      expect((await searchRequest(params)).status).toBe(401);

      signIn();
      const response = await searchRequest(params);
      expect(response.status).toBe(200);
      const all = await response.json();
      expect(
        all.profiles.map((item: { publicId: string }) => item.publicId),
      ).toEqual([alia.publicId, zara.publicId]);
      expect(all.hasMore).toBe(false);
      const almaty = await (
        await searchRequest({ ...params, city: "almaty" })
      ).json();
      expect(
        almaty.profiles.map((item: { publicId: string }) => item.publicId),
      ).toEqual([zara.publicId]);
      expect((await searchRequest({ page: "0" })).status).toBe(400);
    });

    it("answers 404 for hidden, restricted, withdrawn or unqualified profiles and excludes them from search", async () => {
      const hidden = await profile({
        name: "Blocked Test Hidden",
        publication: "hidden",
        topic: "Drafting",
      });
      const restricted = await profile({
        name: "Blocked Test Restricted",
        publication: "restricted",
        topic: "Drafting",
      });
      const incomplete = await profile({ name: "Blocked Test No Skill" });
      const withdrawn = await profile({
        name: "Blocked Test Withdrawn",
        topic: "Drafting",
      });
      await withdrawParticipantConsent(db, withdrawn.mentorId);

      for (const id of [
        hidden.publicId,
        restricted.publicId,
        incomplete.publicId,
        withdrawn.publicId,
        "invalid",
      ]) {
        const response = await guestRequest(id);
        expect(response.status).toBe(404);
        await expect(response.json()).resolves.toEqual({
          error: "profile_unavailable",
        });
      }
      signIn();
      await expect(
        (await searchRequest({ q: "Blocked Test" })).json(),
      ).resolves.toEqual({
        profiles: [],
        hasMore: false,
      });
    });

    it("keeps a profile hidden after its student status is verified again", async () => {
      const row = await profile({
        name: "Student Status Read Test",
        topic: "Drafting",
      });
      expect((await guestRequest(row.publicId)).status).toBe(200);
      const input = { operatorId: row.operatorId, mentorId: row.mentorId };
      await setMentorStudentStatus(db, { ...input, state: "rejected" });
      expect((await guestRequest(row.publicId)).status).toBe(404);
      await setMentorStudentStatus(db, { ...input, state: "verified" });
      expect((await guestRequest(row.publicId)).status).toBe(404);
      const [stored] = await db
        .select({ publication: mentorProfiles.publication })
        .from(mentorProfiles)
        .where(eq(mentorProfiles.participantId, row.mentorId));
      expect(stored.publication).toBe("hidden");
    });
  },
);
