import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../../src/db/schema";
import { setMentorStudentStatus } from "../../src/domain/mentor-student-status";
import { createParticipant } from "../../src/domain/participants";
import { setSkillVerification } from "../../src/domain/skill-verification";
import {
  toKazakhstanDateInput,
  toKazakhstanDateTimeInput,
} from "../../src/domain/time";
import { issueMentorBrief } from "../../src/services/mentor/issue-mentor-brief";
import { completeSession } from "../../src/services/sessions/complete-session";
import { publishSession } from "../../src/services/sessions/publish-session";
import { createFixturePool } from "../support/database";

const pool = createFixturePool();
const db = drizzle(pool, { schema });

test.afterAll(() => pool.end());

async function signUp(
  request: APIRequestContext,
  origin: string,
  activeRole: "mentor" | "learner",
) {
  const response = await request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      name: `Synthetic ${activeRole}`,
      email: `${randomUUID()}@example.test`,
      password: "only-for-isolated-browser-test",
      activeRole,
    },
  });
  await expect(response).toBeOK();
}

test("real accounts complete the mentor search, request, meeting and feedback journey", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  if (!baseURL) throw new Error("Missing rehearsal URL");
  const mentorContext = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  const learnerContext = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  try {
    const learner = await learnerContext.newPage();
    const mentorApi = mentorContext.request;
    const learnerApi = learnerContext.request;
    await signUp(mentorApi, baseURL, "mentor");
    await signUp(learnerApi, baseURL, "learner");
    const suffix = randomUUID().slice(0, 8);
    const displayName = `Mentor ${suffix}`;
    const skillTopic = `Charts ${suffix}`;
    const task = "Help me fix a chart that does not refresh";
    const minute = 60_000;
    const now = Date.now();
    const inMinutes = (offset: number) => new Date(now + offset * minute);
    const windows = [90, 150].map((offset) => ({
      start: toKazakhstanDateTimeInput(inMinutes(offset)),
      end: toKazakhstanDateTimeInput(inMinutes(offset + 45)),
    }));

    const onboarding = await mentorApi.post("/api/mentor/join", {
      data: {
        displayName,
        category: "STEM",
        topic: skillTopic,
        proofType: "link",
        proofReference: "https://example.test/chart",
        availability: windows,
        contactType: "telegram",
        contact: `@mentor_${suffix}`,
        consent: true,
      },
    });
    await expect(onboarding).toBeOK();
    const operator = await createParticipant(db, { role: "operator" });
    const [skill] = await db
      .select()
      .from(schema.skillEvidence)
      .where(eq(schema.skillEvidence.topic, skillTopic));
    await setMentorStudentStatus(db, {
      operatorId: operator.participantId,
      mentorId: skill.mentorParticipantId,
      state: "verified",
    });
    await setSkillVerification(db, {
      operatorParticipantId: operator.participantId,
      skillEvidenceId: skill.id,
      state: "verified",
    });
    await expect(
      await mentorApi.patch("/api/account/mentor-profile", {
        data: {
          action: "save",
          displayName,
          city: "almaty",
          experience: "I work on charts.",
        },
      }),
    ).toBeOK();
    const published = await mentorApi.patch("/api/account/mentor-profile", {
      data: { action: "publish" },
    });
    await expect(published).toBeOK();
    const { profile } = await published.json();
    const search = await learnerApi.get("/api/account/mentors", {
      params: { q: skillTopic, city: "almaty" },
    });
    await expect(search).toBeOK();
    expect(
      (await search.json()).profiles.map(
        ({ publicId }: { publicId: string }) => publicId,
      ),
    ).toEqual([profile.publicId]);
    await learner.goto(`/mentor/profile/${profile.publicId}`);
    await expect(
      learner.getByRole("heading", { name: displayName }),
    ).toBeVisible();

    const submitted = await learnerApi.post("/api/account/requests", {
      data: {
        category: "STEM",
        task,
        tried: "I checked the data source.",
        deadline: toKazakhstanDateInput(inMinutes(24 * 60)),
        windows,
        giveBack: "",
        contactType: "telegram",
        contact: `@learner_${suffix}`,
        consent: true,
        preferredMentorPublicId: profile.publicId,
      },
    });
    await expect(submitted).toBeOK();
    const { requestId } = await submitted.json();
    const brief = await issueMentorBrief(db, {
      operatorId: operator.participantId,
      requestId,
      skillId: skill.id,
      reason: "Verified chart skill",
    });
    const mentorEndpoint = `/api/account/mentor-invitations/${brief.briefId}`;
    expect((await learnerApi.get(mentorEndpoint)).status()).toBe(403);
    await expect(
      await mentorApi.post(mentorEndpoint, {
        data: { action: "propose", windowIndex: "0" },
      }),
    ).toBeOK();
    const learnerEndpoint = `/api/account/requests/${requestId}`;
    expect((await mentorApi.get(learnerEndpoint)).status()).toBe(403);
    const proposal = (await (await learnerApi.get(learnerEndpoint)).json()).page
      .proposal;
    expect(proposal).toBeTruthy();
    await expect(
      await learnerApi.post(learnerEndpoint, {
        data: { action: "confirm", proposal },
      }),
    ).toBeOK();
    const { sessions } = await (
      await learnerApi.get("/api/account/sessions")
    ).json();
    expect(sessions).toMatchObject([{ task, completionState: "scheduled" }]);
    expect(
      (await (await mentorApi.get("/api/account/sessions")).json()).sessions[0]
        .id,
    ).toBe(sessions[0].id);
    const sessionId = sessions[0].id;
    const personalLinks = await publishSession(db, {
      operatorId: operator.participantId,
      sessionId,
      meetUrl: "https://meet.google.com/example-session",
    });
    expect(personalLinks.learner.token).not.toBe(personalLinks.mentor.token);
    const completed = await completeSession(db, {
      operatorId: operator.participantId,
      sessionId,
      actualStart: inMinutes(-42),
      actualEnd: inMinutes(-2),
    });
    if (!completed.ratingLink) throw new Error("Missing rating link");
    await learner.goto(`/rate/${completed.ratingLink.token}`);
    await learner
      .getByRole("group", { name: "Did this unblock you?" })
      .getByRole("radio", { name: "5", exact: true })
      .check();
    await learner.getByRole("button", { name: "Send feedback" }).press("Enter");
    await expect(
      learner.getByText("Your saved answers are shown below.", {
        exact: false,
      }),
    ).toBeVisible();
  } finally {
    await Promise.all([learnerContext.close(), mentorContext.close()]);
  }
});
