import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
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
  return { a, b, learn };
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
  const response = await api.patch(`/api/demo/exchanges/${id}`, { data });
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
      data: { action: "accept", revision: fourth.revision },
    });
    expect(rejected.status()).toBe(409);
    expect(await rejected.json()).toEqual({ error: "insufficient_coins" });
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
