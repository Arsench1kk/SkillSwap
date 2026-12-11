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
    await expect(
      a.getByRole("heading", { name: "Let’s make it yours" }),
    ).toBeVisible();
    await expect(a.getByLabel("Your name", { exact: true })).toHaveValue(name);
    await a
      .getByRole("combobox", { name: "City", exact: true })
      .selectOption("astana");
    await a.getByRole("button", { name: "Continue", exact: true }).click();
    await a.getByRole("button", { name: "Add a skill to teach" }).click();
    const skillPicker = a.getByRole("dialog", { name: "Add a skill to teach" });
    await skillPicker.getByRole("searchbox").fill(skill);
    await skillPicker.getByRole("button", { name: skill, exact: true }).click();
    await skillPicker.getByRole("button", { name: "Done" }).click();
    await a.getByRole("button", { name: "Add a learning goal" }).click();
    const learningPicker = a.getByRole("dialog", {
      name: "Add a learning goal",
    });
    await learningPicker
      .getByRole("button", { name: "Figma", exact: true })
      .click();
    await learningPicker.getByRole("button", { name: "Done" }).click();
    await a.getByRole("button", { name: "Continue", exact: true }).click();
    await a
      .getByRole("button", { name: "Add available time", exact: true })
      .click();
    const time = a.getByRole("dialog", { name: "Add available time" });
    await time.getByLabel("Start time").fill("17:00");
    await time.getByLabel("End time").fill("18:00");
    await time.getByRole("button", { name: "Done" }).click();
    await a
      .getByRole("checkbox", {
        name: "Show my profile in the catalog and matching",
      })
      .check();
    await a.getByRole("button", { name: "Finish my profile" }).click();
    await expect(
      a.getByRole("heading", { name: "Your journey begins" }),
    ).toBeVisible();
    await a.getByRole("button", { name: "Explore SkillSwap" }).click();

    await a.goto("/demo?view=profile&section=portfolio");
    await a.getByRole("button", { name: "Add project" }).click();
    await a.getByLabel("Project name").fill("Chart study");
    await a
      .getByLabel("Short description (optional)")
      .fill("A comparison of chart layouts.");
    await a.getByLabel("Related profile skill").selectOption({ label: skill });
    await a
      .getByLabel("HTTPS project link")
      .fill("https://example.test/chart-study");
    await a.getByRole("button", { name: "Save profile", exact: true }).click();
    await expect(a.getByRole("heading", { name, exact: true })).toBeVisible();
    await a.goto("/demo");

    const readerProfile: DemoProfileInput = {
      displayName: "Second Demo Student",
      city: "almaty",
      university: "",
      bio: "",
      languages: ["en"],
      teachSkills: [{ name: "SQL", level: "intermediate" }],
      learnSkills: [{ name: "Figma", level: "beginner" }],
      availability: [{ day: "mon", start: "19:00", end: "20:00" }],
      visible: false,
    };
    await expect(
      await second.request.put("/api/demo/profile", { data: readerProfile }),
    ).toBeOK();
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
    await expect(b).toHaveURL(/city=astana/);
    await match
      .getByRole("link", { name: "View profile", exact: true })
      .click();
    await expect(b.getByRole("heading", { name, level: 1 })).toBeVisible();
    await expect(b.getByText(/Kazakhstan local time/)).toBeVisible();
    const projects = b.getByRole("region", { name: "Projects" });
    await expect(
      projects.getByRole("heading", { name: "Chart study" }),
    ).toBeVisible();
    await expect(
      projects.getByText("A comparison of chart layouts."),
    ).toBeVisible();
    await expect(projects.getByText(skill, { exact: true })).toBeVisible();
    await expect(
      projects.getByRole("link", { name: "Open project · Chart study" }),
    ).toHaveAttribute("href", "https://example.test/chart-study");
    await expect(b.getByText("No confirmed milestones yet.")).toBeVisible();
    const evidence = process.env.SKILLSWAP_DEMO_SCREENSHOTS;
    if (evidence) {
      for (const width of [1440, 390]) {
        await b.setViewportSize({ width, height: 860 });
        await b.screenshot({ path: `${evidence}/p03-profile-${width}.png` });
      }
      await b.setViewportSize({ width: 360, height: 860 });
    }
    const save = b.getByRole("button", { name: `Save profile · ${name}` });
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    await b.reload();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    await b.goBack();
    await expect(b).toHaveURL(/city=astana/);
    await expect(
      b.getByRole("searchbox", { name: "Name or skill" }),
    ).toHaveValue(skill);
    await expect(
      b.getByRole("combobox", { name: "City", exact: true }),
    ).toHaveValue("astana");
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
    expect(profile).toMatchObject({
      id: visible.id,
      visible: true,
      portfolio: [
        {
          title: "Chart study",
          description: "A comparison of chart layouts.",
          skill,
          url: "https://example.test/chart-study",
        },
      ],
    });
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
      a.getByRole("heading", { name: "Profile Studio" }),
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
    const invalidPortfolio = await context.request.put("/api/demo/profile", {
      data: { ...profile, portfolio: [{ title: "Project", url: "not a URL" }] },
    });
    expect(invalidPortfolio.status()).toBe(400);
    const project = { title: "Project", url: "https://example.test/project" };
    const unrelatedSkill = await context.request.put("/api/demo/profile", {
      data: { ...profile, portfolio: [{ ...project, skill: "Swift" }] },
    });
    expect(unrelatedSkill.status()).toBe(400);
    const privateProject = await context.request.put("/api/demo/profile", {
      data: {
        ...profile,
        portfolio: [{ ...project, description: "Email name@example.test" }],
      },
    });
    expect(privateProject.status()).toBe(400);
    const saved = await context.request.get("/api/demo/profile");
    expect((await saved.json()).profile).toBeNull();
  } finally {
    await context.close();
  }
});
