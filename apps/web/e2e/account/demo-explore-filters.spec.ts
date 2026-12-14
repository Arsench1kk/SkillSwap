import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Requires explicitly enabled demo profile tables in an isolated test database.",
);

test.use({ viewport: { width: 360, height: 800 } });

test("applied filters stay visible, can be removed one by one and lead to AI Match", async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error("The demo needs a local base URL.");
  const signUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      name: "Explore Filter Student",
      email: `explore-${randomUUID()}@example.test`,
      password: "isolated-demo-explore-test",
      activeRole: "learner",
    },
  });
  await expect(signUp).toBeOK();
  await expect(
    await page.request.post("/api/demo/onboarding", {
      data: {
        displayName: "Explore Filter Student",
        city: "astana",
        languages: ["en"],
        university: "",
        bio: "",
        teachSkills: [{ name: "Python", level: "intermediate" }],
        learnSkills: [{ name: "Figma", level: "beginner" }],
        availability: [{ day: "tue", start: "18:00", end: "19:00" }],
        visible: false,
      },
    }),
  ).toBeOK();

  const goal = `Nothing matches ${randomUUID().slice(0, 8)}`;
  await page.goto(
    `/demo?view=explore&q=${encodeURIComponent(goal)}&city=astana&mutual=1`,
  );

  const applied = page.getByRole("list", { name: "Active filters" });
  await expect(applied.getByRole("button")).toHaveCount(4);

  const askAi = page.getByRole("link", { name: "Ask AI Match" });
  await expect(askAi).toBeVisible();
  await expect(askAi).toHaveAttribute(
    "href",
    `/demo?${new URLSearchParams({ view: "match", q: goal })}`,
  );

  await applied.getByRole("button", { name: "Remove filter: Astana" }).click();
  await expect(page).not.toHaveURL(/city=astana/);
  await expect(page).toHaveURL(/mutual=1/);
  await expect(applied.getByRole("button")).toHaveCount(3);

  await applied.getByRole("button", { name: "Reset all" }).click();
  await expect(applied).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&](q|mutual)=/);

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});
