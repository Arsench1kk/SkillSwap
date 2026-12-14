import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";
import type {
  DemoDecisionPreview,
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

async function pair(browser: Browser, baseURL: string, partnerDay = "mon") {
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
    day: string,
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
        availability: [{ day, start: "17:00", end: "19:00" }],
        visible: true,
      },
    });
  await expect(
    await setup(a.api, "Student A Exchange", teach, learn, "mon"),
  ).toBeOK();
  await expect(
    await setup(b.api, "Student B Exchange", learn, teach, partnerDay),
  ).toBeOK();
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

async function disputePreview(
  api: APIRequestContext,
  agreementId: string,
  decision: string,
): Promise<DemoDecisionPreview> {
  const response = await api.get(
    `/api/demo/disputes/${agreementId}?decision=${decision}`,
  );
  await expect(response).toBeOK();
  return (await response.json()).preview;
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

test("disjoint schedules explain missing shared slots and offer opt-in times", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL, "tue");
  try {
    const page = await a.ctx.newPage();
    await page.goto("/demo?view=match");
    await page
      .getByLabel("Learning goal", { exact: true })
      .fill(`I want to learn ${learn}`);
    await page.getByRole("button", { name: "Find matches" }).click();
    await page.getByRole("link", { name: "Propose exchange" }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    const query = new URL(page.url()).searchParams;
    const preview = await a.api.get("/api/demo/offer-preview?" + query);
    await expect(preview).toBeOK();
    const { candidate, suggestedSlots, slotOptions, exceptionSlotOptions } =
      await preview.json();
    expect(candidate.bookable).toBe(true);
    expect(suggestedSlots).toEqual([]);
    expect(slotOptions).toEqual([]);
    expect(exceptionSlotOptions.length).toBeGreaterThan(0);
    const evidence = process.env.SKILLSWAP_CALENDAR_EVIDENCE;
    if (evidence) {
      expect(
        (exceptionSlotOptions as string[]).every(
          (iso) => new Date(iso).toISOString() === iso,
        ),
      ).toBe(true);
      console.log(
        JSON.stringify({
          status: preview.status(),
          bookable: candidate.bookable,
          suggested: suggestedSlots.length,
          shared: slotOptions.length,
          exceptions: exceptionSlotOptions.length,
          dates: Object.fromEntries(
            Object.entries(
              (exceptionSlotOptions as string[]).reduce<Record<string, number>>(
                (counts, iso) => {
                  const date = localInput(Date.parse(iso)).slice(0, 10);
                  counts[date] = (counts[date] ?? 0) + 1;
                  return counts;
                },
                {},
              ),
            ),
          ),
        }),
      );
      const picker = page.getByRole("button", { name: /Learning lesson time/ });
      await picker.click();
      const dialog = page.getByRole("dialog");
      await dialog.locator("button[data-day]:enabled").first().click();
      await expect(
        dialog.getByText("There are no available times on this date."),
      ).toBeVisible();
      await page.screenshot({ path: `${evidence}/empty-calendar-360.png` });
      await page.keyboard.press("Escape");
      for (const width of [360, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        await page.screenshot({ path: `${evidence}/schedule-${width}.png` });
      }
    }
    await expect(
      page.getByText("You have no shared free time in the next 14 days."),
    ).toBeVisible();
    const optIn = page.getByRole("checkbox", {
      name: /Propose these times as an exception/,
    });
    await expect(optIn).not.toBeChecked();
    await optIn.check();
    await page.getByRole("button", { name: /Learning lesson time/ }).click();
    await expect(
      page
        .getByRole("dialog")
        .locator('[data-availability="available"]')
        .first(),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await optIn.uncheck();
    await expect(
      page.getByText("You have no shared free time in the next 14 days."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Previous step" }).click();
    await page.getByRole("radio", { name: "One-way lesson" }).check();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(
      page.getByRole("button", { name: /Teaching lesson time/ }),
    ).toHaveCount(0);
    await optIn.check();
    const lessonStart = (exceptionSlotOptions as string[]).find(
      (iso) => Date.parse(iso) > Date.now() + 60 * 60_000,
    )!;
    await page.getByRole("button", { name: /Learning lesson time/ }).click();
    const calendar = page.getByRole("dialog");
    const wallTime = localInput(Date.parse(lessonStart));
    const selectedDay = calendar.locator(
      `button[data-day="${wallTime.slice(0, 10)}"]`,
    );
    if (!(await selectedDay.count())) {
      await calendar.getByRole("button", { name: "Next month" }).click();
    }
    await selectedDay.click();
    await calendar
      .getByRole("button", { name: new RegExp("^" + wallTime.slice(11) + ",") })
      .click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator('[data-step="coins"]')).toHaveAttribute(
      "aria-current",
      "step",
    );

    for (const localized of [
      [
        "ru",
        "Продолжить",
        "У вас пока нет общего свободного времени на ближайшие 14 дней.",
      ],
      ["kk", "Жалғастыру", "Алдағы 14 күнде ортақ бос уақытыңыз жоқ."],
    ]) {
      const [locale, next, notice] = localized;
      await expect(
        await page.request.post("/api/locale", { data: { locale } }),
      ).toBeOK();
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await page.getByRole("button", { name: next, exact: true }).click();
      await expect(page.getByText(notice)).toBeVisible();
    }
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("two reciprocal confirmations reserve, release and award once", async ({
  browser,
  baseURL,
  request,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  try {
    const offer = await propose(a.api, learn, "SWAP");
    async function publicId(owner: APIRequestContext) {
      const ownProfile = await owner.get("/api/demo/profile");
      await expect(ownProfile).toBeOK();
      const {
        profile: { id },
      } = await ownProfile.json();
      return id as string;
    }
    async function publicAchievements(id: string) {
      const publicProfile = await request.get("/api/demo/catalog", {
        params: { profile: id },
      });
      await expect(publicProfile).toBeOK();
      const {
        profiles: [profile],
      } = await publicProfile.json();
      expect(profile).not.toHaveProperty("messageExchangeId");
      expect(profile).not.toHaveProperty("accountId");
      expect(profile).not.toHaveProperty("lessons");
      return profile.achievements;
    }
    const aId = await publicId(a.api);
    const bId = await publicId(b.api);
    const initial = {
      completedSwap: false,
      taughtSession: false,
      firstLearningSession: false,
    };
    expect(await publicAchievements(aId)).toEqual(initial);
    expect(await publicAchievements(bId)).toEqual(initial);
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
    expect(await publicAchievements(aId)).toEqual({
      ...initial,
      taughtSession: true,
    });
    expect(await publicAchievements(bId)).toEqual({
      ...initial,
      firstLearningSession: true,
    });
    await wallet(a.api, 220, 100);
    await wallet(b.api, 220, 100);
    const last = await deliver(b.api, a.api, offer.id, offer.lessons[0].id);
    expect(last.status).toBe("completed");
    const earned = {
      completedSwap: true,
      taughtSession: true,
      firstLearningSession: true,
    };
    expect(await publicAchievements(aId)).toEqual(earned);
    expect(await publicAchievements(bId)).toEqual(earned);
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
    await page.goto(`/demo?view=explore&profile=${aId}`);
    const milestones = page.getByRole("region", {
      name: "Learning milestones",
    });
    await expect(milestones.getByText("Completed an exchange")).toBeVisible();
    await expect(
      milestones.getByText("Taught a confirmed session"),
    ).toBeVisible();
    await expect(
      milestones.getByText("First learning session confirmed"),
    ).toBeVisible();
    const fit = page.getByRole("region", { name: "What you could exchange" });
    await expect(fit.getByText("You teach", { exact: true })).toBeVisible();
    await expect(fit.getByText("You learn", { exact: true })).toBeVisible();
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
  const colleague = await createActor(browser, baseURL, "Second Demo Reviewer");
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
    await pool.query(
      'insert into demo_admins (account_id) select id from "user" where email = $1',
      [colleague.email],
    );
    expect(
      (
        await a.api.get(`/api/demo/disputes/${offer.id}?decision=refund_all`)
      ).status(),
    ).toBe(403);
    expect(
      await disputePreview(admin.api, offer.id, "refund_all"),
    ).toMatchObject({
      allowed: false,
      reason: "not_allowed",
    });
    const preview = await disputePreview(
      admin.api,
      offer.id,
      resolution.decision,
    );
    expect(preview).toMatchObject({
      allowed: true,
      parties: [
        {
          side: "initiator",
          reserved: 100,
          returned: 100,
          transfer: 100,
          bonus: 0,
        },
        {
          side: "partner",
          reserved: 100,
          returned: 0,
          transfer: -100,
          bonus: 0,
        },
      ],
    });
    expect(preview.token).toBeTruthy();
    expect(
      (
        await admin.api.patch(`/api/demo/disputes/${offer.id}`, {
          data: { ...resolution, previewToken: "0".repeat(64) },
        })
      ).status(),
    ).toBe(409);
    await wallet(a.api, 220, 100);
    await wallet(b.api, 220, 100);

    const first = await admin.api.patch(`/api/demo/disputes/${offer.id}`, {
      data: { ...resolution, previewToken: preview.token },
    });
    await expect(first).toBeOK();
    const repeat = await admin.api.patch(`/api/demo/disputes/${offer.id}`, {
      data: { ...resolution, previewToken: preview.token },
    });
    await expect(repeat).toBeOK();
    const { dispute: resolved } = await repeat.json();
    expect(resolved).toMatchObject({
      status: "resolved",
      reviewer: "Demo Dispute Reviewer",
    });
    const queue = await admin.api.get("/api/demo/disputes");
    await expect(queue).toBeOK();
    expect((await queue.json()).disputes).toContainEqual(
      expect.objectContaining({
        id: offer.id,
        reviewer: resolved.reviewer,
        resolvedAt: resolved.resolvedAt,
      }),
    );
    await wallet(a.api, 420, 0);
    await wallet(b.api, 220, 0);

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
    const secondPreview = await disputePreview(
      admin.api,
      symmetric.id,
      "partner_fulfilled",
    );
    const reviewPath = `/api/demo/disputes/${symmetric.id}`;
    const secondResolution = {
      ...resolution,
      decision: "partner_fulfilled",
      previewToken: secondPreview.token,
    };
    const competing = await Promise.all([
      admin.api.patch(reviewPath, { data: secondResolution }),
      colleague.api.patch(reviewPath, {
        data: {
          ...secondResolution,
          note: "One reciprocal lesson has confirmed delivery.",
        },
      }),
    ]);
    expect(competing.map((response) => response.status()).sort()).toEqual([
      200, 409,
    ]);
    await wallet(a.api, 320, 0);
    await wallet(b.api, 320, 0);
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await admin.ctx.close();
    await colleague.ctx.close();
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
    await action(b.api, offer.id, {
      action: "accept",
      revision: offer.revision,
    });
    const aPage = await a.ctx.newPage();
    await aPage.goto(`/demo?view=messages&exchange=${offer.id}`);
    await aPage
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Can we cover the first exercise?");
    await aPage
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await expect(
      aPage
        .getByRole("log", { name: "Message history" })
        .getByText("Can we cover the first exercise?", { exact: true }),
    ).toBeVisible();

    const bPage = await b.ctx.newPage();
    await bPage.goto("/demo?view=notifications");
    await expect(bPage.getByText("New message", { exact: true })).toBeVisible();
    await bPage
      .getByRole("link", { name: "Open message", exact: true })
      .click();
    await expect(
      bPage
        .getByRole("log", { name: "Message history" })
        .getByText("Can we cover the first exercise?", { exact: true }),
    ).toBeVisible();
    await bPage.reload();
    await expect(
      bPage
        .getByRole("log", { name: "Message history" })
        .getByText("Can we cover the first exercise?", { exact: true }),
    ).toBeVisible();
    expect(
      (await other.api.get(`/api/demo/messages?exchange=${offer.id}`)).status(),
    ).toBe(404);
    const senderThread = await a.api.get(
      `/api/demo/messages?exchange=${offer.id}`,
    );
    expect((await senderThread.json()).thread.messages[0].readAt).toBeTruthy();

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
  test.setTimeout(90_000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn, teach } = await pair(browser, baseURL);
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
    await first.getByRole("link", { name: "Propose exchange" }).click();
    await first.getByRole("button", { name: "Continue", exact: true }).click();
    const learning = first.getByRole("button", {
      name: /Learning lesson time.+Choose date/,
    });
    const teaching = first.getByRole("button", {
      name: /Teaching lesson time.+Choose date/,
    });
    const dialog = first.getByRole("dialog");
    await learning.click();
    await expect(dialog).toBeVisible();
    const dates = dialog.locator("button[data-day]:enabled");
    await expect(dates.first()).toHaveAttribute("aria-current", "date");
    if ((await dates.count()) > 1) {
      await dates.first().focus();
      await first.keyboard.press("ArrowRight");
      await expect(dates.nth(1)).toBeFocused();
    }
    await expect(dialog.getByText("Dates with available time")).toBeVisible();
    const noTimeDate = dialog
      .locator('[data-availability="unavailable"]')
      .first();
    if (!(await noTimeDate.count())) {
      await dialog.getByRole("button", { name: "Next month" }).click();
    }
    await noTimeDate.click();
    await expect(
      dialog.getByText("There are no available times on this date."),
    ).toBeVisible();
    await first.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(learning).toBeFocused();

    const openings = await first.request.get("/api/demo/offer-preview", {
      params: Object.fromEntries(new URL(first.url()).searchParams.entries()),
    });
    const { suggestedSlots, exceptionSlotOptions } =
      (await openings.json()) as {
        suggestedSlots: string[];
        exceptionSlotOptions: string[];
      };

    async function chooseSlot(
      trigger: typeof learning,
      iso: string,
      evidenceName?: string,
    ) {
      const local = localInput(Date.parse(iso));
      await trigger.click();
      const day = dialog.locator(`button[data-day="${local.slice(0, 10)}"]`);
      if (!(await day.count())) {
        const shown = await dialog
          .locator("button[data-day]")
          .first()
          .getAttribute("data-day");
        await dialog
          .getByRole("button", {
            name: local > (shown ?? "") ? "Next month" : "Previous month",
          })
          .click();
      }
      await expect(day).toHaveAttribute("data-availability", "available");
      await day.click();
      const time = dialog.getByRole("button", {
        name: new RegExp("^" + local.slice(11) + ","),
      });
      await expect(time).toBeEnabled();
      if (evidence && evidenceName) {
        for (const width of [360, 390, 1440]) {
          await first.setViewportSize({ width, height: 900 });
          expect(
            await first.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
          await first.screenshot({
            path: `${evidence}/${evidenceName}-${width}.png`,
          });
        }
        await first.setViewportSize({ width: 360, height: 850 });
      }
      await time.click();
      await expect(dialog).toBeHidden();
      await expect(trigger.locator("time")).toHaveAttribute("datetime", iso);
    }

    const next = first.getByRole("button", { name: "Continue", exact: true });
    await next.click();
    await expect(learning).toBeFocused();
    await expect(learning).toHaveAttribute("data-invalid", "true");

    const secondStart = (start: string) =>
      new Date(Date.parse(start) + 45 * 60_000).toISOString();
    const sharedFirst = suggestedSlots.find((slot) =>
      suggestedSlots.includes(secondStart(slot)),
    );
    expect(sharedFirst).toBeDefined();
    const sharedSecond = secondStart(sharedFirst!);
    await chooseSlot(learning, sharedFirst!, "part-i-open-calendar");
    await next.click();
    await expect(teaching).toBeFocused();
    await expect(teaching).toHaveAttribute("data-invalid", "true");
    await teaching.click();
    const learningDate = localInput(Date.parse(sharedFirst!));
    const sameDay = dialog.locator(
      `button[data-day="${learningDate.slice(0, 10)}"]`,
    );
    if (!(await sameDay.count())) {
      await dialog.getByRole("button", { name: "Next month" }).click();
    }
    await sameDay.click();
    await expect(
      dialog.getByRole("button", {
        name: new RegExp("^" + learningDate.slice(11) + ","),
      }),
    ).toHaveCount(0);
    await first.keyboard.press("Escape");
    await chooseSlot(teaching, sharedSecond);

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
          availability: [
            {
              day: "mon",
              start: learningDate.slice(11),
              end: localInput(Date.parse(sharedSecond)).slice(11),
            },
          ],
          visible: true,
        },
      }),
    ).toBeOK();
    await next.click();
    await expect(
      first.getByText(
        "Availability has changed. Choose a new time for the highlighted lesson.",
      ),
    ).toBeVisible();
    await expect(learning.locator("time")).toHaveAttribute(
      "datetime",
      sharedFirst!,
    );
    await expect(teaching.locator("time")).toHaveCount(0);
    await expect(teaching).toBeFocused();
    await expect(teaching).toHaveAttribute("data-invalid", "true");
    await first
      .getByRole("checkbox", { name: /Propose these times as an exception/ })
      .check();
    const later = Date.now() + 25 * 3_600_000;
    const firstException = exceptionSlotOptions.find(
      (slot) => Date.parse(slot) >= later,
    )!;
    const secondException = exceptionSlotOptions.find(
      (slot) => Date.parse(slot) >= Date.parse(firstException) + 3_600_000,
    )!;
    await chooseSlot(learning, firstException);
    await chooseSlot(teaching, secondException);
    await expect(learning.locator("time")).toHaveAttribute(
      "datetime",
      firstException,
    );
    await expect(teaching.locator("time")).toHaveAttribute(
      "datetime",
      secondException,
    );
    await first.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(first.locator('[data-step="coins"]')).toHaveAttribute(
      "aria-current",
      "step",
    );
    await first.getByRole("button", { name: "Continue", exact: true }).click();
    await first.getByRole("button", { name: "Send offer" }).click();
    await expect(
      first.getByRole("heading", { name: "Exchange details" }),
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
    for (const [index, lesson] of agreement.lessons.entries()) {
      const teacher = lesson.role === "teach" ? first : second;
      const learner = lesson.role === "teach" ? second : first;
      const room = `/demo?view=room&exchange=${agreementId}&lesson=${lesson.id}`;
      await teacher.goto(room);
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
        await teacher
          .getByRole("button", { name: "Build a lesson plan" })
          .click();
        await expect(
          teacher.getByText("Local matching", { exact: true }),
        ).toBeVisible();
        await expect(
          teacher.getByRole("heading", { name: "Agree on the task" }),
        ).toBeVisible();
        const edit = {
          exchange: agreementId,
          lesson: lesson.id,
          focus: "Build and check one working example",
          steps: [
            "Review the example",
            "Try a variation",
            "Explain the result",
          ],
          outcome: "A completed practice example",
        };
        const unauthorized = await learner.request.put("/api/demo/learning", {
          data: edit,
        });
        expect(unauthorized.status()).toBe(404);
        await teacher.getByRole("button", { name: "Edit stage" }).click();
        await teacher
          .getByLabel("Stage objective", { exact: true })
          .fill(edit.focus);
        await teacher
          .getByLabel("Expected result", { exact: true })
          .fill(edit.outcome);
        await teacher
          .getByRole("button", { name: "Save stage", exact: true })
          .click();
        await expect(
          teacher.getByText(edit.focus, { exact: true }),
        ).toBeVisible();
        await teacher
          .getByRole("button", { name: "Mark stage complete" })
          .click();
        await expect(
          teacher.getByText("1 of 5 completed", { exact: true }),
        ).toBeVisible();
        await teacher
          .getByRole("button", { name: "Next stage", exact: true })
          .click();
        await expect(
          teacher.getByRole("heading", { name: "Study a worked example" }),
        ).toBeVisible();
        await teacher.reload();
        await expect(
          teacher.getByText(edit.focus, { exact: true }),
        ).toBeVisible();
        await expect(
          teacher.getByText("1 of 5 completed", { exact: true }),
        ).toBeVisible();
        if (evidence)
          await teacher.screenshot({
            path: `${evidence}/lesson-plan-360.png`,
            fullPage: true,
          });
      }
      await teacher.getByRole("button", { name: "Start demo lesson" }).click();
      await teacher
        .getByRole("button", { name: "Mark lesson delivered" })
        .click();
      await expect(
        teacher.getByRole("button", { name: "Mark lesson delivered" }),
      ).toHaveCount(0);
      await learner.goto(room);
      await learner.getByRole("button", { name: "Confirm lesson" }).click();
      await expect(
        learner.getByRole("link", { name: "Leave feedback" }),
      ).toBeVisible();
      if (index === 0) {
        await wallet(a.api, 220, 100);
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
    await expect(first.getByRole("button", { name: "Past" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("Home follows a student's real exchange from first visit to completion", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const newcomer = await createActor(browser, baseURL, "New Demo Student");
  const { a, b, learn } = await pair(browser, baseURL);
  const output = process.env.SKILLSWAP_DEMO_SCREENSHOTS;

  async function shows(page: Page, state: string) {
    await page.goto("/demo");
    await expect(page.locator(`[data-home-state="${state}"]`)).toBeVisible();
    if (output) {
      for (const width of [1440, 390]) {
        await page.setViewportSize({
          width,
          height: width === 1440 ? 960 : 844,
        });
        await page.screenshot({
          path: `${output}/p02-home-${state}-${width}.png`,
        });
      }
    }
  }

  try {
    const newHome = await newcomer.ctx.newPage();
    await newHome.goto("/demo");
    await expect(
      newHome.getByRole("heading", { name: "Let’s make it yours" }),
    ).toBeVisible();
    await expect(
      newHome.getByRole("navigation", { name: "Workspace navigation" }),
    ).toHaveCount(0);
    await expect(
      await newcomer.api.post("/api/demo/onboarding", {
        data: {
          displayName: "New Demo Student",
          city: "almaty",
          languages: ["en"],
          university: "",
          bio: "",
          teachSkills: [{ name: "Python", level: "intermediate" }],
          learnSkills: [{ name: "Figma", level: "beginner" }],
          availability: [{ day: "mon", start: "17:00", end: "18:00" }],
          visible: false,
        },
      }),
    ).toBeOK();
    await shows(newHome, "idle");

    const home = await a.ctx.newPage();
    await shows(home, "idle");
    await expect(
      home.getByRole("main").getByRole("link", { name: "Find matches" }),
    ).toBeVisible();

    const proposed = await propose(a.api, learn, "SWAP");
    await action(b.api, proposed.id, {
      action: "accept",
      revision: proposed.revision,
    });
    await shows(home, "upcoming");
    await wallet(a.api, 220, 100);

    const [learning, teaching] = proposed.lessons;
    await deliver(b.api, a.api, proposed.id, learning.id);
    await shows(home, "active");
    await wallet(a.api, 220, 100);

    await deliver(a.api, b.api, proposed.id, teaching.id);
    await shows(home, "completed");
    await wallet(a.api, 330, 0);
    await expect(
      home.getByRole("region", { name: "Learning progress" }),
    ).toBeVisible();
  } finally {
    await newcomer.ctx.close();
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
          previewToken: (
            await disputePreview(admin.api, noShow.id, "refund_all")
          ).token,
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

test("course routes fit desktop, tablet and mobile and keep locale and keyboard navigation", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const admin = await createActor(browser, baseURL, "Responsive Demo Admin");
  const pool = createFixturePool();
  const evidence = process.env.SKILLSWAP_DEMO_SCREENSHOTS;
  try {
    await pool.query(
      'insert into demo_admins (account_id) select id from "user" where email = $1',
      [admin.email],
    );
    const aPage = await a.ctx.newPage();
    const reviewer = await admin.ctx.newPage();
    const errors: string[] = [];
    for (const page of [aPage, reviewer])
      page.on("pageerror", (error) => errors.push(error.message));
    for (const width of [1440, 768, 390, 360]) {
      await aPage.setViewportSize({ width, height: 860 });
      await reviewer.setViewportSize({ width, height: 860 });
      for (const [page, path, title, name] of [
        [aPage, "/", "Teach what you know. Learn what you need.", "landing"],
        [aPage, "/demo?view=explore", "Explore skills", "explore"],
        [aPage, "/demo?view=match", "SkillSwap AI", "matching"],
        [aPage, "/demo?view=rewards", "SkillSwap Journey", "rewards"],
        [reviewer, "/demo?view=analytics", "Product analytics", "analytics"],
      ] as const) {
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: title }),
        ).toBeVisible();
        const metrics = await page.evaluate(() => ({
          viewport: innerWidth,
          scroll: document.documentElement.scrollWidth,
        }));
        expect(metrics.scroll).toBeLessThanOrEqual(metrics.viewport);
        if (evidence && width === 1440) {
          if (name === "analytics")
            await expect(
              page.getByText(/Synthetic demonstration data/),
            ).toBeVisible();
          await page.screenshot({ path: `${evidence}/${name}-1440.png` });
        }
      }
    }
    const catalogEndpoint = /\/api\/demo\/catalog(?:\?|$)/;
    await aPage.route(catalogEndpoint, (route) =>
      route.fulfill({ status: 503, json: {} }),
    );
    await aPage.goto("/demo?view=explore");
    await expect(
      aPage.getByText("Could not load profiles.", { exact: true }),
    ).toBeVisible();
    await aPage.unroute(catalogEndpoint);
    await aPage.getByRole("button", { name: "Try again" }).click();
    const partner = aPage
      .getByRole("listitem")
      .filter({ hasText: learn })
      .getByRole("heading", { name: "Student B Exchange", exact: true });
    await expect(partner).toBeVisible();
    const navigation = aPage.getByRole("navigation", {
      name: "Workspace navigation",
    });
    const more = navigation.getByRole("button", { name: "More", exact: true });
    await more.focus();
    await aPage.keyboard.press("Enter");
    await expect(aPage.getByRole("dialog", { name: "More" })).toBeVisible();
    await aPage.keyboard.press("Escape");
    await expect(aPage.getByRole("dialog", { name: "More" })).toBeHidden();
    await expect(more).toBeFocused();
    await expect(
      navigation.getByRole("link", { name: "Sessions", exact: true }),
    ).toBeVisible();
    await aPage.getByRole("searchbox", { name: "Name or skill" }).fill(learn);
    await aPage.getByRole("button", { name: "Filters", exact: true }).click();
    await aPage
      .getByRole("combobox", { name: "Skill category" })
      .selectOption("design");
    await aPage
      .getByRole("combobox", { name: "Available on" })
      .selectOption("mon");
    await aPage.getByRole("checkbox", { name: "Mutual matches only" }).check();
    await aPage.getByRole("button", { name: "Search", exact: true }).focus();
    await aPage.keyboard.press("Enter");
    await expect(
      aPage.getByRole("heading", { name: "Student B Exchange" }),
    ).toBeVisible();
    const account = aPage
      .getByRole("banner")
      .getByRole("button", { name: "Your account" });
    await account.click();
    await expect(aPage.locator('button[name="locale"]')).toHaveCount(0);
    await aPage.getByRole("link", { name: "Settings", exact: true }).click();
    await aPage.getByRole("link", { name: "Language", exact: true }).click();
    await aPage.getByRole("button", { name: "Русский", exact: true }).click();
    await expect(aPage.getByRole("status")).toHaveText("Язык сохранён");
    await aPage.goto("/demo?view=explore");
    await expect(
      aPage.getByRole("heading", { level: 1, name: "Найти навыки" }),
    ).toBeVisible();
    await aPage.goto("/demo?view=settings&section=language");
    await aPage.getByRole("button", { name: "Қазақша", exact: true }).click();
    await expect(aPage.getByRole("status")).toHaveText("Тіл сақталды");
    await aPage.goto("/demo?view=explore");
    await aPage.reload();
    await expect(aPage.locator("html")).toHaveAttribute("lang", "kk");
    await expect(
      aPage.getByRole("heading", { level: 1, name: "Дағдыларды іздеу" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await pool.end();
    await a.ctx.close();
    await b.ctx.close();
    await admin.ctx.close();
  }
});

test("message consent applies to direct links and new proposals", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  const stranger = await createActor(browser, baseURL, "Unrelated reader");
  const endpoint = "/api/demo/messages";
  try {
    const profile = await b.api.get("/api/demo/profile");
    const { id: partner } = (await profile.json()).profile;
    await expect(
      await b.api.patch("/api/demo/message-preferences", {
        data: { privacy: "partners" },
      }),
    ).toBeOK();
    const offer = await propose(a.api, learn, "LESSON");
    const message = { id: randomUUID(), body: "Could we compare our notes?" };
    expect(
      (
        await a.api.post(endpoint, {
          data: { ...message, exchangeId: offer.id },
        })
      ).status(),
    ).toBe(403);
    await expect(
      await b.api.patch("/api/demo/message-preferences", {
        data: { privacy: "requests" },
      }),
    ).toBeOK();
    const request = await a.api.post(endpoint, {
      data: { ...message, partner },
    });
    await expect(request).toBeOK();
    const { threadId } = await request.json();
    expect(
      (
        await stranger.api.get(endpoint, { params: { thread: threadId } })
      ).status(),
    ).toBe(404);
    const pending = await b.api.get(endpoint, { params: { thread: threadId } });
    expect((await pending.json()).threads).toContainEqual(
      expect.objectContaining({ id: threadId, state: "pending", unread: 1 }),
    );
    const reply = () =>
      a.api.post(endpoint, {
        data: { threadId, id: randomUUID(), body: "Comparing both exercises." },
      });
    expect((await reply()).status()).toBe(403);
    await expect(
      await b.api.patch(endpoint, { data: { threadId, action: "accept" } }),
    ).toBeOK();
    await expect(await reply()).toBeOK();
    await expect(
      await b.api.patch(endpoint, { data: { threadId, action: "block" } }),
    ).toBeOK();
    expect((await reply()).status()).toBe(403);
    await expect(
      await b.api.patch(endpoint, { data: { threadId, action: "unblock" } }),
    ).toBeOK();
    await expect(await reply()).toBeOK();
  } finally {
    await Promise.all([a.ctx.close(), b.ctx.close(), stranger.ctx.close()]);
  }
});

test("mobile Messages keeps older messages in place while new replies arrive", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b } = await pair(browser, baseURL);
  try {
    const profileResponse = await b.api.get("/api/demo/profile");
    await expect(profileResponse).toBeOK();
    const { profile } = await profileResponse.json();
    const page = await a.ctx.newPage();
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/demo?view=messages&partner=${profile.id}`);
    const composer = page.getByRole("textbox", {
      name: "Message",
      exact: true,
    });
    await page
      .getByRole("button", { name: "Would you like to discuss a skill swap?" })
      .click();
    await expect(composer).toHaveValue(
      "Would you like to discuss a skill swap?",
    );
    await page
      .getByRole("button", { name: "Send request", exact: true })
      .click();
    await expect(page).toHaveURL(/thread=/);
    const threadId = new URL(page.url()).searchParams.get("thread");
    expect(threadId).toBeTruthy();
    await expect(
      await b.api.patch("/api/demo/messages", {
        data: { threadId, action: "accept" },
      }),
    ).toBeOK();
    const send = (body: string) =>
      b.api.post("/api/demo/messages", {
        data: { threadId, id: randomUUID(), body },
      });

    const exercise = "Review the spacing before changing the settings layout.";
    for (let index = 0; index < 12; index += 1) {
      await expect(
        await send(`Practice message ${index + 1}. ${exercise.repeat(4)}`),
      ).toBeOK();
    }

    const log = page.getByRole("log", { name: "Message history" });
    await expect(log.getByText(/^Practice message 12/)).toBeInViewport();
    const scroll = log.locator("..");
    await scroll.hover();
    await page.mouse.wheel(0, -4000);
    await expect(log.getByText(/^Practice message 1\./)).toBeInViewport();
    await expect(
      await send("New reply while you read older messages."),
    ).toBeOK();
    await expect(
      log.getByText("New reply while you read older messages."),
    ).toBeAttached();
    await expect(log.getByText(/^Practice message 1\./)).toBeInViewport();

    await page.getByRole("button", { name: "Latest messages" }).click();
    await expect(
      log.getByText("New reply while you read older messages."),
    ).toBeInViewport();
    await page.setViewportSize({ width: 390, height: 660 });
    await expect(composer).toBeInViewport();
    await page.reload();
    await expect(
      log.getByText("New reply while you read older messages."),
    ).toBeInViewport();
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});

test("a hidden initiator gets a profile action instead of an empty schedule", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const { a, b, learn } = await pair(browser, baseURL);
  try {
    const match = await a.api.post("/api/demo/match", {
      data: { goal: `Learn ${learn}`, skill: learn },
    });
    await expect(match).toBeOK();
    const result = await match.json();
    const selection = {
      partner: result.candidates[0].id,
      match: result.id,
      skill: learn,
    };
    const query = new URLSearchParams(selection);
    const initial = await a.api.get("/api/demo/offer-preview?" + query);
    await expect(initial).toBeOK();
    const { slotOptions } = await initial.json();
    expect(slotOptions.length).toBeGreaterThan(0);

    const profileResponse = await a.api.get("/api/demo/profile");
    await expect(profileResponse).toBeOK();
    const { profile } = await profileResponse.json();
    const visibility = (visible: boolean) =>
      a.api.put("/api/demo/profile", {
        data: {
          displayName: profile.displayName,
          city: profile.city,
          languages: profile.languages,
          university: profile.university,
          bio: profile.bio,
          teachSkills: profile.teachSkills,
          learnSkills: profile.learnSkills,
          availability: profile.availability,
          visible,
        },
      });

    await expect(await visibility(false)).toBeOK();
    const preview = await a.api.get("/api/demo/offer-preview?" + query);
    expect(preview.status()).toBe(409);
    expect(await preview.json()).toEqual({ error: "initiator_profile_hidden" });
    const blocked = await a.api.post("/api/demo/exchanges", {
      data: {
        ...selection,
        id: randomUUID(),
        kind: "LESSON",
        goal: "Practice the essentials together.",
        slots: [slotOptions[0]],
        allowOutsideAvailability: true,
      },
    });
    expect(blocked.status()).toBe(409);
    expect(await blocked.json()).toEqual({ error: "initiator_profile_hidden" });

    const page = await a.ctx.newPage();
    await page.goto("/demo?view=offer&" + query);
    await expect(
      page.getByRole("alert").filter({ hasText: "Your profile is hidden." }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Edit profile" }),
    ).toHaveAttribute("href", "/demo?view=profile&section=availability");
    await expect(
      page.getByRole("button", { name: "Continue", exact: true }),
    ).toHaveCount(0);

    await expect(await visibility(true)).toBeOK();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Continue", exact: true }),
    ).toBeVisible();
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
});
