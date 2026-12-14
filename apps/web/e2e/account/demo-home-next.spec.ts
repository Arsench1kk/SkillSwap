import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { DemoProfileInput } from "../../src/contracts/demo-profile";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Isolated demo database required.",
);

const profile: DemoProfileInput = {
  displayName: "Synthetic Home Student",
  city: "astana",
  university: "",
  bio: "",
  languages: ["en"],
  teachSkills: [{ name: "Python", level: "intermediate" }],
  learnSkills: [{ name: "Figma", level: "beginner" }],
  availability: [{ day: "tue", start: "18:00", end: "19:00" }],
  visible: false,
};

test("an idle Home leads to AI Match with the first learning goal", async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Missing demo URL");
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      name: "Synthetic Home Student",
      email: `home-next-${randomUUID()}@example.test`,
      password: "isolated-home-next-test",
      activeRole: "learner",
    },
  });
  await expect(signedUp).toBeOK();
  await expect(
    await page.request.post("/api/demo/onboarding", { data: profile }),
  ).toBeOK();

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/demo");
  const focus = page.getByRole("region", {
    name: "Find your next skill partner",
  });
  const next = focus.getByRole("link", { name: "Find matches" });
  await expect(next).toHaveAttribute(
    "href",
    `/demo?${new URLSearchParams({ view: "match", q: "Figma" })}`,
  );
  // One clear way forward: the AI shortcut is not repeated beside it.
  await expect(focus.getByRole("link")).toHaveCount(1);

  await next.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("textbox", { name: "Learning goal", exact: true }),
  ).toHaveValue("Figma");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
