import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createFixturePool } from "../support/database";

/**
 * Issue #90 release matrix in EN, RU and KK at 360, 390, 768 and 1440 px with
 * reduced motion: the public entry and auth pages, every student view of the
 * demo Shell and the reviewer views. Each page must render its heading in the
 * chosen language, keep `lang` in sync, show no raw catalog keys or ICU date
 * fallback and never scroll horizontally. Run per RELEASE_QA on an isolated
 * database; CI skips it because the demo is not enabled there.
 */
test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Isolated demo database required.",
);

const publicPages = ["/", "/login", "/signup?entry=demo", "/forgot-password"];
const studentViews = [
  "home",
  "explore",
  "match",
  "sessions",
  "exchanges",
  "messages",
  "notifications",
  "wallet",
  "rewards",
  "me",
  "settings",
];
const reviewerViews = ["trust", "disputes", "analytics"];
const widths = [360, 390, 768, 1440] as const;
const locales = ["en", "ru", "kk"] as const;

// A rendered catalog key such as `demoWalletTitle` means a missing lookup.
const rawKey = /\b(?:demo|prototype|onboarding|request|kit|auth)[A-Z]\w+\b/;
// Chrome lacks Kazakh ICU date names and falls back to "M12 11, Fri".
const icuFallback = /\bM(?:[1-9]|1[0-2]) \d{1,2},/;

test.use({ reducedMotion: "reduce" });

// Better Auth keys its rate limit by client IP, and its window only resets
// after ten idle seconds, so one local IP running the whole matrix eventually
// receives 429 for get-session. Each run stands for a separate visitor, so it
// gets its own documentation-range address (RFC 5737).
let client = 0;
function nextAddress() {
  client += 1;
  return `198.51.${100 + Math.floor(client / 250)}.${client % 250}`;
}

async function prepare(
  page: Page,
  context: BrowserContext,
  baseURL: string,
  locale: string,
  width: number,
  address: string,
) {
  test.setTimeout(120_000);
  await context.setExtraHTTPHeaders({ "x-forwarded-for": address });
  await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
  await context.addCookies([
    { name: "skillswap-locale", value: locale, url: baseURL },
  ]);
  // Name failing calls in the report instead of only a missing heading.
  const failures: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 400) {
      failures.push(`${response.status()} ${new URL(response.url()).pathname}`);
    }
  });
  page.on("requestfailed", (request) => {
    failures.push(`${request.failure()?.errorText} ${request.url()}`);
  });
  return failures;
}

async function signUp(page: Page, baseURL: string) {
  const email = `matrix-${randomUUID()}@example.test`;
  const signed = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: {
      name: "Matrix Demo Student",
      email,
      password: "isolated-matrix-test-only",
      activeRole: "learner",
    },
  });
  await expect(signed).toBeOK();
  return email;
}

async function checkPage(
  page: Page,
  path: string,
  locale: string,
  failures: string[],
) {
  await test.step(path, async () => {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(
      page.getByRole("heading", { level: 1 }).first(),
      `${path} heading; failed calls: ${failures.join(", ") || "none"}`,
    ).toBeVisible();
    // Measure after the page has fetched its data and rendered it.
    await page.waitForLoadState("networkidle");
    const { scroll, viewport, text } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      text: document.body.innerText,
    }));
    expect(scroll, `${path} horizontal scroll`).toBeLessThanOrEqual(viewport);
    expect(text, `${path} raw catalog key`).not.toMatch(rawKey);
    expect(text, `${path} untranslated date`).not.toMatch(icuFallback);
  });
}

const viewPath = (view: string) =>
  view === "home" ? "/demo" : `/demo?view=${view}`;

for (const locale of locales) {
  for (const width of widths) {
    const visitor = nextAddress();
    const student = nextAddress();
    const reviewer = nextAddress();

    test(`${locale} at ${width} px: public entry and auth pages`, async ({
      page,
      context,
      baseURL,
    }) => {
      const failures = await prepare(
        page,
        context,
        baseURL!,
        locale,
        width,
        visitor,
      );
      for (const path of publicPages)
        await checkPage(page, path, locale, failures);
    });

    test(`${locale} at ${width} px: every student view`, async ({
      page,
      context,
      baseURL,
    }) => {
      const failures = await prepare(
        page,
        context,
        baseURL!,
        locale,
        width,
        student,
      );
      await signUp(page, baseURL!);
      for (const view of studentViews)
        await checkPage(page, viewPath(view), locale, failures);
    });

    test(`${locale} at ${width} px: reviewer views`, async ({
      page,
      context,
      baseURL,
    }) => {
      const failures = await prepare(
        page,
        context,
        baseURL!,
        locale,
        width,
        reviewer,
      );
      const email = await signUp(page, baseURL!);
      const pool = createFixturePool();
      try {
        await pool.query(
          'insert into demo_admins (account_id) select id from "user" where email = $1',
          [email],
        );
      } finally {
        await pool.end();
      }
      for (const view of reviewerViews)
        await checkPage(page, viewPath(view), locale, failures);
    });
  }
}
