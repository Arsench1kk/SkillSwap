import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const settings = "/demo?view=settings&section=language";
const cookieName = "skillswap-locale";

test("Settings saves a guest choice that server-rendered pages can read", async ({
  page,
  context,
}) => {
  await page.goto(settings);
  await page.getByRole("button", { name: "Русский", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Язык сохранён");
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  expect(
    (await context.cookies()).find((c) => c.name === cookieName)?.value,
  ).toBe("ru");
  await page.goto("/privacy");
  await expect(page.getByRole("main")).toHaveAttribute("lang", "ru");
});

test("the browser language applies to the first visit and the device setting takes precedence", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    locale: "kk-KZ",
    javaScriptEnabled: false,
  });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "kk");
    await expect(page.locator('button[name="locale"]')).toHaveCount(0);

    const response = await context.request.post("/api/locale", {
      form: { locale: "en", next: settings },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(response.headers().location).toContain(settings);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  } finally {
    await context.close();
  }
});

test("the signed-in choice survives reload and a new device while its guest choice stays separate", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = `locale-${randomUUID()}@example.test`;
  const password = "isolated-locale-fixture-only";
  await expect(
    await page.request.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL! },
      data: { name: "Locale Demo", email, password },
    }),
  ).toBeOK();
  await page.goto(settings);
  await page.getByRole("button", { name: "Қазақша", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Тіл сақталды");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Қазақша", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  const other = await browser.newContext({ baseURL, locale: "ru-RU" });
  try {
    const second = await other.newPage();
    await second.goto("/");
    await expect(second.locator("html")).toHaveAttribute("lang", "ru");
    await expect(
      await second.request.post("/api/auth/sign-in/email", {
        headers: { origin: baseURL! },
        data: { email, password },
      }),
    ).toBeOK();
    await second.goto(settings);
    await expect(
      second.getByRole("button", { name: "Қазақша", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await second.goto("/");
    await expect(second.locator("html")).toHaveAttribute("lang", "kk");
    await expect(
      await second.request.post("/api/auth/sign-out", {
        headers: { origin: baseURL! },
        data: {},
      }),
    ).toBeOK();
    await second.goto("/");
    await expect(second.locator("html")).toHaveAttribute("lang", "ru");
  } finally {
    await other.close();
  }
});

test("the language endpoint refuses external redirects", async ({
  request,
}) => {
  const response = await request.post("/api/locale", {
    form: { locale: "ru", next: "//evil.example/path" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  expect(new URL(response.headers().location).host).not.toBe("evil.example");
});
