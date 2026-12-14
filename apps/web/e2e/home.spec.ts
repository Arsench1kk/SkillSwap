import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

// Functional navigation and auth checks use the same static mode exposed to users.
// The default WebGL path is exercised separately in the landing review.
test.use({ reducedMotion: "reduce" });

test("the landing explains reciprocal lessons and opens the real signup", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("SkillSwap");
  await expect(
    page.getByRole("heading", {
      name: "Teach what you know. Learn what you need.",
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /Each person’s 100 SC guarantee returns after both lessons are confirmed/,
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Get started", exact: true }).first(),
  ).toHaveAttribute("href", "/signup?entry=demo");

  await expect(page.locator("#exchange canvas")).toHaveCount(1);
  await expect(page.locator("#skillcoins [data-stage-button]")).toHaveCount(6);
  const disputeQuestion = page.getByText(
    "What if one student misses a lesson?",
  );
  await disputeQuestion.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText(/reserved SkillCoins stay on hold/),
  ).toBeVisible();
});

test("the 360px demo opens by keyboard and the sample catalog searches and resets", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  const browse = page
    .getByRole("link", { name: "Browse without signing up" })
    .first();
  await browse.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/demo\?view=explore$/);
  if (process.env.SKILLSWAP_PRODUCT_DEMO === "true") {
    await expect(
      page.getByRole("searchbox", { name: "Name or skill" }),
    ).toBeVisible();
    return;
  }

  const search = page.getByRole("searchbox", {
    name: "Search by skill, name or city",
  });
  await expect(search).toBeEditable();
  await search.fill("SQL");
  await expect(search).toHaveValue("SQL");
  await expect(
    page.getByRole("heading", { name: "Daniyar Demo" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aisha Demo" })).toHaveCount(
    0,
  );
  await search.fill("No matching skill");
  await expect(
    page.getByRole("button", { name: "Clear filters" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  const aisha = page.getByRole("article").filter({ hasText: "Aisha Demo" });
  await aisha.getByText("View profile", { exact: true }).click();
  await expect(aisha.getByText(/first Figma prototype/)).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Explore skills" }),
  ).toBeVisible();
});

test("the guest demo is readable while the session check is pending", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let finishSession!: () => void;
  const pending = new Promise<void>((resolve) => {
    finishSession = resolve;
  });
  await page.route("**/api/auth/get-session*", async (route) => {
    await pending;
    await route.continue();
  });
  const sessionCheck = page.waitForRequest("**/api/auth/get-session*");
  try {
    await page.goto("/demo");
    await sessionCheck;
    await expect(
      page.getByRole("heading", { name: "Find your next skill partner" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Log in", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Your account" }),
    ).toHaveCount(0);
  } finally {
    finishSession();
  }
});

test("the existing language settings persist and localize the landing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.locator('button[name="locale"]')).toHaveCount(0);
  await page.goto("/demo?view=settings&section=language");
  await page.getByRole("button", { name: "Русский", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Язык сохранён");
  const landing = await page.context().newPage();
  await landing.setViewportSize({ width: 360, height: 800 });
  await landing.goto("/");
  await expect(landing.locator("html")).toHaveAttribute("lang", "ru");
  await expect(
    landing.getByRole("heading", { name: "Два способа учиться" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Қазақша", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Тіл сақталды");
  await landing.reload();
  await expect(landing.locator("html")).toHaveAttribute("lang", "kk");
  await expect(
    landing.getByRole("heading", { name: "Үйренудің екі жолы" }),
  ).toBeVisible();
  await expect(
    landing.getByText("Алматы мен Астана жоғары оқу орындарының студенттеріне"),
  ).toBeVisible();
  await expect(
    landing.getByRole("heading", { name: "Білгеніңізден бастаңыз." }),
  ).toBeVisible();
  await landing.getByRole("button", { name: "Резерв", exact: true }).click();
  await expect(landing.getByText("Ортақ уәде.", { exact: true })).toBeVisible();
  await landing.getByRole("link", { name: "Тіркелмей көру" }).first().click();
  await expect(landing).toHaveURL(/view=explore/);
  await landing.reload();
  await expect(landing.locator("html")).toHaveAttribute("lang", "kk");
  expect(
    await landing.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("a new demo account reaches the shared workspace and keeps its session after reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page
    .getByRole("link", { name: "Get started", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/signup\?entry=demo$/);
  await expect(
    page.getByRole("button", { name: "Help another student" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your name to continue.")).toBeVisible();
  await page.getByLabel("Your name").fill("E02 Synthetic Student");
  await page
    .getByLabel("Email address")
    .fill(`e02-${randomUUID()}@example.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("demo-rehearsal-test-only");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(
    page.getByRole("main").getByText("E02 Synthetic Student"),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("main").getByText("E02 Synthetic Student"),
  ).toBeVisible();
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Get started", exact: true }).first(),
  ).toHaveAttribute("href", "/demo");
  await page
    .getByRole("link", { name: "Get started", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/demo$/);
  if (process.env.SKILLSWAP_PRODUCT_DEMO === "true") {
    await expect(
      page.getByRole("heading", { name: "Let’s make it yours" }),
    ).toBeVisible();
    return;
  }
  const account = page.getByRole("button", { name: "Your account" });
  await expect(account).toBeVisible();
  await account.click();
  const menu = page.getByRole("group", { name: "Your account" });
  await expect(menu.getByText("E02 Synthetic Student")).toBeVisible();
  await menu.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page
    .getByRole("link", { name: "Browse without signing up" })
    .first()
    .click();
  await expect(
    page.getByRole("link", { name: "Log in" }).first(),
  ).toBeVisible();
  await expect(page.getByText("E02 Synthetic Student")).toHaveCount(0);
});
