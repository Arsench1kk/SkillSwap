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
  const proposedSlotAt = "2027-01-12T13:00:00.000Z";
  const nextStep =
    "The operator adds Google Meet and manually sends each of you a personal link to the session.";
  let state: MentorBriefPageData["state"] = "unanswered";
  let empty = true;
  let failDetail = true;
  let hasSavedStart = true;
  let posted: unknown;

  await page.route(endpoint, (route) => {
    return route.fulfill({
      json: {
        invitations: empty
          ? []
          : [{ id, taskDescription, answerBy, state, proposedSlotAt }],
      },
    });
  });
  await page.route(`${endpoint}/${id}`, async (route) => {
    if (route.request().method() === "POST") {
      posted = route.request().postDataJSON();
      state = "answered";
      await route.fulfill({ json: { ok: true } });
    } else if (failDetail) {
      await route.fulfill({ status: 503 });
    } else {
      const brief: Omit<MentorBriefPageData, "token"> =
        state === "confirmed"
          ? {
              state,
              confirmedTask: taskDescription,
              confirmedTime: hasSavedStart ? slot : undefined,
              showSessionLinkNote: hasSavedStart,
            }
          : {
              state,
              taskDescription,
              triedAlready: "I grouped the rows manually.",
              deadline: "Thu, Jan 14, 18:00 (Almaty time)",
              answerBy: "Tue, Jan 12, 17:00 (Almaty time)",
              giveBack: null,
              windows: [{ value: "0", label: slot }],
              proposedSlot: state === "answered" ? slot : undefined,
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
    page.getByRole("heading", { name: "Waiting for the learner to confirm" }),
  ).toBeVisible();
  expect(posted).toEqual({
    action: "propose",
    windowIndex: "0",
    suggestedAt: null,
    reasonCode: null,
    note: null,
  });
  await expect(page.getByText(/Please answer by/)).toHaveCount(0);
  await expect(page.locator(".brief-current-slot")).toContainText(slot);
  await expect(
    page.getByRole("button", { name: "Withdraw proposed time" }),
  ).toBeVisible();
  await expect(page.getByText(nextStep)).toHaveCount(0);

  await page
    .getByRole("button", { name: "Back to invitations" })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "Invitations", exact: true }),
  ).toBeFocused();
  await expect(
    page.getByText("Waiting for the learner to confirm"),
  ).toBeVisible();
  await expect(
    page.locator(`time[datetime="${proposedSlotAt}"]`),
  ).toBeVisible();
  await expect(page.getByText(/Please answer by/)).toHaveCount(0);
  state = "confirmed";
  await page.getByRole("button", { name: "Review request" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Time confirmed", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(slot)).toBeVisible();
  await expect(page.getByText(nextStep)).toBeVisible();
  await expect(page.getByText("45 minutes, one session")).toBeVisible();
  await expect(
    page.getByText(/The learner has your proposed time/),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Change proposed time" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Withdraw proposed time" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  hasSavedStart = false;
  await page
    .getByRole("button", { name: "Back to invitations" })
    .press("Enter");
  await page.getByRole("button", { name: "Review request" }).press("Enter");
  await expect(page.getByText("Session time unavailable.")).toBeVisible();
  await expect(page.getByText(nextStep)).toHaveCount(0);
  await expect(page.getByText(slot)).toHaveCount(0);
});
