import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { studioCopy } from "../../app/demo/profile-studio-copy";
import type { DemoProfileInput } from "../../src/contracts/demo-profile";
import { isLocale } from "../../src/i18n/config";
import { createTranslator } from "../../src/i18n/translate";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Requires demo profile tables in an isolated test database.",
);

const weekdays = [
  { day: "mon", start: "10:00", end: "11:00" },
  { day: "fri", start: "12:00", end: "13:00" },
  { day: "sat", start: "16:00", end: "17:00" },
] as const;

async function createProfile(
  request: APIRequestContext,
  origin: string,
  profile: DemoProfileInput,
) {
  await expect(
    await request.post("/api/auth/sign-up/email", {
      headers: { origin },
      data: {
        name: profile.displayName,
        email: `mobile-${randomUUID()}@example.test`,
        password: "isolated-mobile-acceptance-test",
        activeRole: "learner",
      },
    }),
  ).toBeOK();
  const response = await request.put("/api/demo/profile", { data: profile });
  await expect(response).toBeOK();
  return (await response.json()).profile.id as string;
}

test("Profile Studio can add to an empty day, validate, discard, and save", async ({
  page,
  context,
  baseURL,
}, info) => {
  if (!baseURL) throw new Error("Missing isolated app URL");
  const viewport = info.project.use.viewport ?? { width: 360, height: 850 };
  await page.setViewportSize(viewport);
  const lang = process.env.SKILLSWAP_MOBILE_TEST_LOCALE;
  const locale = isLocale(lang) ? lang : "en";
  const t = createTranslator(locale);
  const copy = studioCopy[locale];
  await context.addCookies([
    { name: "skillswap-locale", value: locale, url: baseURL },
  ]);
  const displayName = "Mobile scheduling fixture";
  const exact = (name: string) => ({ name, exact: true });
  const teach = `Python ${randomUUID().slice(0, 8)}`;
  const learn = `SQL ${randomUUID().slice(0, 8)}`;
  const profile: DemoProfileInput = {
    displayName,
    city: "almaty",
    university: "",
    bio: "",
    languages: ["en", "ru", "kk"],
    teachSkills: [{ name: teach, level: "advanced" }],
    learnSkills: [{ name: learn, level: "beginner" }],
    availability: [...weekdays],
    visible: true,
  };
  const profileId = await createProfile(context.request, baseURL, profile);
  const chooseTuesday = async () => {
    await page.getByRole("button", exact(t("demoProfileAvailability"))).click();
    await page.getByRole("button", exact(t("demoProfileTuesday"))).click();
  };
  const snapshot = async (state: string, element = page.locator("html")) => {
    const target = process.env.SKILLSWAP_MOBILE_EVIDENCE;
    if (!target) return;
    const file = `${target}/${state}-${info.project.name}-${locale}.png`;
    if (state === "baseline" || state === "empty" || state === "persisted") {
      await page
        .getByRole("heading", exact(t("demoProfileTuesday")))
        .scrollIntoViewIfNeeded();
      await page.screenshot({ path: file, animations: "disabled" });
    } else {
      await element.screenshot({ path: file, animations: "disabled" });
    }
  };
  await page.goto("/demo?view=profile");
  await chooseTuesday();
  const add = page.getByRole("button", exact(t("demoProfileAddWindow")));
  await expect(page.getByText(copy.noWindows, { exact: true })).toBeVisible();
  if (process.env.SKILLSWAP_MOBILE_BASELINE === "true") {
    await expect(add).toHaveCount(0);
    await snapshot("baseline");
    return;
  }
  await expect(add).toBeEnabled();
  await snapshot("empty");
  const dayButtons = page
    .getByRole("group", exact(t("demoProfileDay")))
    .getByRole("button");
  await expect(dayButtons).toHaveCount(7);
  for (const day of await dayButtons.all()) {
    const box = await day.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  const bounds = await add.boundingBox();
  expect(bounds?.height).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(viewport.width);
  const dialog = page.getByRole("dialog");
  const start = dialog.getByLabel(t("demoProfileStart"), { exact: true });
  const end = dialog.getByLabel(t("demoProfileEnd"), { exact: true });
  const done = dialog.getByRole("button", exact(copy.done));
  const setTimes = async (from: string, to: string) => {
    await start.fill(from);
    await end.fill(to);
  };
  const row = (times: string) =>
    page
      .getByRole(
        "button",
        exact(`${copy.edit} ${t("demoProfileTuesday")} ${times}`),
      )
      .last();

  if (info.project.use.hasTouch) await add.tap();
  else await add.click();
  await expect(dialog).toBeVisible();
  await snapshot("time-dialog", dialog);
  await setTimes("18:00", "17:00");
  await done.click();
  await expect(dialog.getByRole("alert")).toHaveText(
    t("demoProfileWindowOrder"),
  );
  await setTimes("17:00", "18:00");
  await done.click();
  await expect(dialog).toBeHidden();
  await expect(row("17:00–18:00")).toBeVisible();

  await add.focus();
  await expect(add).toBeFocused();
  await page.keyboard.press("Enter");
  await setTimes("17:30", "18:30");
  await done.click();
  await expect(dialog.getByRole("alert")).toHaveText(
    t("demoProfileWindowOverlap"),
  );
  await setTimes("19:00", "20:00");
  await done.click();
  await expect(row("19:00–20:00")).toBeVisible();

  await row("17:00–18:00").click();
  await setTimes("17:10", "18:10");
  await dialog.getByRole("button", exact(copy.close)).click();
  await expect(row("17:00–18:00")).toBeVisible();
  await row("17:00–18:00").click();
  await setTimes("17:10", "18:10");
  await done.click();
  await expect(row("17:10–18:10")).toBeVisible();

  // The per-day limit should not remove the affordance or affect other days.
  await add.click();
  await setTimes("20:00", "21:00");
  await done.click();
  await expect(add).toBeDisabled();
  await expect(
    page.getByText(t("demoProfileWindowDayLimit"), { exact: true }),
  ).toBeVisible();
  await row("20:00–21:00").click();
  await dialog.getByRole("button", exact(t("demoProfileRemove"))).click();
  await expect(row("20:00–21:00")).toHaveCount(0);
  await expect(add).toBeEnabled();

  const draftAvailability = (
    await (await page.request.get("/api/demo/profile")).json()
  ).profile.availability;
  expect(draftAvailability).toEqual(weekdays);
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/demo/profile") &&
      response.request().method() === "PUT",
  );
  await page.getByRole("button", exact(t("demoProfileSave"))).click();
  expect((await saved).ok()).toBe(true);
  await page.waitForURL(/view=me/);
  await page.goto("/demo?view=profile");
  await page.reload();
  await chooseTuesday();
  await expect(row("17:10–18:10")).toBeVisible();
  await expect(row("19:00–20:00")).toBeVisible();
  await snapshot("persisted");

  await add.click();
  await setTimes("21:00", "22:00");
  await done.click();
  await expect(row("21:00–22:00")).toBeVisible();
  await page.getByRole("link", exact(copy.cancel)).click();
  const leave = {
    en: "Leave without saving",
    ru: "Выйти без сохранения",
    kk: "Сақтамай шығу",
  };
  await dialog.getByRole("button", exact(leave[locale])).click();
  await page.waitForURL(/view=me/);
  await page.goto("/demo?view=profile");
  await chooseTuesday();
  await expect(row("21:00–22:00")).toHaveCount(0);

  const availability = (
    await (await page.request.get("/api/demo/profile")).json()
  ).profile.availability;
  expect(availability).toHaveLength(5);
  await expect(
    await page.request.put("/api/demo/profile", {
      data: {
        ...profile,
        availability: [
          ...availability,
          { day: "tue", start: "17:45", end: "18:05" },
        ],
      },
    }),
  ).not.toBeOK();

  const second = await page
    .context()
    .browser()!
    .newContext({ baseURL, viewport });
  try {
    await createProfile(second.request, baseURL, {
      ...profile,
      displayName: "Mobile scheduling partner",
      teachSkills: [{ name: learn, level: "advanced" }],
      learnSkills: [{ name: teach, level: "beginner" }],
      availability: [{ day: "tue", start: "17:00", end: "21:00" }],
    });
    const publicPage = await second.newPage();
    await publicPage.goto(`/demo?view=explore&profile=${profileId}`);
    await expect(
      publicPage.getByRole("heading", exact(displayName)),
    ).toBeVisible();
    const schedule = publicPage.getByRole("region", exact("Availability"));
    await expect(schedule.getByText("17:10–18:10 / 19:00–20:00")).toBeVisible();
    await expect(schedule.getByText(/UTC\+5/)).toBeVisible();

    const matchResponse = await page.request.post("/api/demo/match", {
      data: { goal: `Learn ${learn}`, skill: learn, mode: "local" },
    });
    await expect(matchResponse).toBeOK();
    const match = await matchResponse.json();
    expect(match.candidates).toHaveLength(1);
    const selection = {
      partner: match.candidates[0].id,
      match: match.id,
      skill: learn,
    };
    const preview = await page.request.get("/api/demo/offer-preview", {
      params: selection,
    });
    await expect(preview).toBeOK();
    const { suggestedSlots } = (await preview.json()) as {
      suggestedSlots: string[];
    };
    const almaty = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Almaty",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    expect(suggestedSlots.length).toBeGreaterThanOrEqual(2);
    for (const slot of suggestedSlots)
      expect(almaty.format(new Date(slot))).toMatch(
        /^Tue,? (17:(?:1\d|2[0-5])|19:(?:0\d|1[0-5]))$/,
      );
    const submit = (kind: "SWAP" | "LESSON", slots: string[]) =>
      page.request.post("/api/demo/exchanges", {
        data: {
          ...selection,
          id: randomUUID(),
          kind,
          goal: "Build one practice exercise.",
          slots,
        },
      });
    const outside = new Date(
      Date.parse(suggestedSlots[0]) + 86_400_000,
    ).toISOString();
    for (const kind of ["SWAP", "LESSON"] as const) {
      const response = await submit(
        kind,
        kind === "SWAP" ? [outside, suggestedSlots[1]] : [outside],
      );
      expect(response.status()).toBe(409);
      expect(await response.json()).toEqual({ error: "outside_availability" });
    }
    for (const kind of ["SWAP", "LESSON"] as const) {
      const response = await submit(
        kind,
        kind === "SWAP"
          ? [suggestedSlots[0], suggestedSlots.at(-1)!]
          : [suggestedSlots[0]],
      );
      await expect(response).toBeOK();
      const { exchange } = await response.json();
      expect(exchange.kind).toBe(kind);
      expect(
        exchange.lessons.every(
          (lesson: { outsideAvailability: boolean }) =>
            !lesson.outsideAvailability,
        ),
      ).toBe(true);
    }
  } finally {
    await second.close();
  }
});
