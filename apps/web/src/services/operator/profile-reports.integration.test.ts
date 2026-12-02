import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { POST } from "../../../app/api/account/mentor-profile-reports/route";
import { db, pool } from "@/db/client";
import {
  authUsers,
  events,
  mentorProfileReports,
  mentorProfiles,
  skillEvidence,
} from "@/db/schema";
import {
  createParticipant,
  withdrawParticipantConsent,
} from "@/domain/participants";
import { getPublishedMentorProfile } from "../profile/published-mentor-profiles";
import { moderateMentorProfile } from "../profile/moderate-mentor-profile";
import {
  listOpenProfileReports,
  purgeExpiredProfileReportText,
  readProfileReport,
  recordProfileReportReply,
} from "./profile-reports";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

describe.skipIf(!process.env.DATABASE_URL)("mentor profile reports", () => {
  afterAll(() => pool.end());

  it("keeps the report private, lets only an active operator act, and clears expired text", async () => {
    const operator = await createParticipant(db, { role: "operator" });
    const mentor = await createParticipant(db, {
      role: "mentor",
      consentGivenAt: new Date(),
    });
    const [{ publicId }] = await db
      .insert(mentorProfiles)
      .values({
        participantId: mentor.participantId,
        displayName: "Synthetic Mentor",
        city: "astana",
        publication: "published",
        studentStatusVerified: true,
        studentStatusCheckedAt: new Date(),
        studentStatusCheckedBy: operator.participantId,
      })
      .returning({ publicId: mentorProfiles.publicId });
    await db.insert(skillEvidence).values({
      mentorParticipantId: mentor.participantId,
      category: "STEM",
      topic: "Spreadsheet formulas",
      proofType: "project",
      verificationState: "verified",
      verifiedAt: new Date(),
      verifiedBy: operator.participantId,
    });
    const reporterId = randomUUID();
    const accountEmail = `${reporterId}@example.test`;
    await db
      .insert(authUsers)
      .values({
        id: reporterId,
        name: "Synthetic Learner",
        email: accountEmail,
      });

    const submit = (details: string) =>
      POST(
        new Request("http://localhost/api/account/mentor-profile-reports", {
          method: "POST",
          body: JSON.stringify({
            publicId,
            category: "mentor_conduct",
            details,
          }),
        }),
      );
    const privateText = "Private report details.";
    expect((await submit(privateText)).status).toBe(401);
    getSession.mockResolvedValue({
      user: { id: reporterId, activeRole: "learner" },
    });
    expect((await submit("Contact me at someone@example.test.")).status).toBe(
      400,
    );
    expect((await submit(privateText)).status).toBe(201);

    const operatorId = operator.participantId;
    const [report] = (await listOpenProfileReports(db, operatorId)).filter(
      (row) => row.publicId === publicId,
    );
    expect(report).toEqual({
      id: expect.any(String),
      publicId,
      category: "mentor_conduct",
      createdAt: expect.any(Date),
    });
    await expect(
      readProfileReport(db, "O-0000000000", report.id),
    ).rejects.toThrow("Active operator required");
    expect(await readProfileReport(db, operatorId, report.id)).toMatchObject({
      details: privateText,
      replyEmail: accountEmail,
    });
    expect(await recordProfileReportReply(db, operatorId, report.id)).toEqual({
      id: report.id,
    });
    expect(
      await recordProfileReportReply(db, operatorId, report.id),
    ).toBeNull();
    expect(
      (await listOpenProfileReports(db, operatorId)).some(
        (row) => row.id === report.id,
      ),
    ).toBe(false);

    await db
      .update(mentorProfileReports)
      .set({ createdAt: new Date(Date.now() - 31 * 86_400_000) })
      .where(eq(mentorProfileReports.id, report.id));
    expect(
      (await readProfileReport(db, operatorId, report.id))?.details,
    ).toBeNull();
    await purgeExpiredProfileReportText(db);
    const [stored] = await db
      .select()
      .from(mentorProfileReports)
      .where(eq(mentorProfileReports.id, report.id));
    expect(stored).toMatchObject({ category: "mentor_conduct", details: null });

    await expect(
      moderateMentorProfile(db, {
        operatorId: "O-0000000000",
        publicId,
        action: "restrict",
      }),
    ).rejects.toThrow("Active operator required");
    const restrictions = await Promise.all([
      moderateMentorProfile(db, { operatorId, publicId, action: "restrict" }),
      moderateMentorProfile(db, { operatorId, publicId, action: "restrict" }),
    ]);
    expect(restrictions.filter(Boolean)).toEqual([
      { publicId, publication: "restricted" },
    ]);
    expect(await getPublishedMentorProfile(db, publicId)).toBeNull();
    expect((await submit(privateText)).status).toBe(404);
    expect(
      await moderateMentorProfile(db, { operatorId, publicId, action: "lift" }),
    ).toEqual({ publicId, publication: "hidden" });
    expect(await getPublishedMentorProfile(db, publicId)).toBeNull();

    const audit = await db
      .select({
        name: events.eventName,
        actor: events.actor,
        reason: events.reasonCode,
        note: events.note,
      })
      .from(events)
      .where(eq(events.participantId, mentor.participantId));
    expect(audit).toHaveLength(3);
    expect(audit).toEqual(
      expect.arrayContaining([
        {
          name: "mentor_profile_reported",
          actor: null,
          reason: "mentor_conduct",
          note: null,
        },
        {
          name: "mentor_profile_restricted",
          actor: operatorId,
          reason: null,
          note: null,
        },
        {
          name: "mentor_profile_restriction_lifted",
          actor: operatorId,
          reason: null,
          note: null,
        },
      ]),
    );
    await withdrawParticipantConsent(db, operatorId);
    await expect(readProfileReport(db, operatorId, report.id)).rejects.toThrow(
      "Active operator required",
    );
  });
});
