import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../../src/db/schema";
import { createParticipant } from "../../src/domain/participants";
import { createPrivateLink } from "../../src/domain/private-links";
import { toKazakhstanDateInput } from "../../src/domain/time";
import { localeCookieName } from "../../src/i18n/config";
import { createFixturePool } from "../support/database";

const {
  learnerRequests,
  matches,
  mentorBriefs,
  mentorProfiles,
  participantContacts,
  sessions,
} = schema;
const pool = createFixturePool();
const db = drizzle(pool, { schema });

test.afterAll(() => pool.end());

test("L3 shows the saved meeting and role-specific contacts after reload", async ({
  page,
  context,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing test server URL");
  await page.setViewportSize({ width: 360, height: 850 });
  const signup = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      activeRole: "learner",
      name: "Synthetic learner",
      email: `${randomUUID()}@example.test`,
      password: "only-for-isolated-browser-test",
    },
  });
  await expect(signup).toBeOK();
  const day = 86_400_000;
  const date = (offset: number) =>
    toKazakhstanDateInput(new Date(Date.now() + offset * day));
  const learnerContact = "+77000000000";
  const mentorContact = "demo_mentor";
  const task = "My pivot table misses rows from a new data source";
  const submitted = await page.request.post("/api/account/requests", {
    data: {
      category: "STEM",
      task,
      tried: "I refreshed the table and checked the source sheet.",
      deadline: date(7),
      windows: [2, 3].map((offset) => ({
        start: `${date(offset)}T10:00`,
        end: `${date(offset)}T11:00`,
      })),
      giveBack: "",
      contactType: "phone",
      contact: learnerContact,
      consent: true,
    },
  });
  await expect(submitted).toBeOK();
  const { requestId } = await submitted.json();
  const { token } = await createPrivateLink(db, {
    purpose: "learner_status",
    subjectType: "learner_request",
    subjectId: requestId,
    expiresAt: new Date(Date.now() + day),
  });
  const mentor = await createParticipant(db, {
    role: "mentor",
    consentGivenAt: new Date(),
  });
  await db
    .insert(mentorProfiles)
    .values({ participantId: mentor.participantId, displayName: "Aida S." });
  await db.insert(participantContacts).values({
    participantId: mentor.participantId,
    contactType: "telegram",
    value: mentorContact,
  });
  const [request] = await db
    .update(learnerRequests)
    .set({ status: "matched" })
    .where(eq(learnerRequests.id, requestId))
    .returning();
  const startsAt = new Date(request.preferredWindows[0].startUtc);
  await db.insert(mentorBriefs).values({
    requestId,
    mentorParticipantId: mentor.participantId,
    templateVersion: "d2-test-v1",
    sentAt: new Date(),
    answerBy: new Date(Date.now() + day),
    status: "slot_proposed",
  });
  const [match] = await db
    .insert(matches)
    .values({
      requestId,
      mentorParticipantId: mentor.participantId,
      humanDecision: "accepted",
      mentorAcceptedAt: new Date(),
      proposedSlotAt: startsAt,
      status: "proposed",
    })
    .returning({ id: matches.id });

  const endpoint = `/api/account/requests/${requestId}`;
  const statusPath = `/request/${token}`;
  const before = await page.request.get(endpoint);
  await expect(before).toBeOK();
  const { page: matched } = await before.json();
  expect(matched.state).toBe("matched");
  expect(matched).not.toHaveProperty("contacts");
  expect(matched).not.toHaveProperty("confirmedStartsAt");

  await page.goto(statusPath);
  await expect(page.getByText("Times you gave")).toBeVisible();
  await expect(page.getByText(learnerContact)).toHaveCount(0);
  await expect(page.getByText(mentorContact)).toHaveCount(0);
  await page.getByRole("link", { name: "SkillSwap", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Confirm this time" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Time confirmed" }),
  ).toBeVisible();

  const [meeting] = await db
    .select({ startsAt: sessions.startsAt })
    .from(sessions)
    .where(eq(sessions.matchId, match.id));
  expect(meeting.startsAt).toEqual(startsAt);
  const time = page.locator("time");
  const labels = {
    en: {
      title: "Time confirmed",
      duration: "Your 45-minute session",
      zone: "Almaty time",
      mentor: "Mentor contact",
      learner: "Your contact",
      telegram: "Telegram username",
      phone: "Phone number",
      nextStep:
        "The operator adds Google Meet and manually sends each of you a personal link to the session.",
      unavailable: "Session time unavailable.",
      availability: "Times you gave",
    },
    ru: {
      title: "Время подтверждено",
      duration: "Ваша 45-минутная встреча",
      zone: "время Алматы",
      mentor: "Контакт наставника",
      learner: "Ваш контакт",
      telegram: "Имя пользователя в Telegram",
      phone: "Номер телефона",
      nextStep:
        "Оператор добавляет Google Meet и вручную отправляет каждому из вас персональную ссылку на встречу.",
      unavailable: "Время встречи недоступно.",
      availability: "Указанное вами время",
    },
    kk: {
      title: "Уақыт расталды",
      duration: "45 минуттық кездесуіңіз",
      zone: "Алматы уақыты",
      mentor: "Тәлімгердің байланысы",
      learner: "Сіздің байланысыңыз",
      telegram: "Telegram пайдаланушы аты",
      phone: "Телефон нөмірі",
      nextStep:
        "Оператор Google Meet қосады және әрқайсыңызға кездесудің жеке сілтемесін қолмен жібереді.",
      unavailable: "Кездесу уақыты қолжетімсіз.",
      availability: "Сіз көрсеткен уақыт",
    },
  };
  for (const [locale, copy] of Object.entries(labels)) {
    await context.addCookies([
      { name: localeCookieName, value: locale, url: baseURL },
    ]);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { name: copy.title })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: copy.duration }),
    ).toBeVisible();
    await expect(page.getByText(copy.nextStep, { exact: true })).toBeVisible();
    await expect(time).toHaveCount(1);
    await expect(time).toHaveAttribute("datetime", startsAt.toISOString());
    await expect(time).toContainText(`10:00 (${copy.zone})`);
    await expect(
      page.getByText(copy.mentor, { exact: true }).locator("..").locator("dd"),
    ).toHaveText(`${copy.telegram} · ${mentorContact}`);
    await expect(
      page.getByText(copy.learner, { exact: true }).locator("..").locator("dd"),
    ).toHaveText(`${copy.phone} · ${learnerContact}`);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  }

  await context.addCookies([
    { name: localeCookieName, value: "en", url: baseURL },
  ]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/prototype");
  await page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name: "My requests", exact: true })
    .press("Enter");
  await page.getByRole("button", { name: "Open request" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Time confirmed" }),
  ).toBeVisible();
  await expect(
    page.getByText(labels.en.nextStep, { exact: true }),
  ).toBeVisible();
  await expect(time).toHaveAttribute("datetime", startsAt.toISOString());
  await expect(page.getByText("Times you gave")).toHaveCount(0);
  await expect(
    page
      .getByText(labels.en.mentor, { exact: true })
      .locator("..")
      .locator("dd"),
  ).toHaveText(`${labels.en.telegram} · ${mentorContact}`);
  await expect(
    page
      .getByText(labels.en.learner, { exact: true })
      .locator("..")
      .locator("dd"),
  ).toHaveText(`${labels.en.phone} · ${learnerContact}`);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(1440);

  // Recreate a historical confirmation without a saved start. The proposal
  // and the original availability are still present on the request and match.
  await db
    .update(sessions)
    .set({ startsAt: null })
    .where(eq(sessions.matchId, match.id));
  await page.setViewportSize({ width: 360, height: 850 });
  for (const [locale, copy] of Object.entries(labels)) {
    await context.addCookies([
      { name: localeCookieName, value: locale, url: baseURL },
    ]);
    await page.goto(statusPath);
    await expect(page.getByRole("heading", { name: copy.title })).toBeVisible();
    const session = page.getByRole("region", { name: copy.duration });
    await expect(session.locator("p")).toHaveText([copy.unavailable]);
    await expect(page.getByText(copy.nextStep, { exact: true })).toHaveCount(0);
    await expect(
      page.getByText(copy.availability, { exact: true }),
    ).toHaveCount(0);
    await expect(time).toHaveCount(0);
    await expect(page.getByText(mentorContact, { exact: true })).toBeVisible();
    await expect(page.getByText(learnerContact, { exact: true })).toBeVisible();
  }
});
