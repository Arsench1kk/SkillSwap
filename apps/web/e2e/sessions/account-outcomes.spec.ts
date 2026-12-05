import { expect, test } from "@playwright/test";

for (const role of ["learner", "mentor"] as const) {
  test(`${role} sees cancellation and no-show after returning to sessions`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.route("**/api/auth/get-session*", (route) =>
      route.fulfill({
        json: {
          session: { id: "session-list-test", userId: role },
          user: { id: role, name: "Example", activeRole: role },
        },
      }),
    );
    let closed = false;
    await page.route("**/api/account/sessions", (route) =>
      route.fulfill({
        json: {
          sessions: [
            {
              id: "a",
              task: "Review the chart",
              startsAt: "2026-12-06T10:00:00Z",
              completionState: closed ? "cancelled" : "scheduled",
            },
            {
              id: "b",
              task: "Review the formula",
              startsAt: "2026-12-05T10:00:00Z",
              completionState: closed ? "no_show" : "started",
            },
          ],
        },
      }),
    );
    await page.goto("/prototype");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByRole("button", { name: "Sessions", exact: true })
      .click();
    const list = page.getByRole("region", { name: "Sessions" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    closed = true;
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(list.getByText("No upcoming sessions.")).toBeVisible();
    await list.getByRole("button", { name: "Past" }).press("Enter");
    await expect(
      list.getByRole("listitem").filter({ hasText: "Review the chart" }),
    ).toContainText("Cancelled");
    await expect(
      list.getByRole("listitem").filter({ hasText: "Review the formula" }),
    ).toContainText("Did not take place");
    await expect(list.getByRole("link")).toHaveCount(0);
  });
}
