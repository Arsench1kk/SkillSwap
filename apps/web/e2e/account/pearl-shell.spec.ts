import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { DemoProfileInput } from "../../src/contracts/demo-profile";

test("Pearl UI kit keeps the portrait when the account disclosure is opened", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/dev/kit/pearl");
  const avatar = page.locator('button [data-portrait="arsen"]');
  const trigger = avatar.locator("..");
  await expect(avatar).toHaveCSS("background-image", /e101-students/);
  await trigger.hover();
  await expect(avatar).toHaveCSS("background-image", /e101-students/);
  await trigger.focus();
  await expect(avatar).toHaveCSS("background-image", /e101-students/);
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(avatar).toHaveCSS("background-image", /e101-students/);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("[data-avatar][data-loading]")).toBeVisible();
  await expect(
    page.locator("[data-avatar]").filter({ hasText: "DS" }),
  ).toBeVisible();
});

test("Pearl navigation keeps a real account across routes and reloads", async ({
  page,
  baseURL,
}) => {
  test.skip(
    process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
    "Requires the isolated demo database",
  );
  if (!baseURL) throw new Error("Missing demo URL");

  await page.setViewportSize({ width: 1440, height: 900 });
  const signUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      name: "Pearl Test",
      email: `pearl-${randomUUID()}@example.test`,
      password: "isolated-pearl-flow-test-only",
      activeRole: "learner",
    },
  });
  await expect(signUp).toBeOK();

  // First Chapter gates the workspace shell. Finish it through the same
  // endpoint the UI uses. Its full UI journey has a separate regression test.
  const profile: DemoProfileInput = {
    displayName: "Pearl Test",
    city: "almaty",
    university: "",
    bio: "",
    languages: ["en"],
    teachSkills: [{ name: "Python", level: "intermediate" }],
    learnSkills: [{ name: "Figma", level: "beginner" }],
    availability: [{ day: "mon", start: "17:00", end: "18:00" }],
    visible: false,
  };
  await expect(
    await page.request.post("/api/demo/onboarding", { data: profile }),
  ).toBeOK();

  await page.goto("/demo");
  const shell = page.locator("[data-sidebar]");
  const sidebar = page.getByRole("button", { name: "Sidebar layout" });
  for (const mode of ["Expanded", "Compact", "Hidden"]) {
    await sidebar.click();
    await page.getByRole("button", { name: mode, exact: true }).click();
    await page.goto("/demo?view=explore");
    const logo = page
      .getByRole("link", { name: "SkillSwap", exact: true })
      .filter({ visible: true })
      .first();
    await expect(logo).toHaveAttribute("href", "/demo");
    await logo.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/demo$/);
    await page.goBack();
    await expect(page).toHaveURL(/view=explore/);
    await page.reload();
    await expect(shell).toHaveAttribute("data-sidebar", mode.toLowerCase());
    await expect(
      page.getByRole("button", { name: "Your account" }),
    ).toBeVisible();
  }
  await sidebar.click();
  await page.getByRole("button", { name: "Compact" }).click();
  await expect(sidebar).toBeFocused();
  await page.reload();
  await expect(shell).toHaveAttribute("data-sidebar", "compact");

  await page.setViewportSize({ width: 360, height: 800 });
  const navigation = page.getByRole("navigation", {
    name: "Workspace navigation",
  });
  const more = navigation.getByRole("button", { name: "More" });
  await more.click();
  await expect(page.getByRole("dialog", { name: "More" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await navigation.getByRole("link", { name: "Explore", exact: true }).click();
  await expect(page).toHaveURL(/view=explore/);
  await expect(
    page.getByRole("main").getByRole("link", { name: "AI Match" }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "SkillSwap", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/demo$/);
  const account = page.getByRole("button", { name: "Your account" });
  await account.click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(`${baseURL}/`);
  await page.goto("/demo");
  await expect(account).toHaveCount(0);
});
