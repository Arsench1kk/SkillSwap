import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { DemoProfileInput } from "../../src/contracts/demo-profile";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Requires isolated course-demo profile tables.",
);

test("first chapter keeps an account draft private and awards each grant once", async ({
  browser,
  request,
  baseURL,
}) => {
  if (!baseURL) throw new Error("A local demo base URL is required.");
  const endpoint = "/api/demo/onboarding";
  expect((await request.get(endpoint)).status()).toBe(401);
  const owner = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 820 },
  });
  const visitor = await browser.newContext({ baseURL });
  const name = "First Chapter Test";
  const email = `chapter-${randomUUID()}@example.test`;
  const password = "isolated-onboarding-test-only";
  const credentials = { email, password };
  const profile: DemoProfileInput = {
    displayName: name,
    city: "almaty",
    university: "",
    bio: "",
    languages: ["en"],
    teachSkills: [{ name: "Python", level: "intermediate" }],
    learnSkills: [{ name: "Figma", level: "beginner" }],
    availability: [{ day: "mon", start: "17:00", end: "18:00" }],
    visible: false,
    bannerTheme: "pearl",
  };

  try {
    await expect(
      await owner.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL },
        data: { ...credentials, name },
      }),
    ).toBeOK();
    await expect(
      await visitor.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL },
        data: {
          name: "Separate chapter account",
          email: `other-chapter-${randomUUID()}@example.test`,
          password,
        },
      }),
    ).toBeOK();

    const a = await owner.newPage();
    await a.goto("/demo");
    await expect(
      a.getByRole("heading", { name: "Let’s make it yours" }),
    ).toBeVisible();
    await expect(a.getByLabel("Your name")).toHaveValue(name);
    await expect(
      a.getByRole("navigation", { name: "Workspace navigation" }),
    ).toHaveCount(0);
    await a
      .getByRole("combobox", { name: "City", exact: true })
      .selectOption("almaty");
    await a.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(
      a.getByRole("heading", { name: "Knowledge grows together" }),
    ).toBeVisible();
    await a.reload();
    await expect(
      a.getByRole("heading", { name: "Knowledge grows together" }),
    ).toBeVisible();

    expect(await (await visitor.request.get(endpoint)).json()).toEqual({
      draft: null,
    });
    const firstDraft = await (await owner.request.get(endpoint)).json();
    expect(firstDraft.draft).toMatchObject({
      step: 1,
      profile: { displayName: name, city: "almaty" },
    });
    expect(firstDraft.draft.profile).not.toHaveProperty("password");

    await a.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(a).toHaveURL("/");
    await expect(
      await owner.request.post("/api/auth/sign-in/email", {
        headers: { origin: baseURL },
        data: credentials,
      }),
    ).toBeOK();
    await a.goto("/demo");
    await expect(
      a.getByRole("heading", { name: "Knowledge grows together" }),
    ).toBeVisible();

    const [result, repeat] = await Promise.all([
      owner.request.post(endpoint, { data: profile }),
      owner.request.post(endpoint, { data: { ...profile, displayName: name } }),
    ]);
    await expect(result).toBeOK();
    await expect(repeat).toBeOK();
    const data = await result.json();
    expect((await repeat.json()).profile.id).toBe(data.profile.id);
    expect(await (await owner.request.get(endpoint)).json()).toEqual({
      draft: null,
    });
    expect(
      (await owner.request.put(endpoint, { data: firstDraft.draft })).status(),
    ).toBe(409);

    await expect(
      await owner.request.put("/api/demo/profile", {
        data: { ...profile, bio: "My editable bio" },
      }),
    ).toBeOK();
    const stale = await owner.request.post(endpoint, { data: profile });
    expect((await stale.json()).profile.bio).toBe("My editable bio");

    const readWallet = async () =>
      (await owner.request.get("/api/demo/wallet")).json();
    for (const wallet of await Promise.all([readWallet(), readWallet()])) {
      expect(wallet.available).toBe(320);
      expect(
        wallet.history.filter(
          ({ kind }: { kind: string }) => kind === "welcome",
        ),
      ).toHaveLength(1);
      expect(
        wallet.history.filter(
          ({ kind }: { kind: string }) => kind === "profile_reward",
        ),
      ).toHaveLength(1);
    }
    await a.reload();
    await expect(
      a.getByRole("heading", { name: "Your learning goals" }),
    ).toBeVisible();
    await expect(
      a.getByRole("heading", { name: "Your journey begins" }),
    ).toHaveCount(0);
  } finally {
    await owner.close();
    await visitor.close();
  }
});

test("first chapter saves four days and publishes the same availability", async ({
  browser,
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error("A local demo base URL is required.");
  test.setTimeout(60_000);
  const name = "Availability review";
  const initial: DemoProfileInput = {
    displayName: name,
    city: "almaty",
    university: "",
    bio: "",
    languages: ["en"],
    teachSkills: [{ name: "Python", level: "intermediate" }],
    learnSkills: [{ name: "Figma", level: "beginner" }],
    availability: [
      { day: "mon", start: "17:00", end: "19:00" },
      { day: "tue", start: "17:00", end: "19:00" },
      { day: "wed", start: "17:00", end: "19:00" },
    ],
    visible: true,
  };
  await expect(
    await page.request.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL },
      data: {
        name,
        email: `availability-${randomUUID()}@example.test`,
        password: "isolated-onboarding-test-only",
      },
    }),
  ).toBeOK();
  const endpoint = "/api/demo/onboarding";
  await expect(
    await page.request.put(endpoint, { data: { step: 2, profile: initial } }),
  ).toBeOK();
  await page.goto("/demo");
  await expect(
    page.getByRole("heading", { name: "Make time for growth" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add available time", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("select").selectOption("thu");
  await dialog.getByLabel("Start time").fill("17:00");
  await dialog.getByLabel("End time").fill("19:00");
  const response = page.waitForResponse(
    (value) =>
      value.url().endsWith(endpoint) && value.request().method() === "PUT",
  );
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  expect((await response).status()).toBe(200);
  const fourth = { day: "thu", start: "17:00", end: "19:00" };
  const valid = [...initial.availability, fourth];
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Make time for growth" }),
  ).toBeVisible();
  expect(
    (await (await page.request.get(endpoint)).json()).draft.profile
      .availability,
  ).toEqual(valid);
  for (const availability of [
    ["08", "10", "12", "14"].map((hour) => ({
      day: "mon",
      start: hour + ":00",
      end: hour + ":45",
    })),
    [fourth, { day: "thu", start: "18:00", end: "19:30" }],
    [{ day: "mon", start: "18:00", end: "17:00" }],
  ]) {
    expect(
      (
        await page.request.put(endpoint, {
          data: { step: 2, profile: { ...initial, availability } },
        })
      ).status(),
    ).toBe(400);
  }
  const week = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].flatMap(
    (day) =>
      ["09", "13", "17"].map((hour) => ({
        day,
        start: hour + ":00",
        end: hour + ":45",
      })),
  );
  expect(week).toHaveLength(21);
  await expect(
    await page.request.put(endpoint, {
      data: { step: 2, profile: { ...initial, availability: week } },
    }),
  ).toBeOK();
  await expect(
    await page.request.put(endpoint, {
      data: { step: 2, profile: { ...initial, availability: valid } },
    }),
  ).toBeOK();
  await page.reload();
  await page
    .getByRole("button", { name: "Finish my profile", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your journey begins" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Explore SkillSwap" }).click();
  await expect(
    page.getByRole("heading", { name: "Your learning goals" }),
  ).toBeVisible();
  const studio = await page.context().newPage();
  await studio.setViewportSize({ width: 360, height: 820 });
  await studio.goto("/demo?view=profile&section=availability");
  await studio.getByRole("button", { name: "Thursday", exact: true }).click();
  await expect(
    studio
      .getByRole("button", { name: /Thursday 17:00–19:00/ })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  const persisted = (await (await page.request.get("/api/demo/profile")).json())
    .profile;
  expect(persisted.availability).toEqual(valid);
  expect(persisted.visible).toBe(true);
  expect(
    (await (await page.request.get("/api/demo/wallet")).json()).available,
  ).toBe(320);
  const partner = await browser.newContext({ baseURL });
  try {
    await expect(
      await partner.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL },
        data: {
          name: "Availability partner",
          email: `partner-${randomUUID()}@example.test`,
          password: "isolated-onboarding-test-only",
        },
      }),
    ).toBeOK();
    await expect(
      await partner.request.post(endpoint, {
        data: {
          ...initial,
          displayName: "Availability partner",
          teachSkills: initial.learnSkills,
          learnSkills: initial.teachSkills,
          availability: [fourth],
        },
      }),
    ).toBeOK();
    const result = await partner.request.get("/api/demo/catalog", {
      params: { profile: persisted.id },
    });
    await expect(result).toBeOK();
    expect((await result.json()).profiles).toHaveLength(1);
    const match = await partner.request.post("/api/demo/match", {
      data: {
        goal: "Practise Python",
        skill: "Python",
        partner: persisted.id,
        mode: "local",
      },
    });
    await expect(match).toBeOK();
    const selection = (await match.json()).id;
    const preview = await partner.request.get("/api/demo/offer-preview", {
      params: { partner: persisted.id, match: selection, skill: "Python" },
    });
    await expect(preview).toBeOK();
    const { slotOptions } = (await preview.json()) as { slotOptions: string[] };
    expect(slotOptions.length).toBeGreaterThan(0);
    const weekday = new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      timeZone: "Asia/Almaty",
    });
    expect(
      slotOptions.every(
        (slot) => weekday.format(new Date(slot)) === "Thursday",
      ),
    ).toBe(true);
  } finally {
    await partner.close();
  }
});
