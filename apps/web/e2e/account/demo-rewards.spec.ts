import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/**
 * S17 /demo?view=rewards presentation states (D6, issue #88).
 *
 * A real synthetic account signs in through Better Auth. The rewards response
 * is replaced per test so each state is checked deterministically; the real
 * referral and feedback payouts are covered end to end in
 * demo-exchanges.spec.ts.
 */
test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Isolated demo database required.",
);

type Rewards = {
  available: number;
  reserved: number;
  referralCode: string;
  referrals: {
    invited: number;
    qualified: number;
    paid: number;
    capped: boolean;
  };
  feedback: { status: "locked" | "eligible" | "claimed"; coins: number };
  referral: { coins: number; limit: number; windowDays: number };
  milestones: { published: boolean; agreed: boolean; learned: boolean };
  walletUrl: string;
};

const base: Rewards = {
  available: 300,
  reserved: 0,
  referralCode: "00000000-0000-4000-8000-000000000000",
  referrals: { invited: 0, qualified: 0, paid: 0, capped: false },
  feedback: { status: "locked", coins: 10 },
  referral: { coins: 50, limit: 3, windowDays: 30 },
  milestones: { published: false, agreed: false, learned: false },
  walletUrl: "/demo?view=wallet",
};

async function signIn(page: Page, baseURL: string) {
  const signed = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      name: "Rewards Demo Student",
      email: `rewards-${randomUUID()}@example.test`,
      password: "isolated-rewards-test-only",
      activeRole: "learner",
    },
  });
  await expect(signed).toBeOK();
}

async function serve(page: Page, rewards: Rewards) {
  await page.route("**/api/demo/rewards", (route) =>
    route.fulfill({ json: rewards }),
  );
}

async function noHorizontalScroll(page: Page) {
  const { scroll, viewport } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(viewport);
}

test.describe("S17 rewards", () => {
  test.use({ viewport: { width: 360, height: 850 } });

  test.beforeEach(async ({ page, baseURL }) => {
    await signIn(page, baseURL!);
  });

  test("new account: nothing received, conditions and progress are separate", async ({
    page,
  }) => {
    await page.goto("/demo?view=rewards");
    await expect(
      page.getByRole("heading", { level: 1, name: "Rewards and referrals" }),
    ).toBeVisible();

    const received = page.getByRole("region", { name: "Received" });
    await expect(received).toContainText("No rewards paid yet");

    const feedback = page.getByRole("region", {
      name: "First feedback reward",
    });
    await expect(feedback.getByText("Condition")).toBeVisible();
    await expect(feedback.getByText("Progress")).toBeVisible();
    await expect(feedback.getByText("10 SC, once")).toBeVisible();
    await expect(feedback.getByRole("status")).toHaveText(
      "Available after feedback",
    );
    await expect(
      feedback.getByRole("link", { name: "View sessions" }),
    ).toHaveAttribute("href", "/demo?view=sessions");

    const referral = page.getByRole("region", { name: "Invite a student" });
    await expect(
      referral.getByText("50 SC for each qualified student"),
    ).toBeVisible();
    await expect(referral).toContainText("Up to 3 rewards every 30 days.");
    await expect(referral.getByLabel("Referral link")).toHaveValue(
      /\/signup\?entry=demo&ref=/,
    );

    const progress = page.getByRole("region", { name: "Learning milestones" });
    await expect(progress).toContainText("Rewards and their conditions");
    await noHorizontalScroll(page);
  });

  test("received rewards match the server and the claim is single-shot", async ({
    page,
  }) => {
    let claims = 0;
    await page.route("**/api/demo/rewards", async (route) => {
      if (route.request().method() === "POST") {
        claims += 1;
        await new Promise((resolve) => setTimeout(resolve, 300));
        return route.fulfill({
          json: {
            ...base,
            available: 410,
            feedback: { status: "claimed", coins: 10 },
            referrals: { invited: 3, qualified: 2, paid: 2, capped: false },
          },
        });
      }
      return route.fulfill({
        json: {
          ...base,
          available: 400,
          feedback: { status: "eligible", coins: 10 },
          referrals: { invited: 3, qualified: 2, paid: 2, capped: false },
        },
      });
    });
    await page.goto("/demo?view=rewards");

    const received = page.getByRole("region", { name: "Received" });
    await expect(received).toContainText("Referral rewards");
    await expect(received).toContainText("2 × 50 SC");
    await expect(received).not.toContainText("First feedback reward");

    // Two clicks in the same task, before React re-renders the busy state:
    // the in-flight guard must send only one request.
    await page
      .getByRole("button", { name: "Claim feedback reward" })
      .evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
    await expect(page.getByText("Claimed", { exact: true })).toBeVisible();
    expect(claims).toBe(1);
    await expect(received).toContainText("First feedback reward");
    await expect(received).toContainText(
      "already in your available balance: 410 SC",
    );
  });

  test("limit reached explains qualified students without a reward", async ({
    page,
  }) => {
    await serve(page, {
      ...base,
      referrals: { invited: 6, qualified: 5, paid: 3, capped: true },
    });
    await page.goto("/demo?view=rewards");
    const referral = page.getByRole("region", { name: "Invite a student" });
    await expect(referral.getByRole("status")).toHaveText(
      "You have reached the current reward limit.",
    );
    await expect(referral).toContainText(
      "2 qualified while the limit was reached",
    );
    await expect(page.getByRole("region", { name: "Received" })).toContainText(
      "3 × 50 SC",
    );
  });

  test("load error offers a retry that recovers", async ({ page }) => {
    // Fail every load until retry: React dev mode runs the effect twice and
    // aborts the first request, so failing only the first call is not enough.
    let failing = true;
    await page.route("**/api/demo/rewards", (route) =>
      failing
        ? route.fulfill({ status: 503, json: {} })
        : route.fulfill({ json: base }),
    );
    await page.goto("/demo?view=rewards");
    // Scope to the screen: Next.js keeps its own empty route announcer alert.
    await expect(
      page
        .getByRole("region", { name: "Rewards and referrals" })
        .getByRole("alert"),
    ).toHaveText("Could not load your rewards.");
    failing = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("region", { name: "Received" })).toBeVisible();
  });

  test("keyboard reaches every action in order at desktop width", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await serve(page, {
      ...base,
      feedback: { status: "eligible", coins: 10 },
      milestones: { published: true, agreed: false, learned: false },
    });
    await page.goto("/demo?view=rewards");
    await expect(page.getByRole("region", { name: "Received" })).toBeVisible();

    // Start from the screen's own Wallet link, not the one in the Shell nav.
    const screen = page.getByRole("region", { name: "Rewards and referrals" });
    await screen.getByRole("link", { name: "Wallet", exact: true }).focus();
    for (const target of [
      page.getByRole("button", { name: "Refresh rewards" }),
      page.getByRole("button", { name: "Claim feedback reward" }),
      page.getByLabel("Referral link"),
      page.getByRole("button", { name: "Copy referral link" }),
    ]) {
      await page.keyboard.press("Tab");
      await expect(target).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: /Publish your teach-and-learn profile/ }),
    ).toBeFocused();
    await noHorizontalScroll(page);
  });
});
