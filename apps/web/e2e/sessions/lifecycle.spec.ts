import { expect, test } from "@playwright/test";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { messages } from "../../messages/en";
import * as schema from "../../src/db/schema";
import { createParticipant } from "../../src/domain/participants";
import { createPrivateLink } from "../../src/domain/private-links";
import { issueMentorBrief } from "../../src/services/mentor/issue-mentor-brief";
import { completeSession } from "../../src/services/sessions/complete-session";
import { publishSession } from "../../src/services/sessions/publish-session";
import { createFixturePool } from "../support/database";

const pool = createFixturePool();
const db = drizzle(pool, { schema });
const {
  events,
  feedback,
  learnerRequests,
  matches,
  mentorProfiles,
  sessions,
  skillEvidence,
} = schema;
const minute = 60_000;
const task = "Fix a chart that does not update.";
const meetUrl = "https://meet.google.com/test-lifecycle";

test.use({ viewport: { width: 360, height: 780 } });
test.afterAll(() => pool.end());

test("L3 confirmation leads to both L4 links and learner feedback on L5", async ({
  page,
}) => {
  const now = new Date();
  const slot = new Date(now.getTime() + 60 * minute);
  const deadline = new Date(now.getTime() + 24 * 60 * minute);
  const { participantId: learnerId } = await createParticipant(db, {
    role: "learner",
    consentGivenAt: now,
  });
  const { participantId: mentorId } = await createParticipant(db, {
    role: "mentor",
    consentGivenAt: now,
  });
  const { participantId: operatorId } = await createParticipant(db, {
    role: "operator",
  });
  await db.insert(mentorProfiles).values({
    participantId: mentorId,
    displayName: "Mentor Test",
  });
  const [skill] = await db
    .insert(skillEvidence)
    .values({
      mentorParticipantId: mentorId,
      category: "STEM",
      topic: "Spreadsheets",
      proofType: "fixture",
      verificationState: "verified",
      verifiedBy: operatorId,
      verifiedAt: now,
    })
    .returning({ id: skillEvidence.id });
  const [request] = await db
    .insert(learnerRequests)
    .values({
      participantId: learnerId,
      taskCategory: "STEM",
      taskDescription: task,
      triedAlready: "Refreshed the data.",
      deadlineAt: deadline,
      preferredWindows: [
        {
          startUtc: slot.toISOString(),
          endUtc: new Date(slot.getTime() + 60 * minute).toISOString(),
        },
      ],
      status: "eligible",
    })
    .returning({ id: learnerRequests.id });
  const status = await createPrivateLink(db, {
    purpose: "learner_status",
    subjectType: "learner_request",
    subjectId: request.id,
    expiresAt: deadline,
  });

  const invitation = await issueMentorBrief(db, {
    operatorId,
    requestId: request.id,
    skillId: skill.id,
    reason: "Verified spreadsheet skill fits the task.",
  });
  const proposal = await page.request.post("/api/brief/action", {
    data: { token: invitation.link.token, action: "propose", windowIndex: "0" },
  });
  await expect(proposal).toBeOK();

  await page.goto(`/request/${status.token}`);
  await page
    .getByRole("button", { name: messages.requestConfirmSlot })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: messages.requestMatchAcceptedTitle }),
  ).toBeVisible();
  const scheduled = await db
    .select({
      id: sessions.id,
      version: sessions.templateVersion,
      startsAt: sessions.startsAt,
    })
    .from(sessions)
    .innerJoin(matches, eq(matches.id, sessions.matchId))
    .where(eq(matches.requestId, request.id));
  expect(scheduled).toHaveLength(1);
  const [session] = scheduled;
  expect(session.startsAt).toEqual(slot);
  const readFeedback = () =>
    db.select().from(feedback).where(eq(feedback.sessionId, session.id));
  expect(await readFeedback()).toEqual([]);

  const links = await publishSession(db, {
    operatorId,
    sessionId: session.id,
    meetUrl,
  });
  expect(links.learner.token).not.toBe(links.mentor.token);
  for (const { token } of [links.learner, links.mentor]) {
    await page.goto(`/session/${token}`);
    await expect(
      page.getByRole("heading", { name: messages.sessionPlanTitle }),
    ).toBeVisible();
    await expect(page.getByText(task)).toBeVisible();
    await expect(
      page.getByRole("link", { name: messages.sessionOpenMeet }),
    ).toHaveAttribute("href", meetUrl);
  }

  // The operator's evidence supplies actual times independently of the plan.
  const actualEnd = new Date(now.getTime() - 5 * minute);
  const result = await completeSession(db, {
    operatorId,
    sessionId: session.id,
    actualStart: new Date(actualEnd.getTime() - 35 * minute),
    actualEnd,
  });
  if (!result.ratingLink)
    throw new Error("Expected a rating link after completion");
  expect(result.closesAt).toEqual(new Date(actualEnd.getTime() + 120 * minute));

  await page.goto(`/rate/${result.ratingLink.token}`);
  await page
    .getByRole("group", { name: messages.ratingUnblocked })
    .getByRole("radio", { name: "5", exact: true })
    .check();
  const outcome = "I can update the chart when the data changes.";
  await page.getByLabel(messages.ratingOutcome).fill(outcome);
  await page
    .getByRole("group", { name: messages.ratingTrust })
    .getByRole("radio", { name: "4", exact: true })
    .check();
  await page
    .getByRole("button", { name: messages.ratingSubmit })
    .press("Enter");
  await expect(page.getByText(messages.ratingThanks)).toBeVisible();
  await page.reload();
  await expect(page.getByText(messages.ratingThanks)).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  expect(await readFeedback()).toMatchObject([
    {
      participantId: learnerId,
      unblocked: 5,
      oneLineOutcome: outcome,
      trust: 4,
    },
  ]);
  const logged = await db
    .select({
      event: events.eventName,
      version: events.templateVersion,
      origin: events.dataOrigin,
      value: events.value,
    })
    .from(events)
    .where(
      and(
        eq(events.participantId, learnerId),
        inArray(events.eventName, [
          "session_completed",
          "usefulness_submitted",
          "trust_submitted",
        ]),
      ),
    )
    .orderBy(events.eventName);
  expect(logged).toEqual([
    {
      event: "session_completed",
      version: session.version,
      origin: "rehearsal",
      value: 35,
    },
    {
      event: "usefulness_submitted",
      version: session.version,
      origin: "rehearsal",
      value: 5,
    },
    {
      event: "trust_submitted",
      version: session.version,
      origin: "rehearsal",
      value: 4,
    },
  ]);
});
