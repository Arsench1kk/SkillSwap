import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";

/**
 * S19 /demo?view=notifications (D6, issue #89). Real accounts cover recipient
 * scope, the read state and the Shell badge; a replaced response covers every
 * notification kind, failures and keyboard order.
 */
test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Isolated demo database required.",
);

async function actor(browser: Browser, baseURL: string, name: string) {
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 850 },
  });
  const signed = await ctx.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      name,
      email: `inbox-${randomUUID()}@example.test`,
      password: "isolated-inbox-test-only",
      activeRole: "learner",
    },
  });
  await expect(signed).toBeOK();
  return { ctx, api: ctx.request };
}

async function profile(
  api: APIRequestContext,
  displayName: string,
  teach: string,
  learn: string,
) {
  const response = await api.put("/api/demo/profile", {
    data: {
      displayName,
      city: "almaty",
      languages: ["en"],
      university: "",
      bio: "",
      teachSkills: [{ name: teach, level: "intermediate" }],
      learnSkills: [{ name: learn, level: "beginner" }],
      availability: [{ day: "mon", start: "17:00", end: "19:00" }],
      visible: true,
    },
  });
  await expect(response).toBeOK();
}

async function offerLesson(api: APIRequestContext, learn: string) {
  const match = await api.post("/api/demo/match", {
    data: { goal: `Learn ${learn}`, skill: learn },
  });
  await expect(match).toBeOK();
  const result = await match.json();
  expect(result.candidates).toHaveLength(1);
  const offer = await api.post("/api/demo/exchanges", {
    data: {
      id: randomUUID(),
      partner: result.candidates[0].id,
      match: result.id,
      skill: learn,
      kind: "LESSON",
      goal: "Complete a practical exercise.",
      allowOutsideAvailability: true,
      slots: [new Date(Date.now() + 24 * 3_600_000).toISOString()],
    },
  });
  await expect(offer).toBeOK();
  return (await offer.json()).exchange.id as string;
}

const bell = (page: Page) =>
  page.getByRole("link", { name: /^Notifications(, \d+)?$/ });

test("the recipient opens an offer from New and it moves to Earlier", async ({
  browser,
  baseURL,
}) => {
  const a = await actor(browser, baseURL!, "Inbox Sender");
  const b = await actor(browser, baseURL!, "Inbox Recipient");
  const other = await actor(browser, baseURL!, "Inbox Outsider");
  try {
    const suffix = randomUUID().slice(0, 8);
    await profile(a.api, "Inbox Sender", `Python ${suffix}`, `Figma ${suffix}`);
    await profile(
      b.api,
      "Inbox Recipient",
      `Figma ${suffix}`,
      `Python ${suffix}`,
    );
    const exchange = await offerLesson(a.api, `Figma ${suffix}`);

    // The sender has nothing: offers notify only the recipient.
    const aPage = await a.ctx.newPage();
    await aPage.goto("/demo?view=notifications");
    await expect(
      aPage.getByText(
        "Offers, messages, and exchange updates will appear here.",
      ),
    ).toBeVisible();

    // Another account cannot mark the recipient's notification as read.
    const inbox = await (await b.api.get("/api/demo/notifications")).json();
    expect(inbox.unread).toBe(1);
    await other.api.patch("/api/demo/notifications", {
      data: { id: inbox.notifications[0].id },
    });
    expect(
      (await (await b.api.get("/api/demo/notifications")).json()).unread,
    ).toBe(1);

    const page = await b.ctx.newPage();
    await page.goto("/demo?view=notifications");
    await expect(bell(page)).toHaveAccessibleName("Notifications, 1");
    const fresh = page.getByRole("region", { name: "New · 1" });
    await expect(
      fresh.getByRole("heading", { name: "New offer" }),
    ).toBeVisible();
    await expect(fresh).toContainText("With Inbox Sender");
    await expect(fresh).toContainText("Unread");
    await expect(page.getByRole("region", { name: /^Earlier/ })).toHaveCount(0);

    await fresh.getByRole("link", { name: "Review offer" }).click();
    await expect(page).toHaveURL(new RegExp(`view=exchanges&id=${exchange}$`));
    await expect(bell(page)).toHaveAccessibleName("Notifications");

    await page.goto("/demo?view=notifications");
    await expect(page.getByRole("region", { name: "New · 0" })).toContainText(
      "You have read every notification.",
    );
    const earlier = page.getByRole("region", { name: "Earlier · 1" });
    await expect(
      earlier.getByRole("heading", { name: "New offer" }),
    ).toBeVisible();
    await expect(earlier).not.toContainText("Unread");
    await expect(
      earlier.getByRole("button", { name: "Mark as read" }),
    ).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("region", { name: "Earlier · 1" }),
    ).toBeVisible();
  } finally {
    await a.ctx.close();
    await b.ctx.close();
    await other.ctx.close();
  }
});

const exchangeId = "11111111-1111-4111-8111-111111111111";
const kinds = [
  ["offer", "New offer", "Review offer", `view=exchanges&id=${exchangeId}`],
  [
    "accepted",
    "Offer accepted",
    "View agreement",
    `view=exchanges&id=${exchangeId}`,
  ],
  [
    "message",
    "New message",
    "Open message",
    `view=messages&exchange=${exchangeId}`,
  ],
  [
    "session",
    "Lesson update",
    "View lessons",
    `view=exchanges&id=${exchangeId}`,
  ],
  [
    "dispute",
    "Dispute opened",
    "View dispute",
    `view=exchanges&id=${exchangeId}`,
  ],
  [
    "resolved",
    "Dispute resolved",
    "View decision",
    `view=exchanges&id=${exchangeId}`,
  ],
  ["wallet", "Wallet update", "Open wallet", "view=wallet"],
] as const;

function inbox(read: boolean) {
  const notifications = kinds.map(([kind], index) => ({
    id: `00000000-0000-4000-8000-00000000000${index}`,
    kind,
    exchangeId: kind === "wallet" ? null : exchangeId,
    partner: kind === "wallet" ? null : "Aisha Demo",
    createdAt: new Date(Date.UTC(2026, 11, 7 - index, 9)).toISOString(),
    readAt: read ? new Date(Date.UTC(2026, 11, 8)).toISOString() : null,
  }));
  return { unread: read ? 0 : notifications.length, notifications };
}

test.describe("S19 presentation states", () => {
  test.use({ viewport: { width: 360, height: 850 } });

  test.beforeEach(async ({ page, baseURL }) => {
    const signed = await page.request.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL! },
      data: {
        name: "Inbox Demo Student",
        email: `inbox-${randomUUID()}@example.test`,
        password: "isolated-inbox-test-only",
        activeRole: "learner",
      },
    });
    await expect(signed).toBeOK();
  });

  test("every kind names its action and links to its real screen", async ({
    page,
  }) => {
    let read = false;
    await page.route("**/api/demo/notifications", (route) => {
      if (route.request().method() === "PATCH") read = true;
      return route.fulfill({ json: inbox(read) });
    });
    await page.goto("/demo?view=notifications");
    const fresh = page.getByRole("region", { name: `New · ${kinds.length}` });
    for (const [, title, action, target] of kinds) {
      const item = fresh.getByRole("listitem").filter({
        has: page.getByRole("heading", { name: title, exact: true }),
      });
      await expect(item.getByRole("link", { name: action })).toHaveAttribute(
        "href",
        `/demo?${target}`,
      );
    }
    await expect(fresh.getByText("Unread", { exact: true })).toHaveCount(
      kinds.length,
    );
    const { scroll, viewport } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: innerWidth,
    }));
    expect(scroll).toBeLessThanOrEqual(viewport);

    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(
      page.getByRole("region", { name: `Earlier · ${kinds.length}` }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Mark all as read" }),
    ).toHaveCount(0);
  });

  test("a failed read keeps the item unread and offers the action again", async ({
    page,
  }) => {
    await page.route("**/api/demo/notifications", (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 503, json: {} })
        : route.fulfill({ json: inbox(false) }),
    );
    await page.goto("/demo?view=notifications");
    await page.getByRole("button", { name: "Mark as read" }).first().click();
    await expect(
      page.getByRole("region", { name: "Notifications" }).getByRole("alert"),
    ).toHaveText("Could not update notifications. Try again.");
    await expect(
      page.getByRole("region", { name: `New · ${kinds.length}` }),
    ).toBeVisible();
  });

  test("load error offers a retry that recovers", async ({ page }) => {
    let failing = true;
    await page.route("**/api/demo/notifications", (route) =>
      failing
        ? route.fulfill({ status: 503, json: {} })
        : route.fulfill({ json: { unread: 0, notifications: [] } }),
    );
    await page.goto("/demo?view=notifications");
    await expect(
      page.getByRole("region", { name: "Notifications" }).getByRole("alert"),
    ).toHaveText("Could not load notifications.");
    failing = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(
      page.getByText(
        "Offers, messages, and exchange updates will appear here.",
      ),
    ).toBeVisible();
  });

  test("keyboard reaches each action in reading order at 1440 px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route("**/api/demo/notifications", (route) =>
      route.fulfill({ json: inbox(false) }),
    );
    await page.goto("/demo?view=notifications");
    const screen = page.getByRole("region", { name: "Notifications" });
    await screen.getByRole("button", { name: "Refresh notifications" }).focus();
    const order = [
      screen.getByRole("button", { name: "Mark all as read" }),
      screen.getByRole("link", { name: "Review offer" }),
      screen.getByRole("button", { name: "Mark as read" }).nth(0),
      screen.getByRole("link", { name: "View agreement" }),
    ];
    for (const target of order) {
      await page.keyboard.press("Tab");
      await expect(target).toBeFocused();
    }
  });
});
