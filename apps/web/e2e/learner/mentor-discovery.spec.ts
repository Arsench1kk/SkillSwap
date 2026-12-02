import { expect, test } from "@playwright/test";

test("signed-in learners search and page through published profiles at 360px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 850 });
  await page.route("**/api/auth/get-session*", (route) =>
    route.fulfill({
      json: {
        session: { id: "learner-session", userId: "learner-account" },
        user: {
          id: "learner-account",
          name: "Synthetic Learner",
          email: "learner@example.test",
          activeRole: "learner",
        },
      },
    }),
  );
  await page.route("**/api/account/requests", (route) =>
    route.fulfill({ json: { requests: [] } }),
  );

  const astanaProfile = {
    publicId: "10000000-0000-4000-8000-000000000001",
    displayName: "Ada Example",
    city: "astana",
    experience: null,
    skills: ["Working with spreadsheets"],
  };
  const almatyProfile = {
    publicId: "10000000-0000-4000-8000-000000000002",
    displayName: "Dana Example",
    city: "almaty",
    experience: null,
    skills: ["Spreadsheet formulas"],
  };

  let allowFirstResponse = () => {};
  const firstResponse = new Promise<void>((resolve) => {
    allowFirstResponse = resolve;
  });
  let failFirst = true;
  await page.route("**/api/account/mentors?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (failFirst) {
      await firstResponse;
      await route.fulfill({
        status: 503,
        json: { error: "search_unavailable" },
      });
    } else if (
      params.get("q") === "formulas" &&
      params.get("city") === "almaty" &&
      params.get("page") === "1"
    ) {
      await route.fulfill({
        json: { profiles: [almatyProfile], hasMore: false },
      });
    } else if (params.has("q") || params.has("city")) {
      await route.fulfill({ json: { profiles: [], hasMore: false } });
    } else if (params.get("page") === "2") {
      await route.fulfill({
        json: { profiles: [almatyProfile], hasMore: false },
      });
    } else {
      await route.fulfill({
        json: { profiles: [astanaProfile], hasMore: true },
      });
    }
  });

  await page.goto("/prototype");
  await page
    .getByRole("button", { name: "Find a mentor", exact: true })
    .last()
    .click();
  const discovery = page.getByRole("region", { name: "Find a mentor" });
  await expect(discovery.getByRole("status")).toHaveText("Loading…");
  allowFirstResponse();
  await expect(discovery.getByRole("alert")).toBeVisible();
  failFirst = false;
  await discovery.getByRole("button", { name: "Try again" }).press("Enter");

  const astanaLink = discovery.getByRole("link", { name: "Ada Example" });
  const almatyLink = discovery.getByRole("link", { name: "Dana Example" });
  await expect(astanaLink).toHaveAttribute(
    "href",
    `/mentor/profile/${astanaProfile.publicId}`,
  );
  await expect(discovery.getByText("Working with spreadsheets")).toBeVisible();
  await discovery.getByRole("button", { name: "Next page" }).press("Enter");
  await expect(almatyLink).toBeVisible();
  await expect(astanaLink).toHaveCount(0);
  await expect(
    discovery.getByRole("button", { name: "Next page" }),
  ).toBeDisabled();

  const query = discovery.getByRole("searchbox", { name: "Name or skill" });
  await query.fill("woodworking");
  await query.press("Enter");
  await expect(
    discovery.getByRole("heading", { name: "No mentors match your search." }),
  ).toBeVisible();
  await expect(query).toHaveValue("woodworking");
  await discovery.getByRole("button", { name: "Clear filters" }).press("Enter");
  await expect(astanaLink).toBeVisible();

  await discovery.getByLabel("City").selectOption("almaty");
  await query.fill("formulas");
  await query.press("Enter");
  await expect(almatyLink).toHaveAttribute(
    "href",
    `/mentor/profile/${almatyProfile.publicId}`,
  );
  await expect(discovery.getByText("Spreadsheet formulas")).toBeVisible();
  await expect(astanaLink).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
