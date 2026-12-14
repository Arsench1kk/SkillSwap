import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { DemoProfileInput } from "../../src/contracts/demo-profile";

test.skip(
  process.env.SKILLSWAP_PRODUCT_DEMO !== "true",
  "Requires isolated course-demo profile tables.",
);

test("first chapter keeps an account draft private and awards each grant once", async ({
  browser,
  request,
  baseURL,
}) => {
  if (!baseURL) throw new Error("A local demo base URL is required.");
  const endpoint = "/api/demo/onboarding";
  expect((await request.get(endpoint)).status()).toBe(401);
  const owner = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 820 },
  });
  const visitor = await browser.newContext({ baseURL });
  const name = "First Chapter Test";
  const email = `chapter-${randomUUID()}@example.test`;
  const password = "isolated-onboarding-test-only";
  const credentials = { email, password };
  const profile: DemoProfileInput = {
    displayName: name,
    city: "almaty",
    university: "",
    bio: "",
    languages: ["en"],
    teachSkills: [{ name: "Python", level: "intermediate" }],
    learnSkills: [{ name: "Figma", level: "beginner" }],
    availability: [{ day: "mon", start: "17:00", end: "18:00" }],
    visible: false,
    bannerTheme: "pearl",
  };

  try {
    await expect(
      await owner.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL },
        data: { ...credentials, name },
      }),
    ).toBeOK();
    await expect(
      await visitor.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL },
        data: {
          name: "Separate chapter account",
          email: `other-chapter-${randomUUID()}@example.test`,
          password,
        },
      }),
    ).toBeOK();

    const a = await owner.newPage();
    await a.goto("/demo");
    await expect(
      a.getByRole("heading", { name: "Let’s make it yours" }),
    ).toBeVisible();
    await expect(a.getByLabel("Your name")).toHaveValue(name);
    await expect(
      a.getByRole("navigation", { name: "Workspace navigation" }),
    ).toHaveCount(0);
    await a
      .getByRole("combobox", { name: "City", exact: true })
      .selectOption("almaty");
    await a.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(
      a.getByRole("heading", { name: "Knowledge grows together" }),
    ).toBeVisible();
    await a.reload();
    await expect(
      a.getByRole("heading", { name: "Knowledge grows together" }),
    ).toBeVisible();

    expect(await (await visitor.request.get(endpoint)).json()).toEqual({
      draft: null,
    });
    const firstDraft = await (await owner.request.get(endpoint)).json();
    expect(firstDraft.draft).toMatchObject({
      step: 1,
      profile: { displayName: name, city: "almaty" },
    });
    expect(firstDraft.draft.profile).not.toHaveProperty("password");

    await a.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(a).toHaveURL("/");
    await expect(
      await owner.request.post("/api/auth/sign-in/email", {
        headers: { origin: baseURL },
        data: credentials,
      }),
    ).toBeOK();
    await a.goto("/demo");
    await expect(
      a.getByRole("heading", { name: "Knowledge grows together" }),
    ).toBeVisible();

    const [result, repeat] = await Promise.all([
      owner.request.post(endpoint, { data: profile }),
      owner.request.post(endpoint, { data: { ...profile, displayName: name } }),
    ]);
    await expect(result).toBeOK();
    await expect(repeat).toBeOK();
    const data = await result.json();
    expect((await repeat.json()).profile.id).toBe(data.profile.id);
    expect(await (await owner.request.get(endpoint)).json()).toEqual({
      draft: null,
    });
    expect(
      (await owner.request.put(endpoint, { data: firstDraft.draft })).status(),
    ).toBe(409);

    await expect(
      await owner.request.put("/api/demo/profile", {
        data: { ...profile, bio: "My editable bio" },
      }),
    ).toBeOK();
    const stale = await owner.request.post(endpoint, { data: profile });
    expect((await stale.json()).profile.bio).toBe("My editable bio");

    const readWallet = async () =>
      (await owner.request.get("/api/demo/wallet")).json();
    for (const wallet of await Promise.all([readWallet(), readWallet()])) {
      expect(wallet.available).toBe(320);
      expect(
        wallet.history.filter(
          ({ kind }: { kind: string }) => kind === "welcome",
        ),
      ).toHaveLength(1);
      expect(
        wallet.history.filter(
          ({ kind }: { kind: string }) => kind === "profile_reward",
        ),
      ).toHaveLength(1);
    }
    await a.reload();
    await expect(
      a.getByRole("heading", { name: "Your learning goals" }),
    ).toBeVisible();
    await expect(
      a.getByRole("heading", { name: "Your journey begins" }),
    ).toHaveCount(0);
  } finally {
    await owner.close();
    await visitor.close();
  }
});
