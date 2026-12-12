import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import type { DemoProfileInput } from "../../src/contracts/demo-profile";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Requires explicitly enabled demo profile tables in an isolated test database.",
);

async function createAccount(
  request: APIRequestContext,
  origin: string,
  name: string,
) {
  const response = await request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      name,
      email: `profile-${randomUUID()}@example.test`,
      password: "isolated-demo-profile-test",
      activeRole: "learner",
    },
  });
  await expect(response).toBeOK();
}

test("an opted-in profile, search and saves persist across two browser contexts", async ({
  browser,
  baseURL,
  request,
}) => {
  if (!baseURL) throw new Error("The demo needs a local base URL.");
  const first = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  const second = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  first.setDefaultTimeout(7000);
  second.setDefaultTimeout(7000);
  const marker = randomUUID().slice(0, 8);
  const name = `Demo Student ${marker}`;
  const skill = `Data charts ${marker}`;
  try {
    await createAccount(first.request, baseURL, name);
    await createAccount(second.request, baseURL, "Second Demo Student");

    const a = await first.newPage();
    await a.goto("/demo");
    await a.getByRole("link", { name: "Set up your profile" }).click();
    await expect(
      a.getByRole("heading", { name: "Set up your profile" }),
    ).toBeVisible();
    await a.getByLabel("Display name", { exact: true }).fill(name);
    await a
      .getByRole("combobox", { name: "City", exact: true })
      .selectOption("astana");
    await a.getByRole("checkbox", { name: "English", exact: true }).check();
    await a.getByRole("button", { name: "Continue", exact: true }).click();
    await a.getByLabel("Skill to teach 1").fill(skill);
    await a.getByLabel("Skill to learn 1").fill("Figma");
    await a.getByRole("button", { name: "Continue", exact: true }).click();
    await a.getByLabel("Start time 1").fill("17:00");
    await a.getByLabel("End time 1").fill("18:00");
    await a
      .getByRole("checkbox", { name: "Show my profile in search" })
      .check();
    await a.getByRole("button", { name: "Save profile", exact: true }).click();
    await expect(
      a.getByRole("heading", { name: "Your learning goals" }),
    ).toBeVisible();
    await a.reload();
    await expect(
      a
        .getByRole("region", { name: "Your learning goals" })
        .getByRole("link", { name: "Figma", exact: true }),
    ).toBeVisible();

    const b = await second.newPage();
    await b.goto("/demo?view=explore");
    await b.getByLabel("Name or skill").fill(skill);
    await b.getByRole("button", { name: "Filters", exact: true }).click();
    await b
      .getByRole("combobox", { name: "City", exact: true })
      .selectOption("astana");
    await b.getByLabel("Skill direction").selectOption("teach");
    await b.getByRole("button", { name: "Search", exact: true }).click();
    const match = b.getByRole("listitem").filter({ hasText: name });
    await expect(match).toBeVisible();
    await match.getByText("View profile", { exact: true }).click();
    await expect(match.getByText(/Kazakhstan local time/)).toBeVisible();
    const save = match.getByRole("button", { name: `Save profile · ${name}` });
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    await b.reload();
    await b.getByRole("button", { name: "Filters", exact: true }).click();
    await b.getByRole("checkbox", { name: "Saved profiles only" }).check();
    await b.getByRole("button", { name: "Search", exact: true }).click();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    expect(
      await b.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);

    const listed = await request.get("/api/demo/catalog", {
      params: { q: skill },
    });
    await expect(listed).toBeOK();
    const visible = (await listed.json()).profiles[0];
    expect(visible.displayName).toBe(name);
    expect(visible).not.toHaveProperty("accountId");
    expect(visible).not.toHaveProperty("email");

    const { profile } = await (
      await first.request.get("/api/demo/profile")
    ).json();
    expect(profile).toMatchObject({ id: visible.id, visible: true });
    const { id, synthetic, ...details } = profile;
    expect(synthetic).toBe(false);
    const hidden = await first.request.put("/api/demo/profile", {
      data: { ...details, visible: false } satisfies DemoProfileInput,
    });
    await expect(hidden).toBeOK();
    const saved = await second.request.get("/api/demo/catalog", {
      params: { saved: "1" },
    });
    await expect(saved).toBeOK();
    expect((await saved.json()).profiles).toEqual([]);
    expect(
      (await second.request.put(`/api/demo/catalog/${id}/save`)).status(),
    ).toBe(404);
    const hiddenFromGuest = await request.get("/api/demo/catalog", {
      params: { q: skill },
    });
    expect((await hiddenFromGuest.json()).profiles).toEqual([]);

    await a.getByRole("button", { name: "More", exact: true }).click();
    await a.getByRole("link", { name: "My profile" }).click();
    await a.getByRole("link", { name: "Edit your profile" }).click();
    await expect(
      a.getByRole("heading", { name: "Edit your profile" }),
    ).toBeVisible();
    await expect(a.getByLabel("Display name", { exact: true })).toHaveValue(
      name,
    );
  } finally {
    await first.close();
    await second.close();
  }
});

test("profile endpoints deny guests and reject foreign fields and contact details", async ({
  browser,
  request,
  baseURL,
}) => {
  if (!baseURL) throw new Error("The demo needs a local base URL.");
  expect((await request.get("/api/demo/profile")).status()).toBe(401);
  expect((await request.put("/api/demo/profile", { data: {} })).status()).toBe(
    401,
  );
  expect((await request.get("/api/demo/catalog?saved=1")).status()).toBe(401);
  const context = await browser.newContext({ baseURL });
  try {
    await createAccount(context.request, baseURL, "Profile Validation Demo");
    const profile: DemoProfileInput = {
      displayName: "Validation Demo",
      city: "almaty",
      university: "",
      bio: "",
      languages: ["en"],
      teachSkills: [{ name: "Figma", level: "intermediate" }],
      learnSkills: [{ name: "Python", level: "beginner" }],
      availability: [{ day: "mon", start: "17:00", end: "18:00" }],
      visible: false,
    };
    const foreign = await context.request.put("/api/demo/profile", {
      data: { ...profile, accountId: "someone-else" },
    });
    expect(foreign.status()).toBe(400);
    const contact = await context.request.put("/api/demo/profile", {
      data: { ...profile, bio: "name@example.test" },
    });
    expect(contact.status()).toBe(400);
    const saved = await context.request.get("/api/demo/profile");
    expect((await saved.json()).profile).toBeNull();
  } finally {
    await context.close();
  }
});

test("onboarding marks required fields, shows errors beside them and keeps input across a failed save", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("The demo needs a local base URL.");
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  context.setDefaultTimeout(7000);
  const marker = randomUUID().slice(0, 8);
  const name = `Onboarding Student ${marker}`;
  const goal = `Statistics ${marker}`;
  try {
    await createAccount(context.request, baseURL, name);
    const page = await context.newPage();
    await page.goto("/demo?view=profile");
    await expect(
      page.getByRole("heading", { name: "Set up your profile" }),
    ).toBeVisible();
    await expect(page.getByText("Optional details")).toBeVisible();

    const displayName = page.getByLabel("Display name", { exact: true });
    await expect(displayName).toHaveAttribute("required", "");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(displayName).toBeFocused();
    await expect(displayName).toHaveAttribute("aria-invalid", "true");
    await expect(displayName).toHaveAccessibleDescription(
      "Enter your display name.",
    );

    await displayName.fill(name);
    await expect(displayName).not.toHaveAttribute("aria-invalid", "true");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    const english = page.getByRole("checkbox", { name: "English" });
    await expect(english).toBeFocused();
    await expect(
      page.getByRole("group", { name: "Languages" }),
    ).toHaveAccessibleDescription("Choose at least one language.");
    await english.check();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await page.getByLabel("Skill to teach 1").fill("Figma");
    await page.getByRole("button", { name: "Add a skill to teach" }).click();
    await page.getByLabel("Skill to teach 2").fill("figma ");
    await page.getByLabel("Skill to learn 1").fill(goal);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    const duplicate = page.getByLabel("Skill to teach 2");
    await expect(duplicate).toBeFocused();
    await expect(duplicate).toHaveAccessibleDescription(
      "Enter each skill only once per list.",
    );
    await page.getByRole("button", { name: "Remove 2" }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await page.getByLabel("Start time 1").fill("18:00");
    await page.getByLabel("End time 1").fill("17:00");
    await expect(
      page.getByText("After saving, Home shows your learning goals."),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    const end = page.getByLabel("End time 1");
    await expect(end).toBeFocused();
    await expect(end).toHaveAccessibleDescription(
      "Set each end time after its start time.",
    );
    await page.getByLabel("Start time 1").fill("17:00");
    await end.fill("18:00");

    let failed = false;
    await page.route("**/api/demo/profile", async (route) => {
      if (route.request().method() === "PUT" && !failed) {
        failed = true;
        await route.fulfill({ status: 503, body: "{}" });
        return;
      }
      await route.continue();
    });
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: /\S/ }),
    ).toBeVisible();
    await expect(page.getByLabel("Start time 1")).toHaveValue("17:00");
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByLabel("Display name", { exact: true })).toHaveValue(
      name,
    );
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByLabel("Skill to learn 1")).toHaveValue(goal);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();

    const goals = page.getByRole("region", { name: "Your learning goals" });
    await expect(goals.getByRole("link", { name: goal })).toBeVisible();
    await page.reload();
    await expect(goals.getByRole("link", { name: goal })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    const { profile } = await (
      await context.request.get("/api/demo/profile")
    ).json();
    expect(profile).toMatchObject({
      displayName: name,
      languages: ["en"],
      teachSkills: [{ name: "Figma" }],
      learnSkills: [{ name: goal }],
      availability: [{ day: "mon", start: "17:00", end: "18:00" }],
    });
  } finally {
    await context.close();
  }
});
