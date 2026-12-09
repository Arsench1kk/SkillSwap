import { expect, test } from "@playwright/test";

test("the workspace bell opens the current role's requests and invitations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/prototype");
  const header = page.locator("main > header");
  await header
    .getByRole("button", { name: "My requests", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "Requests, without the guesswork" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mentor", exact: true }).click();
  await header
    .getByRole("button", { name: "Invitations", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "New invitations", level: 1 }),
  ).toBeVisible();
});
