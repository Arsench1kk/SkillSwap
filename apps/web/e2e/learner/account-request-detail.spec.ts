import { expect, test } from "@playwright/test";

test("learner opens and cancels a request from the workspace at 360 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 850 });
  const createdAt = new Date().toISOString();
  const deadlineAt = new Date(Date.now() + 86_400_000).toISOString();
  const id = "10000000-0000-4000-8000-000000000019";
  const task = "I cannot fix my spreadsheet chart.";
  await page.route("**/api/auth/get-session*", (route) =>
    route.fulfill({
      json: {
        session: { id: "synthetic-session" },
        user: { id: "test-learner", name: "Learner", activeRole: "learner" },
      },
    }),
  );
  let cancelled = false;
  await page.route("**/api/account/requests", (route) =>
    route.fulfill({
      json: {
        requests: [
          {
            id,
            createdAt,
            deadlineAt,
            taskCategory: "STEM",
            status: cancelled ? "cancelled" : "eligible",
            taskDescription: task,
          },
        ],
      },
    }),
  );
  await page.route(`**/api/account/requests/${id}`, async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ action: "cancel" });
      cancelled = true;
      await route.fulfill({ json: { ok: true } });
    } else {
      await route.fulfill({
        json: {
          page: cancelled
            ? { state: "cancelled" }
            : { state: "waiting", task, deadlineAt },
        },
      });
    }
  });
  await page.goto("/prototype");
  await page.getByRole("button", { name: "Open navigation" }).press("Enter");
  await page
    .getByRole("button", { name: "My requests", exact: true })
    .press("Enter");
  await page.getByRole("button", { name: "Open request" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Request received" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel request" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Request cancelled" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page
    .getByRole("button", { name: "My requests", exact: true })
    .press("Enter");
  await expect(page.getByText("Request cancelled")).toBeVisible();
});
