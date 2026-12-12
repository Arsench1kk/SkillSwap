import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import type { DemoProfileInput } from "../../src/contracts/demo-profile";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Isolated demo database required.",
);

async function demoAccount(request: APIRequestContext, origin: string) {
  const signedUp = await request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      name: "Synthetic Match Student",
      email: `match-wallet-${randomUUID()}@example.test`,
      password: "isolated-match-wallet-test",
      activeRole: "learner",
    },
  });
  await expect(signedUp).toBeOK();
}

const profile: DemoProfileInput = {
  displayName: "Synthetic Match Student",
  city: "almaty",
  university: "",
  bio: "",
  languages: ["en"],
  teachSkills: [{ name: "Python", level: "intermediate" }],
  learnSkills: [{ name: "Figma", level: "beginner" }],
  availability: [{ day: "mon", start: "17:30", end: "18:30" }],
  visible: false,
};

test("local matching grounds reciprocal and one-way drafts in the catalog", async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  await demoAccount(page.request, baseURL);
  await expect(
    await page.request.put("/api/demo/profile", { data: profile }),
  ).toBeOK();
  const partnerContext = await page
    .context()
    .browser()!
    .newContext({ baseURL });
  try {
    await demoAccount(partnerContext.request, baseURL);
    await expect(
      await partnerContext.request.put("/api/demo/profile", {
        data: {
          ...profile,
          displayName: "Bookable Figma Partner",
          teachSkills: [{ name: "Figma", level: "advanced" }],
          learnSkills: [{ name: "Python", level: "beginner" }],
          visible: true,
        },
      }),
    ).toBeOK();
  } finally {
    await partnerContext.close();
  }
  await page.setViewportSize({ width: 360, height: 850 });
  await page.goto("/demo");
  await page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("link", { name: "Explore", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Explore skills" }),
  ).toBeVisible();
  const evidence = process.env.SKILLSWAP_DEMO_SCREENSHOTS;
  if (evidence) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 860 });
      await expect(
        page.getByRole("heading", { name: "Aisha Demo", exact: true }),
      ).toBeVisible();
      await page.screenshot({ path: `${evidence}/p03-explore-${width}.png` });
    }
    await page.setViewportSize({ width: 360, height: 850 });
  }
  await page
    .getByRole("main")
    .getByRole("link", { name: "AI Match", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "SkillSwap AI" }),
  ).toBeVisible();
  await page
    .getByLabel("Learning goal", { exact: true })
    .fill("I can teach Python and want to learn Figma");
  await page.getByRole("button", { name: "Find matches" }).click();
  await expect(page.getByRole("heading", { name: "Aisha Demo" })).toBeVisible();
  await expect(
    page.getByText("Local matching", { exact: true }).first(),
  ).toBeVisible();
  const partnerCard = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: "Bookable Figma Partner" }),
  });
  await partnerCard.getByRole("link", { name: "View profile" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Bookable Figma Partner" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Aisha Demo" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Propose exchange" }).click();
  await expect(
    page.getByRole("heading", { name: "Offer draft" }),
  ).toBeVisible();
  await expect(
    page.getByText("Bookable Figma Partner", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Bookable Figma Partner", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  const lesson = await page.request.post("/api/demo/match", {
    data: {
      goal: "I can teach Figma and want to learn SQL",
    },
  });
  await expect(lesson).toBeOK();
  const result = await lesson.json();
  expect(result.interpretedSkill).toBe("SQL");
  expect(result.mode).toBe("local");
  expect(result.candidates).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: "Daniyar Demo",
        kind: "LESSON",
        teach: null,
        learn: "SQL",
      }),
    ]),
  );
  const noMatch = await page.request.post("/api/demo/match", {
    data: {
      goal: "I can teach Figma and want to learn orbital gardening",
    },
  });
  await expect(noMatch).toBeOK();
  expect((await noMatch.json()).candidates).toEqual([]);
});

test("offline semantic matching and the assistant work on mobile without a provider", async ({
  page,
  baseURL,
  request,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  await expect(
    await request.post("/api/demo/learning", {
      data: { kind: "assistant", goal: "Design an app screen" },
    }),
  ).not.toBeOK();
  await demoAccount(page.request, baseURL);
  await expect(
    await page.request.put("/api/demo/profile", { data: profile }),
  ).toBeOK();
  await page.setViewportSize({ width: 360, height: 850 });
  await page.goto("/demo");
  const open = page.getByRole("button", {
    name: "Open Companion",
    exact: true,
  });
  await expect(open).toHaveCount(1);
  await open.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "SkillSwap Companion" });
  await panel
    .getByRole("textbox", { name: "Ask about your learning" })
    .fill("Design an app screen in Figma");
  await panel
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await expect(panel.getByText("Demo Mode", { exact: true })).toBeVisible();
  await panel
    .getByRole("link", { name: "Find a learning partner", exact: true })
    .click();
  await page
    .getByLabel("Learning goal", { exact: true })
    .fill("Design an app screen in Figma");
  await expect(panel).toBeHidden();
  await page.getByRole("button", { name: "Find matches", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Aisha Demo" })).toBeVisible();
  const refine = page.getByLabel("Refine your search", { exact: true });
  const update = page.getByRole("button", {
    name: "Update matches",
    exact: true,
  });
  const aisha = page.getByRole("heading", { name: "Aisha Demo", exact: true });
  // On a phone the refinement starts collapsed below the result.
  await expect(refine).toBeHidden();
  await page
    .getByRole("button", { name: "Refine your search", exact: true })
    .click();
  await expect(refine).toBeFocused();
  await refine.fill("I can only meet in the morning.");
  await update.click();
  await expect(aisha).toHaveCount(0);
  await refine.fill("I prefer a swap.");
  await update.click();
  await expect(
    page.getByText("I prefer a swap.", { exact: true }),
  ).toBeVisible();
  await expect(aisha).toHaveCount(0);
  await refine.fill("Evenings work for me now.");
  await update.click();
  await expect(aisha).toBeVisible();
  const invalidHistory = await page.request.post("/api/demo/match", {
    data: {
      goal: "Learn Figma",
      mode: "local",
      clarification: "I prefer a swap.",
      clarifications: ["Contact demo@example.test"],
    },
  });
  expect(invalidHistory.status()).toBe(400);
  await page.getByRole("button", { name: "Edit skill" }).click();
  await expect(page.getByLabel("Skill to look for (optional)")).toBeFocused();
  const failure = await page.request.post("/api/demo/match", {
    data: { goal: "Learn Figma", mode: "live" },
  });
  expect(await failure.json()).toMatchObject({
    mode: "local",
    fallback: "configuration",
  });
  const contact = await page.request.post("/api/demo/companion", {
    data: {
      prompt: "Email me at private@example.test",
      mode: "local",
      locale: "en",
    },
  });
  expect(contact.status()).toBe(400);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("an unrecognized goal leads to the skill field without losing the goal", async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  await demoAccount(page.request, baseURL);
  await expect(
    await page.request.put("/api/demo/profile", { data: profile }),
  ).toBeOK();
  await page.setViewportSize({ width: 360, height: 850 });
  await page.goto("/demo?view=match");
  const goal = "I want to learn underwater basket weaving.";
  await page
    .getByRole("textbox", { name: "Learning goal", exact: true })
    .fill(goal);
  await page.getByRole("button", { name: "Find matches", exact: true }).click();
  await expect(page.getByText(/We could not identify a skill/)).toBeVisible();
  // The message points to the skill field, so the field must be reachable.
  await page.getByRole("button", { name: "Edit skill", exact: true }).click();
  const skill = page.getByLabel("Skill to look for (optional)");
  await expect(skill).toBeFocused();
  await expect(
    page.getByRole("textbox", { name: "Learning goal", exact: true }),
  ).toHaveValue(goal);
  await skill.fill("Figma");
  await page.getByRole("button", { name: "Find matches", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Aisha Demo" })).toBeVisible();
  // A reload of the same tab keeps the goal and the result.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Aisha Demo" })).toBeVisible();
  await expect(page.getByText(goal, { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("wallet issuance and simulated orders are idempotent and failures preserve balance", async ({
  page,
  baseURL,
  request,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  expect((await request.get("/api/demo/wallet")).status()).toBe(401);
  await demoAccount(page.request, baseURL);
  const first = await page.request.get("/api/demo/wallet");
  expect(await first.json()).toMatchObject({
    available: 300,
    reserved: 0,
    total: 300,
  });
  await expect(
    await page.request.put("/api/demo/profile", { data: profile }),
  ).toBeOK();

  const id = randomUUID();
  const data = { id, coins: 100, outcome: "succeeded" };
  const completed = await Promise.all([
    page.request.post("/api/demo/wallet/topup", { data }),
    page.request.post("/api/demo/wallet/topup", { data }),
  ]);
  for (const response of completed) {
    await expect(response).toBeOK();
    const result = await response.json();
    expect(result.outcome).toBe("succeeded");
    expect(result.wallet).toMatchObject({
      available: 420,
      reserved: 0,
      total: 420,
    });
    expect(
      result.wallet.history.filter(
        ({ kind }: { kind: string }) => kind === "topup_succeeded",
      ),
    ).toHaveLength(1);
  }
  for (const outcome of ["failed", "cancelled"]) {
    const response = await page.request.post("/api/demo/wallet/topup", {
      data: {
        id: randomUUID(),
        coins: 600,
        outcome,
      },
    });
    await expect(response).toBeOK();
    expect(await response.json()).toMatchObject({
      outcome,
      wallet: { available: 420 },
    });
  }
  expect(
    (
      await page.request.post("/api/demo/wallet/topup", {
        data: {
          id: randomUUID(),
          coins: 99,
          outcome: "succeeded",
        },
      })
    ).status(),
  ).toBe(400);

  await page.setViewportSize({ width: 360, height: 850 });
  await page.goto("/demo?view=wallet");
  await expect(page.getByTestId("demo-wallet-available")).toContainText(
    "420 SC",
  );
  const activity = page.getByRole("region", { name: "Wallet activity" });
  const filter = page.getByLabel("Filter activity");
  await filter.selectOption("rewards");
  await expect(
    activity.getByText("Welcome balance", { exact: true }),
  ).toBeVisible();
  await expect(activity.getByText(/Simulated top-up complete/)).toHaveCount(0);
  await filter.selectOption("topups");
  await expect(
    activity.getByText("Welcome balance", { exact: true }),
  ).toHaveCount(0);
  await filter.selectOption("all");
  const evidence = process.env.SKILLSWAP_DEMO_SCREENSHOTS;
  if (evidence) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 860 });
      await page.screenshot({ path: `${evidence}/p05-wallet-${width}.png` });
    }
    await page.setViewportSize({ width: 360, height: 850 });
  }
  await page.getByRole("button", { name: "Top up SkillCoins" }).click();
  await page.getByRole("radio", { name: /100 SC/ }).check();
  await page.getByRole("button", { name: "Continue to review" }).click();
  await page.getByRole("button", { name: "Confirm simulated top-up" }).click();
  await expect(page.getByTestId("demo-wallet-available")).toContainText(
    "520 SC",
  );
  await page.reload();
  await expect(page.getByTestId("demo-wallet-available")).toContainText(
    "520 SC",
  );
});
