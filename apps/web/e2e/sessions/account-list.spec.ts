import { expect, test } from "@playwright/test";

for (const role of ["learner", "mentor"] as const) {
  test(`${role} account sessions recover and show upcoming meetings and history at 360px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.route("**/api/auth/get-session*", (route) =>
      route.fulfill({
        json: {
          session: { id: "session-list-test", userId: `${role}-session-list` },
          user: {
            id: `${role}-session-list`,
            name: "Learner Example",
            activeRole: role,
          },
        },
      }),
    );
    await page.route("**/api/account/requests", (route) =>
      route.fulfill({ json: { requests: [] } }),
    );

    let permitFirstResponse = () => {};
    const firstResponse = new Promise<void>((resolve) => {
      permitFirstResponse = resolve;
    });
    let failInitialRequests = true;
    await page.route("**/api/account/sessions", async (route) => {
      if (failInitialRequests) {
        await firstResponse;
        await route.fulfill({
          status: 503,
          json: { error: "sessions_unavailable" },
        });
        return;
      }
      await route.fulfill({
        json: {
          sessions: [
            {
              id: "scheduled",
              task: "Check a spreadsheet formula",
              startsAt: "2026-12-07T13:30:00.000Z",
              completionState: "scheduled",
            },
            {
              id: "started",
              task: "Find the missing chart labels",
              startsAt: "2026-12-06T10:30:00.000Z",
              completionState: "started",
            },
            {
              id: "completed",
              task: "Build a data summary",
              startsAt: "2026-12-05T11:00:00.000Z",
              completionState: "completed",
            },
            {
              id: "cancelled",
              task: "Review the presentation draft",
              startsAt: null,
              completionState: "cancelled",
            },
            {
              id: "no-show",
              task: "Compare two filter options",
              startsAt: "2026-12-04T09:00:00.000Z",
              completionState: "no_show",
            },
          ],
        },
      });
    });

    await page.goto("/prototype");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByRole("button", { name: "Sessions", exact: true })
      .click();
    const section = page.getByRole("region", { name: "Sessions" });
    await expect(section.getByRole("status")).toHaveText("Loading…");
    permitFirstResponse();
    await expect(section.getByRole("alert")).toHaveText(
      "Your sessions could not be loaded.",
    );
    failInitialRequests = false;
    await section.getByRole("button", { name: "Try again" }).press("Enter");

    const upcoming = section.getByRole("button", { name: "Upcoming" });
    await expect(upcoming).toHaveAttribute("aria-pressed", "true");
    await expect(
      section.getByRole("heading", { name: "Check a spreadsheet formula" }),
    ).toBeVisible();
    await expect(section.locator("time").first()).toContainText(/Almaty time/);
    await expect(
      section.getByText("In progress", { exact: true }),
    ).toBeVisible();
    await expect(
      section.getByText(
        "The team sends your private meeting link through your contact channel.",
      ),
    ).toHaveCount(2);
    await expect(section.getByRole("link")).toHaveCount(0);

    const past = section.getByRole("button", { name: "Past" });
    await past.press("Enter");
    await expect(past).toBeFocused();
    await expect(past).toHaveAttribute("aria-pressed", "true");
    await expect(
      section.getByRole("heading", { name: "Check a spreadsheet formula" }),
    ).toHaveCount(0);
    await expect(section.getByText("Completed", { exact: true })).toBeVisible();
    await expect(section.getByText("Cancelled", { exact: true })).toBeVisible();
    await expect(
      section.getByText("Did not take place", { exact: true }),
    ).toBeVisible();
    await expect(section.getByText("Session time unavailable.")).toBeVisible();
    await expect(section.getByText(/private meeting link/)).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  });
}
