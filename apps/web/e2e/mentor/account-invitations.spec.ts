import { expect, test } from "@playwright/test";
import type { MentorBriefPageData } from "../../src/domain/mentor-brief-page";

test("a mentor opens their invitation, proposes a time and sees confirmation at 360px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 850 });

  await page.route("**/api/auth/get-session*", (route) =>
    route.fulfill({
      json: {
        session: { id: "mentor-session", userId: "mentor-user" },
        user: {
          id: "mentor-user",
          name: "Synthetic mentor",
          email: "mentor@example.test",
          activeRole: "mentor",
        },
      },
    }),
  );

  const id = "00000000-0000-4000-8000-000000000001";
  const taskDescription = "Create a pivot table for two data sources.";
  const answerBy = "2027-01-12T12:00:00.000Z";
  const endpoint = "**/api/account/mentor-invitations";
  const slot = "Tue, Jan 12, 18:00 (Almaty time)";
  let state: MentorBriefPageData["state"] = "unanswered";
  let empty = true;
  let failDetail = true;
  let posted: unknown;

  await page.route(endpoint, (route) => {
    return route.fulfill({
      json: {
        invitations: empty ? [] : [{ id, taskDescription, answerBy, state }],
      },
    });
  });
  await page.route(`${endpoint}/${id}`, async (route) => {
    if (route.request().method() === "POST") {
      posted = route.request().postDataJSON();
      state = "confirmed";
      await route.fulfill({ json: { ok: true } });
    } else if (failDetail) {
      await route.fulfill({ status: 503 });
    } else {
      const brief: Omit<MentorBriefPageData, "token"> =
        state === "confirmed"
          ? { state, confirmedTask: taskDescription, proposedSlot: slot }
          : {
              state,
              taskDescription,
              triedAlready: "I grouped the rows manually.",
              deadline: "Thu, Jan 14, 18:00 (Almaty time)",
              answerBy: "Tue, Jan 12, 17:00 (Almaty time)",
              giveBack: null,
              windows: [{ value: "0", label: slot }],
              proposedSlotInput: null,
            };
      await route.fulfill({ json: { brief } });
    }
  });

  await page.goto("/prototype");
  const openInvitations = async () => {
    await page.getByRole("button", { name: "Open navigation" }).press("Enter");
    await page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByRole("button", { name: "Invitations", exact: true })
      .press("Enter");
  };

  await openInvitations();
  await expect(
    page.getByRole("heading", { name: "No invitations yet." }),
  ).toBeVisible();
  empty = false;
  await page.reload();
  await openInvitations();
  await expect(
    page.getByRole("heading", { name: taskDescription }),
  ).toBeVisible();
  await expect(page.getByText(/Please answer by.*Almaty time/)).toBeVisible();
  await page.getByRole("button", { name: "Review request" }).press("Enter");
  await expect(
    page.getByRole("button", { name: "Back to invitations" }),
  ).toBeFocused();
  await expect(
    page.getByText("Your invitations could not be loaded."),
  ).toBeVisible();
  failDetail = false;
  await page.getByRole("button", { name: "Try again" }).press("Enter");

  await expect(page.getByText("I grouped the rows manually.")).toBeVisible();
  await expect(page.getByRole("radio", { name: slot })).toBeChecked();
  await page.getByRole("button", { name: "Propose a time" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Your answer was sent" }),
  ).toBeVisible();
  expect(posted).toEqual({
    action: "propose",
    windowIndex: "0",
    suggestedAt: null,
    reasonCode: null,
    note: null,
  });

  await page
    .getByRole("button", { name: "Back to invitations" })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "Invitations", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Review request" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Confirmed", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(slot)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Change proposed time" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Withdraw proposed time" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
