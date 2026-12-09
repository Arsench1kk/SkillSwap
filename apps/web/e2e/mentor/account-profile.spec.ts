import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { OwnedMentorProfile } from "../../src/contracts/mentor-profile";
import { createFixturePool } from "../support/database";

const pool = createFixturePool();
test.afterAll(() => pool.end());
test.use({ viewport: { width: 360, height: 900 } });

test("a mentor edits and publishes a profile that opens directly for a guest", async ({
  page,
  browser,
}) => {
  const mentorId = `M-${randomBytes(5).toString("hex")}`;
  const operatorId = `O-${randomBytes(5).toString("hex")}`;
  await pool.query(
    "INSERT INTO participants (participant_id, role, consent_given_at) VALUES ($1, 'mentor', now()), ($2, 'operator', NULL)",
    [mentorId, operatorId],
  );
  const {
    rows: [{ public_id: publicId }],
  } = await pool.query<{ public_id: string }>(
    `INSERT INTO mentor_profiles
       (participant_id, display_name, city, student_status_verified, student_status_checked_at, student_status_checked_by)
     VALUES ($1, 'Synthetic Mentor', 'almaty', true, now(), $2) RETURNING public_id`,
    [mentorId, operatorId],
  );
  await pool.query(
    `INSERT INTO skill_evidence (mentor_participant_id, category, topic, proof_type, verification_state, verified_at, verified_by)
     VALUES ($1, 'STEM', 'Spreadsheet formulas', 'project', 'verified', now(), $2)`,
    [mentorId, operatorId],
  );
  let profile: OwnedMentorProfile = {
    publicId,
    displayName: "Synthetic Mentor",
    city: "almaty",
    experience: null,
    skills: ["Spreadsheet formulas"],
    publication: "hidden",
    canPublish: true,
  };
  await page.route("**/api/auth/get-session*", (route) =>
    route.fulfill({
      json: {
        session: { id: "mentor-session", userId: "mentor-account" },
        user: {
          id: "mentor-account",
          name: "Synthetic Mentor",
          email: "mentor@example.test",
          activeRole: "mentor",
        },
      },
    }),
  );
  let failNextSave = true;
  await page.route("**/api/account/mentor-profile", async (route) => {
    if (route.request().method() === "PATCH") {
      const input = route.request().postDataJSON();
      if (input.action === "save") {
        if (failNextSave) {
          failNextSave = false;
          await route.fulfill({
            status: 503,
            json: { error: "profile_unavailable" },
          });
          return;
        }
        profile = {
          ...profile,
          displayName: input.displayName,
          experience: input.experience,
        };
      } else {
        profile = {
          ...profile,
          publication: input.action === "publish" ? "published" : "hidden",
        };
      }
      await pool.query(
        "UPDATE mentor_profiles SET display_name = $1, experience_statement = $2, publication = $3 WHERE public_id = $4",
        [
          profile.displayName,
          profile.experience,
          profile.publication,
          publicId,
        ],
      );
    }
    await route.fulfill({ json: { profile } });
  });

  await page.goto("/prototype?view=profile");
  await expect(page.getByText("Your profile is hidden.")).toBeVisible();
  await page.getByRole("button", { name: "Edit profile" }).press("Enter");
  await page
    .getByRole("textbox", { name: "Name or initials" })
    .fill("Aida Example");
  const save = page.getByRole("button", { name: "Save changes" });
  await save.press("Enter");
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "We could not save your profile." }),
  ).toHaveText("We could not save your profile. Try again.");
  await expect(
    page.getByRole("textbox", { name: "Name or initials" }),
  ).toHaveValue("Aida Example");
  await save.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Aida Example" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Publish profile" }).press("Enter");
  const link = page.getByRole("link", { name: "Open published profile" });
  await expect(link).toHaveAttribute("href", `/mentor/profile/${publicId}`);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  const guest = await browser.newPage({
    viewport: { width: 360, height: 900 },
  });
  await guest.goto(new URL(`/mentor/profile/${publicId}`, page.url()).href);
  await expect(
    guest.getByRole("heading", { name: "Aida Example" }),
  ).toBeVisible();
  await expect(guest.getByText("Spreadsheet formulas")).toBeVisible();
  await expect(guest.getByText("Report this profile")).toHaveCount(0);

  await page.route("**/api/account/mentor-profile-reports", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      publicId,
      category: "mentor_conduct",
      details: "Synthetic moderation test.",
    });
    await route.fulfill({ status: 201, json: { ok: true } });
  });
  await link.press("Enter");
  await page.getByText("Report this profile").press("Enter");
  await page.getByRole("radio", { name: "Mentor conduct" }).check();
  await page
    .getByRole("textbox", { name: "What happened? (optional)" })
    .fill("Synthetic moderation test.");
  await page.getByRole("button", { name: "Send report" }).press("Enter");
  await expect(
    page.getByText("Your report was sent to the team."),
  ).toBeVisible();
  await expect(
    page.getByText(
      "The duty operator will reply to your account email within 24 hours.",
    ),
  ).toBeVisible();
  await page.goto("/prototype?view=profile");

  await expect(guest.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  expect(
    await guest.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  await page.getByRole("button", { name: "Hide profile" }).press("Enter");
  await expect(link).toHaveCount(0);
  await guest.reload();
  await expect(
    guest.getByRole("heading", { level: 1, name: "Page unavailable" }),
  ).toBeVisible();
  await expect(
    guest.getByRole("heading", { name: "Aida Example" }),
  ).toHaveCount(0);
  await expect(guest.getByText("Spreadsheet formulas")).toHaveCount(0);
  await guest.close();
});
