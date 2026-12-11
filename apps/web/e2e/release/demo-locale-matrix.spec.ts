import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

/**
 * Issue #90 release matrix: every student view of the demo Shell in EN, RU
 * and KK at 360, 390, 768 and 1440 px with reduced motion. Each view must
 * render its heading in the chosen language, keep `lang` in sync, show no raw
 * catalog keys and never scroll horizontally. Run per DEMO_RUNBOOK on an
 * isolated database; CI skips it because the demo is not enabled there.
 */
test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Isolated demo database required.",
);

const views = [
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
] as const;
const widths = [360, 390, 768, 1440] as const;
const locales = ["en", "ru", "kk"] as const;

// A rendered catalog key such as `demoWalletTitle` means a missing lookup.
const rawKey = /\b(?:demo|prototype|onboarding|request|kit)[A-Z]\w+\b/;
// Chrome lacks Kazakh ICU date names and falls back to "M12 11, Fri".
const icuFallback = /\bM(?:[1-9]|1[0-2]) \d{1,2},/;

test.use({ reducedMotion: "reduce" });

let client = 0;
for (const locale of locales) {
  for (const width of widths) {
    // Better Auth keys its rate limit by client IP, and its window only
    // resets after ten idle seconds, so one local IP running the whole matrix
    // eventually receives 429 for get-session. Each run is a separate student,
    // so it gets its own documentation-range address (RFC 5737).
    const address = `198.51.100.${++client}`;
    test(`${locale} at ${width} px: every view fits and is translated`, async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      await context.setExtraHTTPHeaders({ "x-forwarded-for": address });
      await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
      await context.addCookies([
        { name: "skillswap-locale", value: locale, url: baseURL! },
      ]);
      const signed = await page.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL! },
        data: {
          name: "Matrix Demo Student",
          email: `matrix-${randomUUID()}@example.test`,
          password: "isolated-matrix-test-only",
          activeRole: "learner",
        },
      });
      await expect(signed).toBeOK();

      // Name failing API calls in the report instead of only a missing heading.
      const failures: string[] = [];
      page.on("response", (response) => {
        if (response.url().includes("/api/") && response.status() >= 400) {
          failures.push(
            `${response.status()} ${new URL(response.url()).pathname}`,
          );
        }
      });
      page.on("requestfailed", (request) => {
        failures.push(`${request.failure()?.errorText} ${request.url()}`);
      });
      page.on("console", (message) => {
        if (message.type() === "error")
          failures.push(`console ${message.text()}`);
      });

      for (const view of views) {
        await test.step(view, async () => {
          await page.goto(view === "home" ? "/demo" : `/demo?view=${view}`);
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await expect(
            page.getByRole("heading", { level: 1 }),
            `${view} heading; failed API calls: ${failures.join(", ") || "none"}`,
          ).toBeVisible();
          // Measure after the view has fetched its data and rendered it.
          await page.waitForLoadState("networkidle");

          const { scroll, viewport, text } = await page.evaluate(() => ({
            scroll: document.documentElement.scrollWidth,
            viewport: window.innerWidth,
            text: document.body.innerText,
          }));
          expect(scroll, `${view} horizontal scroll`).toBeLessThanOrEqual(
            viewport,
          );
          expect(text, `${view} raw catalog key`).not.toMatch(rawKey);
          expect(text, `${view} untranslated date`).not.toMatch(icuFallback);
        });
      }
    });
  }
}
