import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";
import type {
  DemoExchange,
  DemoExchangeAction,
} from "../../src/contracts/demo-exchanges";
import { createFixturePool } from "../support/database";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Isolated demo database required.",
);

async function createActor(browser: Browser, baseURL: string, role: string) {
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  if (process.env.SKILLSWAP_DEMO_OFFLINE === "1") {
    const local = new URL(baseURL).origin;
    await ctx.route("**/*", (route) =>
      new URL(route.request().url()).origin === local
        ? route.continue()
        : route.abort(),
    );
  }
  const email = `exchange-${randomUUID()}@example.test`;
  const signed = await ctx.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      name: role,
      email,
      password: "isolated-exchange-test-only",
      activeRole: "learner",
    },
  });
  await expect(signed).toBeOK();
  return { ctx, api: ctx.request, email };
}

async function pair(browser: Browser, baseURL: string) {
  const a = await createActor(browser, baseURL, "Student A Exchange");
  const b = await createActor(browser, baseURL, "Student B Exchange");
  const suffix = randomUUID().slice(0, 8);
  const teach = `Python ${suffix}`;
  const learn = `Figma ${suffix}`;
  const setup = (
    api: APIRequestContext,
    displayName: string,
    teaching: string,
    learning: string,
  ) =>
    api.put("/api/demo/profile", {
      data: {
        displayName,
        city: "almaty",
        languages: ["en"],
        university: "",
        bio: "",
        teachSkills: [{ name: teaching, level: "intermediate" }],
        learnSkills: [{ name: learning, level: "beginner" }],
        availability: [{ day: "mon", start: "17:00", end: "19:00" }],
        visible: true,
      },
    });
  await expect(await setup(a.api, "Student A Exchange", teach, learn)).toBeOK();
  await expect(await setup(b.api, "Student B Exchange", learn, teach)).toBeOK();
  return { a, b, learn, teach };
}

async function propose(
  api: APIRequestContext,
  learn: string,
  kind: "SWAP" | "LESSON",
  offsetHours = 24,
) {
  const response = await api.post("/api/demo/match", {
    data: { goal: `Learn ${learn}`, skill: learn },
  });
  await expect(response).toBeOK();
  const result = await response.json();
  expect(result.candidates).toHaveLength(1);
  const start = Date.now() + offsetHours * 3_600_000;
  const offer = await api.post("/api/demo/exchanges", {
    data: {
      id: randomUUID(),
      partner: result.candidates[0].id,
      match: result.id,
      skill: learn,
      kind,
      goal: "Complete a practical exercise.",
      allowOutsideAvailability: true,
      slots: [
        new Date(start).toISOString(),
        ...(kind === "SWAP" ? [new Date(start + 3_600_000).toISOString()] : []),
      ],
    },
  });
  await expect(offer).toBeOK();
  return (await offer.json()).exchange as DemoExchange;
}

async function action(
  api: APIRequestContext,
  id: string,
  data: DemoExchangeAction,
) {
  const body =
    data.action === "accept"
      ? { ...data, acknowledgeOutsideAvailability: true }
      : data.action === "counter" || data.action === "reschedule"
        ? { ...data, allowOutsideAvailability: true }
        : data;
  const response = await api.patch(`/api/demo/exchanges/${id}`, { data: body });
  await expect(response).toBeOK();
  return (await response.json()).exchange as DemoExchange;
}

async function wallet(
  api: APIRequestContext,
  available: number,
  reserved: number,
) {
  const response = await api.get("/api/demo/wallet");
  await expect(response).toBeOK();
  expect(await response.json()).toMatchObject({
    available,
    reserved,
    total: available + reserved,
  });
}

async function deliver(
  teacher: APIRequestContext,
  learner: APIRequestContext,
  id: string,
  lessonId: string,
) {
  await action(teacher, id, { action: "start", lessonId });
  await action(teacher, id, { action: "teach_complete", lessonId });
  return action(learner, id, { action: "confirm", lessonId });
}

async function editScheduleSlot(page: Page, index: number, value: string) {
  const [localDay, clock] = value.split("T");
  const [hour, minute] = clock.split(":");
  await page.getByRole("button", { name: "Edit time" }).nth(index).click();
  const editor = page.getByRole("dialog");
  const date = editor.locator('input[type="radio"][value="' + localDay + '"]');
  if (!(await date.count())) {
    const month = dateMonth(
      await editor
        .locator('input[type="radio"]:enabled')
        .first()
        .getAttribute("value"),
    );
    await editor
      .getByRole("button", {
        name: localDay.slice(0, 7) > month ? "Next month" : "Previous month",
      })
      .click();
  }
  await date.press("Space");
  await editor
    .getByRole("listbox", { name: "Hour" })
    .getByRole("option", { name: hour, exact: true })
    .click();
  await editor
    .getByRole("listbox", { name: "Minute" })
    .getByRole("option", { name: minute, exact: true })
    .click();
  await editor.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(editor).toBeHidden();
}
function dateMonth(day: string | null) {
  return day?.slice(0, 7) ?? "";
}

test("availability and exceptions are checked for the accepted revision", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn, teach } = await pair(browser, baseURL);
  try {
    const match = await a.api.post("/api/demo/match", {
      data: { goal: `Learn ${learn}`, skill: learn },
    });
    await expect(match).toBeOK();
    const result = await match.json();
    expect(result.candidates).toHaveLength(1);
    const selection = {
      partner: result.candidates[0].id,
      match: result.id,
      skill: learn,
    };
    const preview = await a.api.get("/api/demo/offer-preview", {
      params: selection,
    });
    await expect(preview).toBeOK();
    const { suggestedSlots } = await preview.json();
    expect(suggestedSlots.length).toBeGreaterThan(0);
    const sharedSlot = suggestedSlots[0];
    const outsideSlot = new Date(
      Date.parse(sharedSlot) + 86_400_000,
    ).toISOString();
    const requestOffer = (slot: string, allowOutsideAvailability?: true) =>
      a.api.post("/api/demo/exchanges", {
        data: {
          ...selection,
          id: randomUUID(),
          kind: "LESSON",
          goal: "Practice the essentials together.",
          slots: [slot],
          allowOutsideAvailability,
        },
      });

    const unmarked = await requestOffer(outsideSlot);
    expect(unmarked.status()).toBe(409);
    expect(await unmarked.json()).toEqual({ error: "outside_availability" });
    const marked = await requestOffer(outsideSlot, true);
    await expect(marked).toBeOK();
    const { exchange: exception } = (await marked.json()) as {
      exchange: DemoExchange;
    };
    expect(exception.lessons[0].outsideAvailability).toBe(true);
    const accept = (
      exchange: DemoExchange,
      acknowledgeOutsideAvailability?: true,
    ) =>
      b.api.patch(`/api/demo/exchanges/${exchange.id}`, {
        data: {
          action: "accept",
          revision: exchange.revision,
          acknowledgeOutsideAvailability,
        },
      });

    const unacknowledged = await accept(exception);
    expect(unacknowledged.status()).toBe(409);
    expect(await unacknowledged.json()).toEqual({
      error: "availability_confirmation",
    });
    await wallet(a.api, 320, 0);
    await wallet(b.api, 320, 0);
    await expect(await accept(exception, true)).toBeOK();

    const collision = await requestOffer(outsideSlot, true);
    expect(collision.status()).toBe(409);
    expect(await collision.json()).toEqual({ error: "time_conflict" });

    const standard = await requestOffer(sharedSlot);
    await expect(standard).toBeOK();
    const { exchange: regular } = (await standard.json()) as {
      exchange: DemoExchange;
    };
    expect(regular.lessons[0].outsideAvailability).toBeFalsy();
    await expect(
      await b.api.put("/api/demo/profile", {
        data: {
          displayName: "Student B Exchange",
          city: "almaty",
          languages: ["en"],
          university: "",
          bio: "",
          teachSkills: [{ name: learn, level: "intermediate" }],
          learnSkills: [{ name: teach, level: "beginner" }],
          availability: [{ day: "tue", start: "17:00", end: "19:00" }],
          visible: true,
        },
      }),
    ).toBeOK();
    const stale = await accept(regular, true);
    expect(stale.status()).toBe(409);
    expect(await stale.json()).toEqual({ error: "outside_availability" });
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("two reciprocal confirmations reserve, release and award once", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  try {
    const offer = await propose(a.api, learn, "SWAP");
    await wallet(a.api, 320, 0);
    await wallet(b.api, 320, 0);
    const acceptances = await Promise.all([
      action(b.api, offer.id, { action: "accept", revision: offer.revision }),
      action(b.api, offer.id, { action: "accept", revision: offer.revision }),
    ]);
    expect(
      acceptances.every(
        ({ status, lessons }) => status === "scheduled" && lessons.length === 2,
      ),
    ).toBe(true);
    await wallet(a.api, 220, 100);
    await wallet(b.api, 220, 100);
    const first = await deliver(a.api, b.api, offer.id, offer.lessons[1].id);
    expect(first.status).toBe("in_progress");
    await wallet(a.api, 220, 100);
    await wallet(b.api, 220, 100);
    const last = await deliver(b.api, a.api, offer.id, offer.lessons[0].id);
    expect(last.status).toBe("completed");
    await wallet(a.api, 330, 0);
    await wallet(b.api, 330, 0);
    expect(
      (
        await a.api.patch(`/api/demo/exchanges/${offer.id}`, {
          data: { action: "confirm", lessonId: offer.lessons[0].id },
        })
      ).status(),
    ).toBe(403);
    const page = await b.ctx.newPage();
    await page.goto(`/demo?view=exchanges&id=${offer.id}`);
    await expect(
      page.getByText("Completed", { exact: true }).first(),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByText("Completed", { exact: true }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("only a separate authorized admin can compensate a confirmed performer", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const pool = createFixturePool();
  const { a, b, learn } = await pair(browser, baseURL);
  const admin = await createActor(browser, baseURL, "Demo Dispute Reviewer");
  try {
    const offer = await propose(a.api, learn, "SWAP");
    await action(b.api, offer.id, {
      action: "accept",
      revision: offer.revision,
    });
    await deliver(a.api, b.api, offer.id, offer.lessons[1].id);
    await action(a.api, offer.id, {
      action: "dispute",
      reason: "The other lesson was not delivered.",
    });
    await wallet(a.api, 220, 100);
    await wallet(b.api, 220, 100);
    const resolution = {
      decision: "initiator_fulfilled",
      note: "Confirmed completed lesson. The second commitment was missed.",
    };
    expect(
      (
        await a.api.patch(`/api/demo/disputes/${offer.id}`, {
          data: resolution,
        })
      ).status(),
    ).toBe(403);
    expect(
      (await admin.api.get(`/api/demo/exchanges/${offer.id}`)).status(),
    ).toBe(404);
    await pool.query(
      'insert into demo_admins (account_id) select id from "user" where email = $1',
      [admin.email],
    );
    const first = await admin.api.patch(`/api/demo/disputes/${offer.id}`, {
      data: resolution,
    });
    await expect(first).toBeOK();
    const repeat = await admin.api.patch(`/api/demo/disputes/${offer.id}`, {
      data: resolution,
    });
    await expect(repeat).toBeOK();
    expect((await repeat.json()).dispute.status).toBe("resolved");
    await wallet(a.api, 420, 0);
    await wallet(b.api, 220, 0);

    const studentDetails = await b.ctx.newPage();
    await studentDetails.goto("/demo?view=exchanges&id=" + offer.id);
    await expect(
      studentDetails.getByText("Resolved", { exact: true }).first(),
    ).toBeVisible();
    await studentDetails.close();
    const symmetric = await propose(a.api, learn, "SWAP", 28);
    await action(b.api, symmetric.id, {
      action: "accept",
      revision: symmetric.revision,
    });
    await deliver(b.api, a.api, symmetric.id, symmetric.lessons[0].id);
    expect(
      (
        await b.api.patch(`/api/demo/exchanges/${symmetric.id}`, {
          data: { action: "cancel" },
        })
      ).status(),
    ).toBe(403);
    await wallet(b.api, 120, 100);
    await action(b.api, symmetric.id, {
      action: "dispute",
      reason: "The other obligation was not fulfilled.",
    });
    await expect(
      await admin.api.patch(`/api/demo/disputes/${symmetric.id}`, {
        data: { ...resolution, decision: "partner_fulfilled" },
      }),
    ).toBeOK();
    await wallet(a.api, 320, 0);
    await wallet(b.api, 320, 0);
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await admin.ctx.close();
  }
});

test("a one-way lesson transfers its price once and clean cancellation returns the reserve", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  try {
    const declined = await propose(a.api, learn, "LESSON");
    await action(b.api, declined.id, {
      action: "accept",
      revision: declined.revision,
    });
    await wallet(a.api, 220, 100);
    await wallet(b.api, 320, 0);
    await action(a.api, declined.id, { action: "cancel" });
    expect(
      (await action(b.api, declined.id, { action: "cancel" })).status,
    ).toBe("cancelled");
    await wallet(a.api, 320, 0);
    await wallet(b.api, 320, 0);

    const lesson = await propose(a.api, learn, "LESSON", 27);
    await action(b.api, lesson.id, {
      action: "accept",
      revision: lesson.revision,
    });
    expect(lesson.lessons).toHaveLength(1);
    await deliver(b.api, a.api, lesson.id, lesson.lessons[0].id);
    await wallet(a.api, 220, 0);
    await wallet(b.api, 420, 0);
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("an outdated offer revision or one insufficient wallet never leaves a partial reserve", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  try {
    const first = await propose(a.api, learn, "SWAP", 26);
    const altered = await action(b.api, first.id, {
      action: "counter",
      revision: first.revision,
      slots: [
        new Date(Date.now() + 27 * 3_600_000).toISOString(),
        new Date(Date.now() + 28 * 3_600_000).toISOString(),
      ],
    });
    expect(
      (
        await a.api.patch(`/api/demo/exchanges/${first.id}`, {
          data: {
            action: "accept",
            revision: first.revision,
          },
        })
      ).status(),
    ).toBe(409);
    await wallet(a.api, 320, 0);
    await wallet(b.api, 320, 0);
    await action(a.api, first.id, {
      action: "accept",
      revision: altered.revision,
    });
    for (const offset of [30, 33]) {
      const offer = await propose(a.api, learn, "SWAP", offset);
      await action(b.api, offer.id, {
        action: "accept",
        revision: offer.revision,
      });
    }
    await expect(
      await a.api.post("/api/demo/wallet/topup", {
        data: {
          id: randomUUID(),
          coins: 100,
          outcome: "succeeded",
        },
      }),
    ).toBeOK();
    const fourth = await propose(a.api, learn, "SWAP", 36);
    const rejected = await b.api.patch(`/api/demo/exchanges/${fourth.id}`, {
      data: {
        action: "accept",
        revision: fourth.revision,
        acknowledgeOutsideAvailability: true,
      },
    });
    expect(rejected.status()).toBe(409);
    expect(await rejected.json()).toEqual({ error: "insufficient_coins" });
    const studentDetails = await b.ctx.newPage();
    await studentDetails.goto("/demo?view=exchanges&id=" + fourth.id);
    const accept = studentDetails.getByRole("button", {
      name: "Accept offer",
      exact: true,
    });
    await accept.waitFor();
    const consent = studentDetails.getByRole("checkbox", {
      name: /I agree to the lesson time/,
    });
    if (await consent.count()) await consent.check();
    await accept.click();
    await expect(
      studentDetails
        .getByRole("alert")
        .filter({ hasText: /too few available SkillCoins/ }),
    ).toBeVisible();
    await studentDetails.close();
    await wallet(a.api, 120, 300);
    await wallet(b.api, 20, 300);
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("partners share a private thread, receive notifications, and can publish only scores", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const other = await createActor(browser, baseURL, "Unrelated Demo Student");
  try {
    const offer = await propose(a.api, learn, "LESSON");
    const aPage = await a.ctx.newPage();
    await aPage.goto(`/demo?view=messages&exchange=${offer.id}`);
    await aPage
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Can we cover the first exercise?");
    await aPage
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await expect(
      aPage.getByText("Can we cover the first exercise?", { exact: true }),
    ).toBeVisible();

    const bPage = await b.ctx.newPage();
    await bPage.goto("/demo?view=notifications");
    await expect(bPage.getByText("New message", { exact: true })).toBeVisible();
    await bPage
      .getByRole("link", { name: "Open message", exact: true })
      .click();
    await expect(
      bPage.getByText("Can we cover the first exercise?", { exact: true }),
    ).toBeVisible();
    await bPage.reload();
    await expect(
      bPage.getByText("Can we cover the first exercise?", { exact: true }),
    ).toBeVisible();
    expect(
      (await other.api.get(`/api/demo/messages?exchange=${offer.id}`)).status(),
    ).toBe(404);
    const senderThread = await a.api.get(
      `/api/demo/messages?exchange=${offer.id}`,
    );
    expect((await senderThread.json()).thread.messages[0].readAt).toBeTruthy();

    await action(b.api, offer.id, {
      action: "accept",
      revision: offer.revision,
    });
    await deliver(b.api, a.api, offer.id, offer.lessons[0].id);
    const url = `/api/demo/feedback?exchange=${offer.id}&lesson=${offer.lessons[0].id}`;
    const rating = {
      useful: 5,
      trust: 4,
      outcome: "I can build a prototype for class.",
      publicReview: true,
    };
    await expect(await a.api.post(url, { data: rating })).toBeOK();
    const replay = await a.api.post(url, { data: { ...rating, useful: 2 } });
    expect((await replay.json()).feedback.useful).toBe(5);
    await aPage.goto(
      `/demo?view=feedback&exchange=${offer.id}&lesson=${offer.lessons[0].id}`,
    );
    await expect(
      aPage.getByRole("heading", { name: "Feedback saved" }),
    ).toBeVisible();
    const catalog = await other.api.get("/api/demo/catalog", {
      params: { q: learn, side: "teach" },
    });
    const publicProfile = (await catalog.json()).profiles[0];
    expect(publicProfile.reputation).toEqual({
      count: 1,
      usefulness: 5,
      trust: 4,
    });
    expect(JSON.stringify(publicProfile)).not.toContain(rating.outcome);
    expect((await other.api.get(url)).status()).toBe(404);
  } finally {
    await a.ctx.close();
    await b.ctx.close();
    await other.ctx.close();
  }
});

test("referral and feedback awards each credit once after confirmed learning", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const invited = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  try {
    const rewardsPage = await a.ctx.newPage();
    await rewardsPage.goto("/demo?view=rewards");
    const inviteUrl = await rewardsPage
      .getByLabel("Referral link")
      .inputValue();
    const signup = await invited.newPage();
    await signup.goto(inviteUrl);
    await signup.getByLabel("Your name").fill("Referred Demo Student");
    await signup
      .getByLabel("Email address")
      .fill(`invited-${randomUUID()}@example.test`);
    await signup
      .getByLabel("Password", { exact: true })
      .fill("synthetic-invite-test-password");
    await signup.getByRole("button", { name: "Create account" }).click();
    await expect(signup).toHaveURL(/\/demo$/);
    const initial = await a.api.get("/api/demo/rewards");
    expect((await initial.json()).referrals).toMatchObject({
      invited: 1,
      qualified: 0,
      paid: 0,
    });
    await expect(
      await invited.request.put("/api/demo/profile", {
        data: {
          displayName: "Referred Demo Student",
          city: "almaty",
          university: "",
          bio: "",
          teachSkills: [{ name: "English", level: "intermediate" }],
          learnSkills: [{ name: learn, level: "beginner" }],
          availability: [{ day: "mon", start: "17:00", end: "18:00" }],
          languages: ["en"],
          visible: false,
        },
      }),
    ).toBeOK();
    const offer = await propose(invited.request, learn, "LESSON");
    await action(b.api, offer.id, {
      action: "accept",
      revision: offer.revision,
    });
    await deliver(b.api, invited.request, offer.id, offer.lessons[0].id);
    await wallet(a.api, 370, 0);
    const qualified = await a.api.get("/api/demo/rewards");
    expect((await qualified.json()).referrals).toMatchObject({
      invited: 1,
      qualified: 1,
      paid: 1,
    });

    const feedbackUrl = `/api/demo/feedback?exchange=${offer.id}&lesson=${offer.lessons[0].id}`;
    await expect(
      await invited.request.post(feedbackUrl, {
        data: {
          useful: 3,
          trust: 4,
          outcome: "I can make my own prototype.",
          publicReview: false,
        },
      }),
    ).toBeOK();
    const reward = await invited.newPage();
    await reward.goto("/demo?view=rewards");
    await reward.getByRole("button", { name: "Claim feedback reward" }).click();
    await expect(reward.getByText("Claimed", { exact: true })).toBeVisible();
    const replay = await invited.request.post("/api/demo/rewards", {
      data: { action: "claim_feedback" },
    });
    expect((await replay.json()).feedback.status).toBe("claimed");
    await wallet(invited.request, 230, 0);
    await wallet(a.api, 370, 0);
  } finally {
    await invited.close();
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("admin analytics separates synthetic history and updates after a confirmed lesson", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const admin = await createActor(browser, baseURL, "Analytics Demo Admin");
  const pool = createFixturePool();
  try {
    expect((await a.api.get("/api/demo/analytics")).status()).toBe(403);
    await pool.query(
      'insert into demo_admins (account_id) select id from "user" where email = $1',
      [admin.email],
    );
    const page = await admin.ctx.newPage();
    await page.goto("/demo?view=analytics");
    await expect(page.getByText(/Synthetic demonstration data/)).toBeVisible();
    const synthetic = await admin.api.get("/api/demo/analytics");
    await expect(synthetic).toBeOK();
    const seeded = await synthetic.json();
    expect(seeded.kpis.confirmedLessons).toBeGreaterThan(0);
    const narrowed = await admin.api.get(
      "/api/demo/analytics?category=design&kind=LESSON",
    );
    expect((await narrowed.json()).kpis.confirmedLessons).toBeLessThan(
      seeded.kpis.confirmedLessons,
    );

    await page
      .getByRole("combobox", { name: "Dataset" })
      .selectOption("observed_demo");
    await expect(page.getByText(/Current demo run · Recorded/)).toBeVisible();
    const counter = page.getByTestId("demo-analytics-confirmed-lessons");
    const before = Number(await counter.textContent());
    const offer = await propose(a.api, learn, "LESSON");
    await action(b.api, offer.id, {
      action: "accept",
      revision: offer.revision,
    });
    await deliver(b.api, a.api, offer.id, offer.lessons[0].id);
    await page.getByRole("button", { name: "Refresh analytics" }).click();
    await expect(counter).toHaveText(String(before + 1));
    const evidence = process.env.SKILLSWAP_DEMO_SCREENSHOTS;
    if (evidence)
      await page.screenshot({ path: `${evidence}/analytics-current-360.png` });

    const current = await admin.api.get(
      "/api/demo/analytics?dataset=observed_demo",
    );
    await expect(current).toBeOK();
    const report = await current.json();
    expect(report.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          agreementId: offer.id,
          name: "session_confirmed",
        }),
      ]),
    );
    expect(JSON.stringify(report)).not.toContain(admin.email);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    await page
      .getByRole("combobox", { name: "Dataset" })
      .selectOption("synthetic_history");
    await expect(counter).toHaveText(String(seeded.kpis.confirmedLessons));
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await admin.ctx.close();
  }
});

function localInput(timestamp: number) {
  return new Date(timestamp + 5 * 3_600_000).toISOString().slice(0, 16);
}

test("students send a matched swap and confirm both lessons through the browser", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const evidence = process.env.SKILLSWAP_DEMO_SCREENSHOTS;
  try {
    const first = await a.ctx.newPage();
    const second = await b.ctx.newPage();
    await first.goto("/demo?view=match");
    await first
      .getByLabel("Learning goal", { exact: true })
      .fill(`I want to learn ${learn}`);
    await first.getByRole("button", { name: "Find matches" }).click();
    await expect(
      first.getByRole("heading", { name: "Student B Exchange" }),
    ).toBeVisible();
    if (evidence) await first.screenshot({ path: `${evidence}/match-360.png` });
    await first.getByRole("link", { name: "Preview swap" }).click();
    await expect(
      first.getByRole("heading", { name: "Offer draft" }),
    ).toBeVisible();
    const goal = first.getByRole("textbox", { name: "Learning goal" });
    await goal.fill("Learn by reviewing one worked example");
    const formats = first.locator("input[name=demo-exchange-kind]");
    await formats.nth(1).check();
    await formats.nth(0).check();
    const edit = first.getByRole("button", { name: "Edit time" });
    await edit.first().click();
    await first.keyboard.press("Escape");
    await expect(edit.first()).toBeFocused();
    const tomorrow = localInput(Date.now() + 24 * 3600000).slice(0, 10);
    for (const [index, hour] of ["17", "18"].entries()) {
      await editScheduleSlot(first, index, tomorrow + "T" + hour + ":00");
      await expect(goal).toHaveValue("Learn by reviewing one worked example");
    }
    await first
      .getByRole("checkbox", { name: /Propose these times as an exception/ })
      .check();
    await first.getByRole("button", { name: "Send offer" }).click();
    await expect(
      first.getByRole("heading", { name: "Student B Exchange", level: 1 }),
    ).toBeVisible();
    const detail = new URL(first.url()).pathname + new URL(first.url()).search;
    await second.goto(detail);
    const exception = second.getByRole("checkbox", {
      name: /I agree to the lesson time outside/,
    });
    await expect(
      second.getByRole("heading", { name: "Exchange actions" }),
    ).toBeVisible();
    if (await exception.isVisible()) await exception.check();
    await second.getByRole("button", { name: "Accept offer" }).click();
    await expect(
      second.getByRole("link", { name: "Open lesson room" }),
    ).toHaveCount(2);
    await wallet(a.api, 220, 100);
    if (evidence) {
      await second.evaluate(() => window.scrollTo(0, 0));
      await second.screenshot({ path: `${evidence}/held-360.png` });
    }
    const agreementId = new URL(first.url()).searchParams.get("id");
    const agreement = (
      await (await a.api.get(`/api/demo/exchanges/${agreementId}`)).json()
    ).exchange as DemoExchange;
    const frames = process.env.SKILLSWAP_D4_SESSION_FRAMES;
    const outsider = await createActor(browser, baseURL, "Unrelated student");
    try {
      const foreign = await outsider.ctx.newPage();
      await foreign.goto(
        "/demo?view=room&exchange=" +
          agreementId +
          "&lesson=" +
          agreement.lessons[0].id,
      );
      await expect(foreign.locator("main [role=alert]")).toBeVisible();
      await expect(
        foreign.getByRole("heading", {
          name: agreement.lessons[0].skill,
          exact: true,
        }),
      ).toHaveCount(0);
    } finally {
      await outsider.ctx.close();
    }
    for (const [index, lesson] of agreement.lessons.entries()) {
      const teacher = lesson.role === "teach" ? first : second;
      const learner = lesson.role === "teach" ? second : first;
      const room = `/demo?view=room&exchange=${agreementId}&lesson=${lesson.id}`;
      await teacher.goto(room + "&scope=past");
      await expect(
        teacher.getByRole("link", { name: "All sessions" }),
      ).toHaveAttribute(
        "href",
        new RegExp("scope=past&focusLesson=" + lesson.id),
      );
      if (frames && index === 0) {
        await teacher
          .getByRole("button", { name: "Start demo lesson" })
          .waitFor();
        for (const width of [360, 390, 768, 1440]) {
          await teacher.setViewportSize({ width, height: 900 });
          expect(
            await teacher.evaluate(() => document.documentElement.scrollWidth),
          ).toBe(width);
          await teacher.screenshot({
            path: frames + "/s12-preparation-" + width + ".png",
          });
        }
        await teacher.setViewportSize({ width: 390, height: 900 });
      }
      if (index === 0) {
        const plan = {
          kind: "plan",
          exchange: agreementId,
          lesson: lesson.id,
          mode: "local",
        };
        expect(
          (
            await teacher.request.post("/api/demo/learning", {
              data: { ...plan, kind: "next" },
            })
          ).status(),
        ).toBe(409);
        await teacher.route("**/api/demo/learning*", (route) =>
          route.request().method() === "GET"
            ? route.fulfill({ status: 503, json: {} })
            : route.continue(),
        );
        await teacher
          .getByText("45-minute lesson plan", { exact: true })
          .click();
        await expect(
          teacher.getByRole("button", { name: "Try again", exact: true }),
        ).toBeVisible();
        await teacher.unroute("**/api/demo/learning*");
        await teacher
          .getByRole("button", { name: "Try again", exact: true })
          .click();
        const learning = teacher
          .locator("details")
          .filter({ hasText: "45-minute lesson plan" });
        await teacher.route(
          "**/api/demo/learning",
          (route) => route.fulfill({ status: 503, json: {} }),
          { times: 1 },
        );
        await learning
          .getByRole("button", { name: "Build a lesson plan" })
          .click();
        await expect(learning.getByRole("alert")).toBeVisible();
        await teacher
          .getByRole("button", { name: "Build a lesson plan" })
          .click();
        await expect(
          teacher.getByText("Local matching", { exact: true }),
        ).toBeVisible();
        await expect(
          teacher.getByText(/30 min · Walk through one example/),
        ).toBeVisible();
        const stillPrivate = await learner.request.get("/api/demo/learning", {
          params: { kind: "plan", exchange: agreementId!, lesson: lesson.id },
        });
        expect((await stillPrivate.json()).material).toBeNull();
        if (frames)
          await teacher.screenshot({
            path: frames + "/s12-plan-expanded-390.png",
          });
        if (evidence)
          await teacher.screenshot({
            path: `${evidence}/lesson-plan-360.png`,
            fullPage: true,
          });
      }
      await teacher.getByRole("button", { name: "Start demo lesson" }).click();
      if (frames && index === 0) {
        await teacher
          .getByRole("button", { name: "Mark lesson delivered" })
          .waitFor();
        await teacher.screenshot({ path: frames + "/s12-started-390.png" });
      }
      await teacher
        .getByRole("button", { name: "Mark lesson delivered" })
        .click();
      await expect(
        teacher.getByRole("button", { name: "Mark lesson delivered" }),
      ).toHaveCount(0);
      await learner.goto(room);
      if (frames) {
        await learner
          .getByRole("button", { name: "Confirm lesson", exact: true })
          .waitFor();
        await learner.screenshot({
          path: frames + "/s12-awaiting-" + index + ".png",
        });
      }
      if (index === 0)
        await expect(learner.getByText(/stay reserved/)).toBeVisible();
      else
        await expect(
          learner.getByText(/returns 100 SC to each participant/),
        ).toBeVisible();
      await learner.getByRole("button", { name: "Confirm lesson" }).click();
      await expect(
        learner.getByRole("link", { name: "Leave feedback" }),
      ).toBeVisible();
      if (index === 0) {
        await wallet(a.api, 220, 100);
        await wallet(b.api, 220, 100);
        await teacher.getByRole("button", { name: "Refresh lesson" }).click();
        await expect(
          teacher.getByRole("link", { name: "Leave feedback" }),
        ).toBeVisible();
        await expect(
          teacher
            .locator("details")
            .filter({ hasText: "45-minute lesson plan" }),
        ).toHaveAttribute("open", "");
        await expect(
          teacher.getByText(/30 min · Walk through one example/),
        ).toBeVisible();
        await expect(
          teacher.getByRole("button", { name: "Create again" }),
        ).toHaveCount(0);
        await learner
          .getByText("What to practise next", { exact: true })
          .click();
        await learner
          .getByRole("button", { name: "Suggest a next step" })
          .click();
        await expect(
          learner.getByText(/Recreate your session exercise/),
        ).toBeVisible();
      }
      if (frames && index === 1)
        await learner.screenshot({ path: frames + "/s12-confirmed-360.png" });
      if (evidence && index === 1)
        await learner.screenshot({
          path: `${evidence}/lesson-confirmed-360.png`,
        });
    }
    await first.goto(detail);
    await expect(
      first.getByText("Completed", { exact: true }).first(),
    ).toBeVisible();
    await wallet(a.api, 330, 0);
    await wallet(b.api, 330, 0);
    if (evidence)
      await first.screenshot({
        path: `${evidence}/exchange-completed-360.png`,
      });
    await first.goto("/demo");
    const progress = first.getByRole("region", { name: "Learning progress" });
    await expect(progress.getByText("Lessons taken")).toBeVisible();
    await expect(progress.getByText("1", { exact: true })).toHaveCount(2);
    if (evidence)
      await first.screenshot({
        path: `${evidence}/home-progress-360.png`,
        fullPage: true,
      });
    await progress.getByRole("link", { name: "Past" }).click();
    await expect(first.getByRole("link", { name: "Past" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("the private room plan remembers opening and closing through reloads", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const page = await b.ctx.newPage();
  try {
    const offer = await propose(a.api, learn, "LESSON");
    await action(b.api, offer.id, { action: "accept", revision: 1 });
    const lesson = offer.lessons[0];
    await page.goto(`/demo?view=room&exchange=${offer.id}&lesson=${lesson.id}`);
    const plan = page
      .locator("details")
      .filter({ hasText: "45-minute lesson plan" });
    const summary = plan.locator("summary");
    await expect(plan).not.toHaveAttribute("open", "");
    await summary.click();
    await plan.getByRole("button", { name: "Build a lesson plan" }).click();
    await expect(
      plan.getByText(/30 min · Walk through one example/),
    ).toBeVisible();
    await page.reload();
    await expect(plan).toHaveAttribute("open", "");
    await expect(
      plan.getByText(/30 min · Walk through one example/),
    ).toBeVisible();
    const learnerPlan = await a.api.get("/api/demo/learning", {
      params: { kind: "plan", exchange: offer.id, lesson: lesson.id },
    });
    await expect(learnerPlan).toBeOK();
    expect((await learnerPlan.json()).material).toBeNull();
    await summary.click();
    await expect(plan).not.toHaveAttribute("open", "");
    await page.reload();
    await expect(plan).toBeVisible();
    await expect(plan).not.toHaveAttribute("open", "");
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("repeat swaps return guarantees at the pair cap and a joint default refunds both", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const admin = await createActor(browser, baseURL, "Refund Reviewer");
  const pool = createFixturePool();
  try {
    for (const offset of [24, 27]) {
      const offer = await propose(a.api, learn, "SWAP", offset);
      await action(b.api, offer.id, {
        action: "accept",
        revision: offer.revision,
      });
      await deliver(a.api, b.api, offer.id, offer.lessons[1].id);
      await deliver(b.api, a.api, offer.id, offer.lessons[0].id);
      await wallet(a.api, 330, 0);
      await wallet(b.api, 330, 0);
    }
    const noShow = await propose(a.api, learn, "SWAP", 30);
    await action(b.api, noShow.id, {
      action: "accept",
      revision: noShow.revision,
    });
    await action(a.api, noShow.id, {
      action: "dispute",
      reason: "Neither lesson took place.",
    });
    await pool.query(
      'insert into demo_admins (account_id) select id from "user" where email = $1',
      [admin.email],
    );
    await expect(
      await admin.api.patch(`/api/demo/disputes/${noShow.id}`, {
        data: {
          decision: "refund_all",
          note: "Neither participant delivered an obligation.",
        },
      }),
    ).toBeOK();
    await wallet(a.api, 330, 0);
    await wallet(b.api, 330, 0);

    const expired = await propose(a.api, learn, "SWAP", 34);
    await pool.query(
      "update demo_agreements set expires_at = now() - interval '1 second' where id = $1",
      [expired.id],
    );
    const outcome = await action(b.api, expired.id, {
      action: "accept",
      revision: expired.revision,
    });
    expect(outcome.status).toBe("expired");
    await wallet(a.api, 330, 0);
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await admin.ctx.close();
  }
});

test("revised swap requires fresh consent and retains both original ledger holds", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const screenshots = process.env.SKILLSWAP_AGREEMENT_FRAMES;
  const offer = await propose(a.api, learn, "SWAP");
  const href = "/demo?view=exchanges&id=" + offer.id;
  const path = "/api/demo/exchanges/" + offer.id;
  const student = await a.ctx.newPage();
  const partner = await b.ctx.newPage();
  const consent = partner.getByRole("checkbox", {
    name: /I agree to the lesson time/,
  });
  async function readHolds(api: APIRequestContext) {
    const snapshot = await (await api.get("/api/demo/wallet")).json();
    return {
      reserved: snapshot.reserved,
      entries: snapshot.history.filter(
        (entry: { kind: string; referenceId: string }) =>
          entry.referenceId === offer.id && entry.kind === "reserve",
      ),
    };
  }
  const times = (offset: number) =>
    offer.lessons.map((l) =>
      new Date(Date.parse(l.startsAt) + offset * 3600000).toISOString(),
    );
  try {
    await partner.goto("/demo?view=exchanges");
    await partner
      .getByRole("button", { name: "Your turn", exact: true })
      .click();
    await partner.locator('li a[href*="id="]').first().click();
    await expect(consent).toBeVisible();
    await partner.getByRole("link", { name: "Back to exchanges" }).click();
    await expect(partner.locator("li a[href*='id=']").first()).toBeFocused();
    await expect(
      partner.getByRole("button", { name: "Your turn", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await partner.locator('li a[href*="id="]').first().click();
    await consent.check();
    const tab = await b.ctx.newPage();
    await tab.goto(href);
    await tab.getByRole("button", { name: "Suggest different times" }).click();
    await editScheduleSlot(
      tab,
      1,
      localInput(Date.parse(times(2)[1])).slice(0, 14) + "00",
    );
    await editScheduleSlot(
      tab,
      0,
      localInput(Date.parse(times(2)[0])).slice(0, 14) + "00",
    );
    await tab.getByRole("checkbox", { name: /Propose these times/ }).check();
    await tab.getByRole("button", { name: "Send proposed times" }).click();
    await expect(
      tab.getByText("Waiting for partner", { exact: true }),
    ).toBeVisible();
    await partner
      .getByRole("button", { name: "Accept offer", exact: true })
      .click();
    await expect(
      partner.getByRole("alert").filter({ hasText: /terms have changed/ }),
    ).toBeVisible();
    await expect(consent).not.toBeChecked();
    await partner.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(
      partner.getByText("Waiting for partner", { exact: true }),
    ).toBeVisible();
    await student.goto(href);
    await student
      .getByRole("checkbox", { name: /I agree to the lesson time/ })
      .check();
    await student.getByRole("button", { name: "Accept new times" }).click();
    await expect(
      student.getByRole("link", { name: "Open lesson room" }),
    ).toHaveCount(2);
    const initial = await Promise.all([readHolds(a.api), readHolds(b.api)]);
    for (const ledger of initial) {
      expect(ledger.reserved).toBe(100);
      expect(ledger.entries).toHaveLength(1);
    }
    await tab.goto(href);
    await tab.getByRole("button", { name: "Reschedule lessons" }).click();
    await editScheduleSlot(
      tab,
      0,
      localInput(Date.parse(times(6)[0])).slice(0, 14) + "05",
    );
    await editScheduleSlot(
      tab,
      1,
      localInput(Date.parse(times(6)[1])).slice(0, 14) + "10",
    );
    await tab.getByRole("checkbox", { name: /Propose these times/ }).check();
    await tab.getByRole("button", { name: "Send proposed times" }).click();
    await expect(
      tab.getByText("Waiting for partner", { exact: true }),
    ).toBeVisible();
    const revision = (await (await b.api.get(path)).json())
      .exchange as DemoExchange;
    await student.reload();
    await expect(student.getByText(/Accepting adds no new hold/)).toBeVisible();
    if (screenshots) {
      for (const width of [360, 390, 768, 1440]) {
        await student.setViewportSize({ width, height: 900 });
        await expect(
          student.getByRole("button", { name: "Accept new times" }),
        ).toBeVisible();
        expect(
          await student.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await student.screenshot({
          path: screenshots + "/s10-" + width + ".png",
        });
      }
      await tab.goto("/demo?view=exchanges");
      for (const width of [360, 390, 768, 1440]) {
        await tab.setViewportSize({ width, height: 900 });
        await expect(tab.locator('li a[href*="id="]').first()).toBeVisible();
        await tab.screenshot({ path: screenshots + "/s09-" + width + ".png" });
      }
    }
    await student
      .getByRole("checkbox", { name: /I agree to the lesson time/ })
      .check();
    // Lose the response after the server commits, then repeat the same revision.
    await student.route(
      "**" + path,
      async (route) => {
        await route.fetch();
        await route.abort("failed");
      },
      { times: 1 },
    );
    await student.getByRole("button", { name: "Accept new times" }).click();
    await expect(
      student.getByRole("alert").filter({ hasText: /Could not save/ }),
    ).toBeVisible();
    await student.getByRole("button", { name: "Accept new times" }).click();
    await expect(
      student.getByRole("link", { name: "Open lesson room" }),
    ).toHaveCount(2);
    expect(await Promise.all([readHolds(a.api), readHolds(b.api)])).toEqual(
      initial,
    );
    expect((await (await a.api.get(path)).json()).exchange.revision).toBe(
      revision.revision,
    );
    await student.getByRole("link", { name: "Message partner" }).click();
    await expect(student).toHaveURL(/view=messages/);
    await action(a.api, offer.id, { action: "cancel" });
    await partner.reload();
    await expect(
      partner.getByRole("button", { name: "Confirm cancellation" }),
    ).toBeVisible();
    partner.once("dialog", (d) => d.accept());
    await partner.getByRole("button", { name: "Confirm cancellation" }).click();
    await expect(
      partner.getByText("Cancelled", { exact: true }).first(),
    ).toBeVisible();
    await wallet(a.api, 320, 0);
    await wallet(b.api, 320, 0);
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("agreement inbox recovers from failure and distinguishes missing reserve from zero", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const third = await createActor(browser, baseURL, "Unrelated student");
  const page = await b.ctx.newPage();
  try {
    const list = "/api/demo/exchanges";
    let resume!: () => void;
    const delayed = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await page.route("**" + list, async (route) => {
      await delayed;
      await route.fulfill({ status: 503, json: {} });
    });
    await page.goto("/demo?view=exchanges");
    await expect(page.locator("main p[role=status]")).toBeVisible();
    resume();
    await expect(
      page.getByText("Could not load your exchanges."),
    ).toBeVisible();
    await expect(
      page.getByText("Find a skill partner to send your first offer."),
    ).toHaveCount(0);
    await page.unroute("**" + list);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(
      page.getByText("Find a skill partner to send your first offer."),
    ).toBeVisible();
    const lesson = await propose(a.api, learn, "LESSON");
    const path = list + "/" + lesson.id;
    expect((await third.api.get(path)).status()).toBe(404);
    await page.goto("/demo?view=exchanges&filter=history");
    await expect(page.getByText("No exchanges in this view.")).toBeVisible();
    await page.goto("/demo?view=exchanges&id=" + lesson.id);
    await expect(page.getByText(/learner sets aside 100 SC/)).toBeVisible();
    await expect(page.locator("main article").getByText(/· 0 SC/)).toHaveCount(
      0,
    );
    await action(b.api, lesson.id, { action: "accept", revision: 1 });
    const own = await (await b.api.get(path)).json(),
      other = await (await a.api.get(path)).json();
    expect([
      own.exchange.held,
      own.exchange.partnerHeld,
      other.exchange.held,
      other.exchange.partnerHeld,
    ]).toEqual([0, 100, 100, 0]);
    await page.route("**" + path, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      delete body.exchange.partnerHeld;
      delete body.exchange.history;
      await route.fulfill({ response, json: body });
    });
    await page.goto("/demo?view=exchanges&id=" + lesson.id);
    await page.getByText("More about the terms", { exact: true }).click();
    await expect(
      page.getByText(/Student A Exchange · Unavailable/),
    ).toBeVisible();
    await page.getByText("Exchange history", { exact: true }).click();
    await expect(page.getByText("No activity recorded yet.")).toBeVisible();
    await page.unroute("**" + path);
    await action(b.api, lesson.id, { action: "cancel" });
    await page.reload();
    await expect(
      page.getByText("Cancellation requested", { exact: true }),
    ).toBeVisible();
    await action(a.api, lesson.id, { action: "cancel" });
    await page.reload();
    await expect(
      page.getByText("Cancelled", { exact: true }).first(),
    ).toBeVisible();
    const declined = await propose(a.api, learn, "LESSON", 36);
    await action(b.api, declined.id, { action: "decline", revision: 1 });
    await page.goto("/demo?view=exchanges&id=" + declined.id);
    await expect(
      page.getByText("Declined", { exact: true }).first(),
    ).toBeVisible();
    const expired = await propose(a.api, learn, "SWAP", 50);
    const pool = createFixturePool();
    try {
      await pool.query(
        "update demo_agreements set expires_at=now()-interval '1 minute' where id=$1",
        [expired.id],
      );
    } finally {
      await pool.end();
    }
    await page.goto("/demo?view=exchanges&id=" + expired.id);
    await expect(
      page.getByText("Expired", { exact: true }).first(),
    ).toBeVisible();
  } finally {
    await a.ctx.close();
    await b.ctx.close();
    await third.ctx.close();
  }
});

test("sessions prioritize the learner's confirmations and preserve historical navigation", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  try {
    const student = await a.ctx.newPage();
    const offers = await (async () => {
      const out = [];
      for (const offset of [25, 28, 31])
        out.push(await propose(a.api, learn, "LESSON", offset));
      return out;
    })();
    for (const offer of offers)
      await action(b.api, offer.id, {
        action: "accept",
        revision: offer.revision,
      });
    for (const offer of offers.slice(1)) {
      await action(b.api, offer.id, {
        action: "start",
        lessonId: offer.lessons[0].id,
      });
      await action(b.api, offer.id, {
        action: "teach_complete",
        lessonId: offer.lessons[0].id,
      });
    }
    await student.goto("/demo?view=sessions");
    const main = student.getByRole("main");
    const rows = main.locator('a[href*="view=room"]');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toHaveAttribute(
      "href",
      new RegExp(offers[1].lessons[0].id),
    );
    await expect(rows.nth(1)).toHaveAttribute(
      "href",
      new RegExp(offers[2].lessons[0].id),
    );
    await expect(
      main.getByText("Confirm this lesson", { exact: true }),
    ).toHaveCount(2);
    const peer = await b.ctx.newPage();
    await peer.goto("/demo?view=sessions");
    await expect(
      peer.locator('main a[href*="view=room"]').first(),
    ).toHaveAttribute("href", new RegExp(offers[0].lessons[0].id));
    await expect(
      peer.getByText("Confirm this lesson", { exact: true }),
    ).toHaveCount(0);
    const frames = process.env.SKILLSWAP_D4_SESSION_FRAMES;
    if (frames)
      for (const width of [360, 390, 768, 1440]) {
        await student.setViewportSize({ width, height: 900 });
        expect(
          await student.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await student.screenshot({
          path: frames + "/s11-student-" + width + ".png",
        });
      }
    await action(a.api, offers[1].id, {
      action: "confirm",
      lessonId: offers[1].lessons[0].id,
    });
    const past = student.getByRole("link", { name: "Past", exact: true });
    await past.focus();
    await student.keyboard.press("Enter");
    await expect(past).toHaveAttribute("aria-current", "page");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toHaveAttribute("href", /&scope=past/);
    await student.goto(
      "/demo?view=sessions&scope=past&focusLesson=" + offers[1].lessons[0].id,
    );
    await expect(rows.first()).toBeFocused();
    if (frames)
      await student.screenshot({ path: frames + "/s11-history-1440.png" });
    await action(b.api, offers[0].id, {
      action: "reschedule",
      revision: 1,
      slots: [new Date(Date.now() + 40 * 3600000).toISOString()],
    });
    await student.goto("/demo?view=sessions");
    await expect(
      main.getByText("Review new times", { exact: true }),
    ).toBeVisible();
    await expect(rows).toHaveCount(1);
    await student.route("**/api/demo/exchanges", (route) =>
      route.fulfill({ status: 503, json: {} }),
    );
    await student.reload();
    await expect(main.getByRole("alert")).toBeVisible();
    await student.unroute("**/api/demo/exchanges");
    await main.getByRole("button", { name: "Try again" }).click();
    await expect(rows).toHaveCount(1);
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("room respects feedback expiry and only shows a verified no-show for its lesson", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const admin = await createActor(browser, baseURL, "Demo reviewer");
  const pool = createFixturePool();
  const page = await a.ctx.newPage();
  const frames = process.env.SKILLSWAP_D4_SESSION_FRAMES;
  try {
    const offer = await propose(a.api, learn, "LESSON");
    await action(b.api, offer.id, {
      action: "accept",
      revision: offer.revision,
    });
    const lesson = offer.lessons[0];
    const href =
      "/demo?view=room&exchange=" + offer.id + "&lesson=" + lesson.id;
    await action(b.api, offer.id, { action: "start", lessonId: lesson.id });
    await action(b.api, offer.id, {
      action: "teach_complete",
      lessonId: lesson.id,
    });
    await page.goto(href);
    const confirm = page.getByRole("button", {
      name: "Confirm lesson",
      exact: true,
    });
    await expect(
      page.getByText(/pays your teacher 100 reserved SC/),
    ).toBeVisible();
    if (frames)
      await page.screenshot({ path: frames + "/s12-lesson-payment-360.png" });
    await confirm.click();
    await expect(
      page.getByRole("link", { name: "Leave feedback" }),
    ).toBeVisible();
    await wallet(a.api, 220, 0);
    await wallet(b.api, 420, 0);
    const endpoint =
      "/api/demo/feedback?exchange=" + offer.id + "&lesson=" + lesson.id;
    await expect(
      await a.api.post(endpoint, {
        data: {
          useful: 5,
          trust: 5,
          outcome: "Practice completed.",
          publicReview: false,
        },
      }),
    ).toBeOK();
    await page.reload();
    await expect(
      page.getByRole("link", { name: "View your feedback" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Leave feedback" }),
    ).toHaveCount(0);
    await pool.query(
      `update demo_agreements set lessons = jsonb_set(lessons,'{0,confirmedAt}',to_jsonb($2::text)) where id=$1`,
      [offer.id, new Date(Date.now() - 49 * 3600000).toISOString()],
    );
    const teacher = await b.ctx.newPage();
    const read = teacher.waitForResponse((r) => r.url().includes(endpoint));
    await teacher.goto(href);
    expect((await (await read).json()).canReview).toBe(false);
    await expect(teacher.getByText("Confirmed", { exact: true })).toBeVisible();
    await expect(
      teacher.getByRole("link", { name: "Leave feedback" }),
    ).toHaveCount(0);

    const missed = await propose(a.api, learn, "LESSON", 45);
    await action(b.api, missed.id, { action: "accept", revision: 1 });
    await action(a.api, missed.id, {
      action: "dispute",
      reason: "My partner missed the assigned lesson.",
    });
    await teacher.goto(
      "/demo?view=room&exchange=" +
        missed.id +
        "&lesson=" +
        missed.lessons[0].id,
    );
    await expect(
      teacher.getByText("A reviewer is looking at this agreement."),
    ).toBeVisible();
    await expect(
      teacher.getByText("No-show verified", { exact: true }),
    ).toHaveCount(0);
    await pool.query(
      `update demo_agreements set lessons = jsonb_set(lessons,'{0,startsAt}',to_jsonb($2::text)) where id=$1`,
      [missed.id, new Date(Date.now() - 3600000).toISOString()],
    );
    await pool.query(
      'insert into demo_admins (account_id) select id from "user" where email = $1',
      [admin.email],
    );
    await expect(
      await admin.api.patch("/api/demo/disputes/" + missed.id, {
        data: {
          decision: "refund_all",
          note: "Verified missed meeting.",
          noShowLessonId: missed.lessons[0].id,
        },
      }),
    ).toBeOK();
    await teacher.reload();
    await expect(
      teacher.getByText("No-show verified", { exact: true }),
    ).toBeVisible();
    if (frames)
      await teacher.screenshot({ path: frames + "/s12-no-show-360.png" });
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await admin.ctx.close();
  }
});

test("feedback keeps a private draft and recovers a saved review after losing the POST response", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const third = await createActor(browser, baseURL, "Unrelated learner");
  const pool = createFixturePool();
  const frames = process.env.SKILLSWAP_D4_COMMS_FRAMES;
  try {
    const offer = await propose(a.api, learn, "SWAP");
    await action(b.api, offer.id, { action: "accept", revision: 1 });
    const lesson = offer.lessons[0];
    const finished = await deliver(b.api, a.api, offer.id, lesson.id);
    expect(finished.status).toBe("in_progress");
    const query = new URLSearchParams({
      exchange: offer.id,
      lesson: lesson.id,
    });
    const endpoint = "/api/demo/feedback?" + query;
    const href = "/demo?view=feedback&" + query;
    const page = await a.ctx.newPage();
    await page.goto(href);
    const main = page.getByRole("main");
    const send = main.getByRole("button", { name: "Send feedback" });
    await expect(send).toBeVisible();
    if (frames)
      for (const width of [360, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await page.screenshot({ path: frames + "/s13-new-" + width + ".png" });
      }
    await page.setViewportSize({ width: 390, height: 900 });
    const optIn = main.getByRole("checkbox");
    await expect(optIn).not.toBeChecked();
    await send.click();
    await expect(main.locator('input[name="useful"]').first()).toBeFocused();
    await main.locator('input[name="useful"][value="5"]').check();
    await main.locator('input[name="trust"][value="4"]').check();
    await main.getByText("Add a comment", { exact: true }).click();
    const text = "Practice ".repeat(30) + "completed.";
    const outcome = main.locator("textarea");
    expect(text.length).toBe(280);
    await outcome.fill(text);
    await main.getByText("Add a comment", { exact: true }).click();
    await main.getByText("Add a comment", { exact: true }).click();
    await expect(outcome).toHaveValue(text);
    const route = async (r: import("@playwright/test").Route) => {
      if (r.request().method() !== "POST") return r.continue();
      await r.fulfill({ status: 503, json: {} });
    };
    await page.route("**/api/demo/feedback?**", route);
    await send.click();
    await expect(main.getByRole("alert")).toBeVisible();
    await expect(outcome).toHaveValue(text);
    await expect(optIn).not.toBeChecked();
    if (frames) await page.screenshot({ path: frames + "/s13-error-390.png" });
    await page.unroute("**/api/demo/feedback?**", route);
    await page.route("**/api/demo/feedback?**", async (r) => {
      if (r.request().method() !== "POST") return r.continue();
      await r.fetch();
      await r.abort("failed");
    });
    await send.click();
    await expect(
      main.getByRole("heading", { name: "Feedback saved" }),
    ).toBeFocused();
    if (frames) await page.screenshot({ path: frames + "/s13-saved-390.png" });
    const result = await (await a.api.get(endpoint)).json();
    expect(result.feedback).toMatchObject({
      useful: 5,
      trust: 4,
      outcome: text,
      publicReview: false,
    });
    const oldReplay = await a.api.post(endpoint, {
      data: { useful: 1, trust: 1, outcome: "Replay", publicReview: true },
    });
    expect((await oldReplay.json()).feedback.outcome).toBe(text);
    const foreign = await third.ctx.newPage();
    await foreign.goto(href);
    await expect(foreign.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(
      foreign.getByText("Student B Exchange", { exact: true }),
    ).toHaveCount(0);
    expect((await (await b.api.get(endpoint)).json()).feedback).toBeNull();
    await pool.query(
      `update demo_agreements set lessons=jsonb_set(lessons,'{0,confirmedAt}',to_jsonb($2::text)) where id=$1`,
      [offer.id, new Date(Date.now() - 49 * 3600000).toISOString()],
    );
    const teacher = await b.ctx.newPage();
    await teacher.goto(href);
    await expect(
      teacher
        .getByRole("main")
        .getByRole("heading", { name: "Feedback is unavailable" }),
    ).toBeVisible();
    await expect(
      teacher.getByRole("button", { name: "Send feedback" }),
    ).toHaveCount(0);
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await third.ctx.close();
  }
});

test("message retry survives a switched conversation and uses one server message and notification", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const third = await createActor(browser, baseURL, "Unrelated learner");
  const frames = process.env.SKILLSWAP_D4_COMMS_FRAMES;
  const pool = createFixturePool();
  try {
    const first = await propose(a.api, learn, "LESSON");
    const other = await propose(a.api, learn, "LESSON", 32);
    const page = await a.ctx.newPage();
    await page.goto("/demo?view=messages");
    const firstLink = page.locator("#thread-" + first.id),
      otherLink = page.locator("#thread-" + other.id);
    await expect(firstLink).toBeVisible();
    if (frames)
      for (const width of [360, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.screenshot({ path: frames + "/s14-list-" + width + ".png" });
      }
    await page.setViewportSize({ width: 390, height: 900 });
    await firstLink.click();
    const composer = page.getByRole("textbox", {
      name: "Message",
      exact: true,
    });
    const back = page.getByRole("link", {
      name: "Back to messages",
      exact: true,
    });
    const content =
      "<b>Practice exercise</b>\n" + "A new line. ".repeat(60) + "End.";
    await composer.fill(content);
    const ids: string[] = [];
    let allow!: () => void, applied!: () => void;
    const pending = new Promise<void>((resolve) => {
      allow = resolve;
    });
    const committed = new Promise<void>((resolve) => {
      applied = resolve;
    });
    await page.route("**/api/demo/messages", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      ids.push(route.request().postDataJSON().id);
      if (ids.length > 1) return route.continue();
      const answer = await route.fetch();
      expect(answer.ok()).toBe(true);
      applied();
      await pending;
      await route.abort("failed");
    });
    await page.getByRole("button", { name: "Send message" }).click();
    await committed;
    await back.click();
    await expect(firstLink).toBeFocused();
    await otherLink.click();
    await expect(composer).toHaveValue("");
    await composer.fill("Only for the second agreement");
    allow();
    await expect(composer).toHaveValue("Only for the second agreement");
    await expect(page.getByText(/Practice exercise/)).toHaveCount(0);
    await back.click();
    await otherLink.click();
    await expect(composer).toHaveValue("Only for the second agreement");
    await back.click();
    await firstLink.click();
    await expect(composer).toHaveValue(content);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(composer).toHaveValue("");
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    const messages = (
      await (await a.api.get("/api/demo/messages?exchange=" + first.id)).json()
    ).thread.messages;
    expect(messages).toHaveLength(1);
    const notices = await pool.query(
      "select count(*)::int as total from demo_notifications where agreement_id=$1 and kind='message'",
      [first.id],
    );
    expect(notices.rows[0].total).toBe(1);
    await expect(page.locator("ol p b")).toHaveCount(0);
    const recipient = await b.ctx.newPage();
    // Exercise the nonzero badge even on baselines where the unread projection returns zero.
    await recipient.route("**/api/demo/messages", async (route) => {
      const response = await route.fetch();
      const payload = (await response.json()) as {
        threads: { id: string; unread: number }[];
      };
      await route.fulfill({
        response,
        json: {
          ...payload,
          threads: payload.threads.map((item) =>
            item.id === first.id ? { ...item, unread: 1 } : item,
          ),
        },
      });
    });
    await recipient.goto("/demo?view=messages");
    await expect(
      recipient
        .locator("#thread-" + first.id)
        .getByRole("img", { name: /Unread/ }),
    ).toBeVisible();
    expect(
      (
        await (
          await a.api.get("/api/demo/messages?exchange=" + first.id)
        ).json()
      ).thread.messages[0].readAt,
    ).toBeNull();
    await recipient.unroute("**/api/demo/messages");
    await recipient.locator("#thread-" + first.id).click();
    await expect(recipient.locator("ol p").first()).toHaveText(content);
    await page.getByRole("button", { name: "Refresh messages" }).click();
    await expect(page.getByRole("img", { name: "Read" })).toBeVisible();
    await expect(
      (await third.api.get("/api/demo/messages?exchange=" + first.id)).status(),
    ).toBe(404);
    if (frames)
      for (const width of [360, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await page.screenshot({ path: frames + "/s14-chat-" + width + ".png" });
      }
    const threadUrl = "**/api/demo/messages?exchange=" + first.id;
    const refresh = page.getByRole("button", { name: "Refresh messages" });
    await page.route(
      threadUrl,
      (route) => route.fulfill({ status: 503, json: {} }),
      { times: 1 },
    );
    await refresh.click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(page.locator("ol p").first()).toHaveText(content);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(refresh).toBeEnabled();
    await page.route(
      threadUrl,
      (route) => route.fulfill({ status: 403, json: {} }),
      { times: 1 },
    );
    await refresh.click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(page.locator("ol p")).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveCount(0);
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await third.ctx.close();
  }
});

test("feedback returns to the original historical session", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  try {
    const offer = await propose(a.api, learn, "LESSON");
    await action(b.api, offer.id, { action: "accept", revision: 1 });
    const lesson = offer.lessons[0];
    await deliver(b.api, a.api, offer.id, lesson.id);
    const page = await a.ctx.newPage();
    await page.goto("/demo?view=sessions&scope=past");
    const row = page.locator("#session-" + lesson.id);
    await row.click();
    await page
      .getByRole("link", { name: "Leave feedback", exact: true })
      .click();
    await page.getByRole("link", { name: "Back to lesson room" }).click();
    await page.getByRole("link", { name: "All sessions" }).click();
    await expect(row).toBeFocused();
    expect(new URL(page.url()).searchParams.get("scope")).toBe("past");
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});
