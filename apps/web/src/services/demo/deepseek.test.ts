import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { demoGeneratedLearningAdvice } from "@/src/contracts/demo-ai";
import {
  companionDiagramKind,
  companionResponse,
} from "@/src/contracts/demo-companion";

const mock = vi.hoisted(() => ({
  limit: vi.fn(),
  fetch: vi.fn(),
  hostedAccess: vi.fn(),
  hostedReserve: vi.fn(),
  reconcile: vi.fn(),
}));
vi.mock("@/src/db/client", () => ({ db: {} }));
vi.mock("@/src/domain/rate-limit", () => ({
  allowRateLimitedAttempt: mock.limit,
}));

vi.mock("./hosted-ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./hosted-ai")>()),
  canUseHostedLiveAi: mock.hostedAccess,
  reserveHostedUsage: mock.hostedReserve,
  reconcileHostedAiAttempt: mock.reconcile,
}));

import { demoAiJson } from "./deepseek";
import { inspectDeepSeekCompletion } from "./deepseek-completion";
import { interpretLearningGoal } from "./matching";
import { findDemoMatches } from "./ai-matching";
import { demoMatchInput } from "@/src/contracts/demo-match";
import type {
  DemoProfile,
  DemoPublicProfile,
} from "@/src/contracts/demo-profile";

const schema = z.strictObject({ skill: z.enum(["Figma", "SQL"]) });
const base = {
  flow: "match" as const,
  locale: "en" as const,
  mode: "live" as const,
  instruction: "Return a JSON catalog skill.",
  data: { goal: "Design an app screen", skills: ["Figma", "SQL"] },
  schema,
};

function envelope(content: unknown, finish = "stop") {
  return {
    model: "deepseek-flash",
    usage: { prompt_tokens: 267, completion_tokens: 210, total_tokens: 477 },
    choices: [
      {
        finish_reason: finish,
        message: { content, reasoning_content: "private reasoning marker" },
      },
    ],
  };
}

function completion(content: unknown, finish = "stop") {
  return Response.json(envelope(content, finish));
}

const plan = {
  focus: "Build a component",
  steps: ["Prepare", "Create one variant", "Verify"],
  outcome: "Demonstrate the two states",
};
const planRequest = {
  ...base,
  flow: "learning-plan" as const,
  schema: demoGeneratedLearningAdvice,
};
const diagram = {
  title: "Component states",
  body: "Draw these steps in order.",
  kind: "flowchart",
  items: ["Create the component", "Add a variant"],
};

beforeEach(() => {
  vi.stubEnv("DEEPSEEK_API_KEY", "unit-key");
  vi.stubEnv("SKILLSWAP_AI_MODE", "live");
  vi.stubEnv("SKILLSWAP_PRODUCT_DEMO", "true");
  vi.stubEnv("SKILLSWAP_HOSTED_COURSE", "false");
  vi.stubEnv("SKILLSWAP_DATA_ORIGIN", "rehearsal");
  vi.stubEnv(
    "DATABASE_URL",
    "postgres://fixture@127.0.0.1:55498/skillswap_demo_test_mock",
  );
  vi.stubGlobal("fetch", mock.fetch);
  mock.fetch.mockReset();
  mock.limit.mockReset().mockResolvedValue(true);
  mock.hostedAccess.mockReset().mockResolvedValue(true);
  mock.hostedReserve.mockReset().mockResolvedValue({ allowed: true });
  mock.reconcile.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("DeepSeek JSON Output for the course demo", () => {
  it("asks for bounded JSON and coalesces cached requests within the same account", async () => {
    mock.fetch.mockResolvedValueOnce(completion('{"skill":"Figma"}'));
    const request = { ...base, accountId: "cache-account" };
    const result = { mode: "live", value: { skill: "Figma" } };
    expect(
      await Promise.all([demoAiJson(request), demoAiJson(request)]),
    ).toEqual([result, result]);
    expect(await demoAiJson(request)).toEqual(result);
    expect(mock.limit).toHaveBeenCalledTimes(2);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = mock.fetch.mock.calls[0];
    expect(url).toBe("https://api.deepseek.com/chat/completions");
    expect(options.headers.Authorization).toBe("Bearer unit-key");
    expect(options.body).not.toContain("unit-key");
    expect(options.body).not.toContain("cache-account");
    expect(JSON.parse(options.body)).toMatchObject({
      model: "deepseek-flash",
      response_format: { type: "json_object" },
      max_tokens: 650,
      thinking: { type: "disabled" },
    });
    mock.fetch.mockResolvedValueOnce(completion('{"skill":"SQL"}'));
    expect(
      await demoAiJson({ ...request, accountId: "different-account" }),
    ).toEqual({ mode: "live", value: { skill: "SQL" } });
  });

  it("accepts a complete plan using the final content only", async () => {
    const body = JSON.stringify(plan);
    mock.fetch.mockResolvedValueOnce(completion(body));
    expect(
      await demoAiJson({ ...planRequest, accountId: "valid-plan" }),
    ).toEqual({
      mode: "live",
      value: plan,
    });
    expect(console.info).toHaveBeenCalledWith(
      "[demo-ai] accepted structured response",
      {
        flow: "learning-plan",
        model: "deepseek-flash",
        providerModel: "deepseek-flash",
        finishReason: "stop",
        contentBytes: Buffer.byteLength(body),
        usage: {
          prompt_tokens: 267,
          completion_tokens: 210,
          total_tokens: 477,
        },
      },
    );
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(
      "private reasoning marker",
    );
  });

  it.each([
    ["spaces", "   ", "stop", "EMPTY_RESPONSE"],
    ["null", null, "stop", "EMPTY_RESPONSE"],
    ["invalid JSON", "private-answer-marker {", "stop", "INVALID_JSON"],
    ["cut off", '{"focus":"partial', "length", "TRUNCATED_RESPONSE"],
    ["valid prefix", JSON.stringify(plan), "length", "TRUNCATED_RESPONSE"],
    [
      "missing steps",
      JSON.stringify({ focus: plan.focus }),
      "stop",
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "missing outcome",
      JSON.stringify({ focus: plan.focus, steps: plan.steps }),
      "stop",
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "wrong type",
      JSON.stringify({ ...plan, steps: "first step" }),
      "stop",
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "wrong count",
      JSON.stringify({ ...plan, steps: ["Step 1", "Step 2"] }),
      "stop",
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "oversized step",
      JSON.stringify({
        ...plan,
        steps: ["Prepare", "private-answer-marker ".repeat(12), "Verify"],
      }),
      "stop",
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "unknown private field",
      JSON.stringify({ ...plan, "private-answer-marker": true }),
      "stop",
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "unsafe text",
      JSON.stringify({
        ...plan,
        outcome: "https://example.invalid/private-answer-marker",
      }),
      "stop",
      "UNSUPPORTED_CONTENT",
    ],
    ["content filtered", null, "content_filter", "UNSUPPORTED_CONTENT"],
    [
      "unexpected finish",
      JSON.stringify(plan),
      "tool_calls",
      "INCOMPLETE_RESPONSE",
    ],
  ])("reports local fallback for %s", async (label, value, finish, reason) => {
    mock.fetch.mockResolvedValueOnce(completion(value, finish));
    expect(await demoAiJson({ ...planRequest, accountId: label })).toEqual({
      mode: "local",
      fallback: "invalid_response",
    });
    expect(console.warn).toHaveBeenCalledWith(
      "[demo-ai] provider fallback",
      expect.objectContaining({
        flow: "learning-plan",
        model: "deepseek-flash",
        reason,
        finishReason: finish,
      }),
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "private-answer-marker",
    );
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });

  it("logs known validation paths without text, unexpected keys or raw values", () => {
    expect(
      inspectDeepSeekCompletion(
        envelope(JSON.stringify({ ...plan, steps: ["First", 7, "Third"] })),
        demoGeneratedLearningAdvice,
      ),
    ).toMatchObject({
      reason: "SCHEMA_VALIDATION_FAILED",
      issues: [{ code: "invalid_type", path: ["steps", 1] }],
    });
    expect(
      inspectDeepSeekCompletion({ choices: [] }, demoGeneratedLearningAdvice),
    ).toMatchObject({ reason: "EMPTY_RESPONSE" });
  });

  it.each([
    ["no final content", null, "EMPTY_RESPONSE"],
    [
      "unsupported kind",
      JSON.stringify({ ...diagram, kind: "html" }),
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "invalid items",
      JSON.stringify({ ...diagram, items: [12, null] }),
      "SCHEMA_VALIDATION_FAILED",
    ],
    [
      "unsafe board label",
      JSON.stringify({ ...diagram, items: ["@private", "Add a variant"] }),
      "UNSUPPORTED_CONTENT",
    ],
  ])("rejects Companion or Board output with %s", (_, content, reason) => {
    expect(
      inspectDeepSeekCompletion(envelope(content), companionResponse),
    ).toMatchObject({ reason });
  });

  it("validates a Companion answer and a Board Proposal under the shared schema", () => {
    const answer = { ...diagram, kind: "explanation" };
    for (const value of [answer, diagram]) {
      expect(
        inspectDeepSeekCompletion(
          envelope(JSON.stringify(value)),
          companionResponse,
        ),
      ).toMatchObject({ value });
    }
  });

  it("protects the budget and skips requests when forced offline", async () => {
    mock.limit.mockResolvedValueOnce(false);
    expect(await demoAiJson({ ...base, accountId: "over-limit" })).toEqual({
      mode: "local",
      fallback: "limit",
    });
    expect(
      await demoAiJson({ ...base, accountId: "opted-local", mode: "local" }),
    ).toEqual({ mode: "local" });
    vi.stubEnv("SKILLSWAP_AI_MODE", "demo");
    expect(await demoAiJson({ ...base, accountId: "forced-local" })).toEqual({
      mode: "local",
      fallback: "configuration",
    });
    expect(mock.fetch).not.toHaveBeenCalled();
    expect(mock.limit).toHaveBeenCalledTimes(1);
  });

  it("requires explicit rehearsal mode and rejects oversized contexts before calling the provider", async () => {
    expect(
      await demoAiJson({
        ...base,
        accountId: "oversized",
        data: { goal: "x".repeat(8_193) },
      }),
    ).toEqual({ mode: "local", fallback: "unavailable" });
    vi.stubEnv("SKILLSWAP_AI_MODE", "");
    expect(await demoAiJson({ ...base, accountId: "no-opt-in" })).toEqual({
      mode: "local",
      fallback: "configuration",
    });
    vi.stubEnv("SKILLSWAP_AI_MODE", "live");
    vi.stubEnv("SKILLSWAP_HOSTED_COURSE", "true");
    expect(await demoAiJson({ ...base, accountId: "hosted" })).toEqual({
      mode: "local",
      fallback: "configuration",
    });
    expect(mock.limit).not.toHaveBeenCalled();
    expect(mock.fetch).not.toHaveBeenCalled();
  });

  it.each([
    [
      "request timeout",
      () =>
        Promise.reject(
          new DOMException("private timeout detail", "TimeoutError"),
        ),
      "REQUEST_TIMEOUT",
    ],
    [
      "transport failure",
      () => Promise.reject(new Error("private transport detail")),
      "PROVIDER_ERROR",
    ],
    [
      "unavailable provider",
      () =>
        Promise.resolve(new Response("private error body", { status: 503 })),
      "PROVIDER_ERROR",
    ],
    [
      "invalid envelope",
      () => Promise.resolve(new Response("private error body")),
      "INVALID_ENVELOPE",
    ],
    [
      "timeout reading envelope",
      () =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.reject(
              new DOMException("private timeout detail", "TimeoutError"),
            ),
        }),
      "REQUEST_TIMEOUT",
    ],
  ])("falls back once for %s", async (label, implementation, reason) => {
    mock.fetch.mockImplementationOnce(implementation);
    expect(await demoAiJson({ ...base, accountId: label })).toEqual({
      mode: "local",
      fallback:
        reason === "INVALID_ENVELOPE" ? "invalid_response" : "unavailable",
    });
    expect(console.warn).toHaveBeenCalledWith(
      "[demo-ai] provider fallback",
      expect.objectContaining({ reason }),
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "private",
    );
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });

  it("supports demo aliases only for skills in the current catalog", () => {
    expect(
      interpretLearningGoal("I teach Python and want to design an app screen", [
        "Python",
        "Figma",
      ]),
    ).toBe("Figma");
    expect(
      interpretLearningGoal("I teach Python and want to design an app screen", [
        "Python",
      ]),
    ).toBeNull();
  });
});

describe("hosted DeepSeek admission", () => {
  function hosted() {
    for (const [name, value] of Object.entries({
      NODE_ENV: "production",
      SKILLSWAP_HOSTED_COURSE: "true",
      SKILLSWAP_DATA_ORIGIN: "real_pilot",
      AUTH_REQUIRE_EMAIL_VERIFICATION: "true",
      AUTH_DEV_SKIP_EMAIL_VERIFICATION: "false",
      BETTER_AUTH_SECRET: "test-only-placeholder".repeat(2),
      BETTER_AUTH_URL: "https://skillswap.example.test",
      NEXT_PUBLIC_APP_URL: "https://skillswap.example.test",
      DATABASE_URL: "postgres://fixture:fixture@postgres.example.test/course",
      SKILLSWAP_DATABASE_CA_FILE: "/fixture/rds-ca.pem",
      AUTH_EMAIL_FROM: "no-reply@example.test",
      RESEND_API_KEY: "fixture",
      SKILLSWAP_HOSTED_AI_ACCOUNT_IDS: "approved-test",
      SKILLSWAP_HOSTED_AI_FEATURES: "match,learning-plan",
      SKILLSWAP_HOSTED_AI_CALL_LIMIT: "5",
    }))
      vi.stubEnv(name, value);
  }

  it("fails closed with no hosted allowlist or an out-of-range ceiling", async () => {
    hosted();
    vi.stubEnv("SKILLSWAP_HOSTED_AI_ACCOUNT_IDS", "");
    const request = { ...base, accountId: "missing-configuration" };
    await expect(demoAiJson(request)).resolves.toMatchObject({
      mode: "local",
      fallback: "configuration",
    });
    vi.stubEnv("SKILLSWAP_HOSTED_AI_ACCOUNT_IDS", "approved-test");
    vi.stubEnv("SKILLSWAP_HOSTED_AI_CALL_LIMIT", "31");
    await expect(demoAiJson(request)).resolves.toMatchObject({
      mode: "local",
      fallback: "configuration",
    });
    expect(mock.hostedAccess).not.toHaveBeenCalled();
    expect(mock.fetch).not.toHaveBeenCalled();
  });

  it("checks hosted access and request admission before sending anything", async () => {
    hosted();
    mock.hostedAccess.mockResolvedValueOnce(false);
    const request = { ...base, accountId: "approved-test" };
    await expect(demoAiJson(request)).resolves.toEqual({
      mode: "local",
      fallback: "configuration",
    });
    expect(mock.hostedReserve).not.toHaveBeenCalled();

    await expect(
      demoAiJson({
        ...request,
        data: { goal: "Use this password: private-local-example" },
      }),
    ).resolves.toEqual({ mode: "local", fallback: "unavailable" });
    expect(mock.hostedReserve).not.toHaveBeenCalled();

    mock.hostedReserve.mockResolvedValueOnce({
      allowed: false,
      reason: "daily",
    });
    await expect(demoAiJson(request)).resolves.toEqual({
      mode: "local",
      fallback: "limit",
    });
    expect(mock.hostedReserve).toHaveBeenCalledWith(
      expect.anything(),
      "approved-test",
      expect.stringMatching(/^[a-f0-9]{64}$/),
      { kind: "smoke", callLimit: 5 },
      650,
    );
    expect(mock.fetch).not.toHaveBeenCalled();
  });

  it("admits the configured plan, and skips the same plan when omitted", async () => {
    hosted();
    const request = { ...planRequest, accountId: "approved-test" };
    mock.fetch.mockResolvedValueOnce(completion(JSON.stringify(plan)));
    await expect(demoAiJson(request)).resolves.toEqual({
      mode: "live",
      value: plan,
    });

    vi.stubEnv("SKILLSWAP_HOSTED_AI_FEATURES", "match");
    await expect(demoAiJson(request)).resolves.toEqual({
      mode: "local",
      fallback: "configuration",
    });
    expect(mock.hostedReserve).toHaveBeenCalledTimes(1);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    expect(mock.reconcile).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["companion"],
    ["learning-next"],
    ["learning-assistant"],
    ["unknown-feature"],
  ])(
    "keeps %s away from cache, paid reservation, and the provider",
    async (flow) => {
      hosted();
      const request = { ...base, accountId: "approved-test" };
      const input = { ...request, flow } as typeof request;
      await expect(demoAiJson(input)).resolves.toEqual({
        mode: "local",
        fallback: "configuration",
      });
      expect(mock.hostedAccess).not.toHaveBeenCalled();
      expect(mock.hostedReserve).not.toHaveBeenCalled();
      expect(mock.fetch).not.toHaveBeenCalled();
      expect(mock.reconcile).not.toHaveBeenCalled();
    },
  );

  it.each(["", "match,companion", "match,unknown-feature"])(
    "fails closed for missing or unsupported feature configuration %s",
    async (features) => {
      hosted();
      vi.stubEnv("SKILLSWAP_HOSTED_AI_FEATURES", features);
      await expect(
        demoAiJson({ ...base, accountId: "approved-test" }),
      ).resolves.toEqual({ mode: "local", fallback: "configuration" });
      expect(mock.hostedAccess).not.toHaveBeenCalled();
      expect(mock.hostedReserve).not.toHaveBeenCalled();
      expect(mock.fetch).not.toHaveBeenCalled();
    },
  );

  it("requires account eligibility as well as the enabled feature", async () => {
    hosted();
    vi.stubEnv("SKILLSWAP_HOSTED_AI_CALL_LIMIT", "20");
    mock.hostedAccess.mockResolvedValueOnce(false);
    const request = { ...base, accountId: "not-approved" };
    await expect(demoAiJson(request)).resolves.toEqual({
      mode: "local",
      fallback: "configuration",
    });
    expect(mock.hostedAccess).toHaveBeenCalledExactlyOnceWith(
      "not-approved",
      expect.objectContaining({
        accounts: ["approved-test"],
        newAccountsSince: undefined,
      }),
    );
    expect(mock.hostedReserve).not.toHaveBeenCalled();
    expect(mock.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["public", "2026-12-12T06:54:03Z", new Date("2026-12-12T06:54:03Z")],
    ["public", "invalid", undefined],
    ["invite-only", "2026-12-12T06:54:03Z", undefined],
  ])(
    "uses the new-account cutoff only for valid public signup configuration (%s, %s)",
    async (signup, cutoff, expected) => {
      hosted();
      vi.stubEnv("SKILLSWAP_HOSTED_SIGNUP", signup);
      vi.stubEnv("SKILLSWAP_HOSTED_AI_NEW_ACCOUNTS_SINCE", cutoff);
      mock.hostedReserve.mockResolvedValueOnce({
        allowed: false,
        reason: "daily",
      });
      const input = { ...base, accountId: "public-signup-fixture" };
      await expect(demoAiJson(input)).resolves.toEqual({
        mode: "local",
        fallback: "limit",
      });
      expect(mock.hostedAccess).toHaveBeenCalledExactlyOnceWith(
        input.accountId,
        expect.objectContaining({
          accounts: ["approved-test"],
          newAccountsSince: expected,
        }),
      );
      expect(mock.hostedReserve).toHaveBeenCalledTimes(1);
      expect(mock.fetch).not.toHaveBeenCalled();
    },
  );

  it("sends a paid attempt once and reconciles validated provider usage once", async () => {
    hosted();
    mock.fetch.mockResolvedValueOnce(completion('{"skill":"Figma"}'));
    const request = {
      ...base,
      accountId: "approved-test",
      data: { goal: "Design a synthetic activity for learning Figma" },
    };
    await expect(
      Promise.all([demoAiJson(request), demoAiJson(request)]),
    ).resolves.toEqual([
      { mode: "live", value: { skill: "Figma" } },
      { mode: "live", value: { skill: "Figma" } },
    ]);
    expect(mock.hostedReserve).toHaveBeenCalledTimes(1);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    expect(mock.reconcile).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      {
        prompt_tokens: 267,
        completion_tokens: 210,
        total_tokens: 477,
      },
      650,
    );
    expect(mock.fetch.mock.calls[0][1].body).not.toContain("approved-test");
  });

  it("admits the current versioned Flash model under the verified product policy", async () => {
    hosted();
    vi.stubEnv("SKILLSWAP_HOSTED_AI_USAGE_POLICY", "product");
    vi.stubEnv("SKILLSWAP_HOSTED_AI_ACCOUNT_IDS", "");
    vi.stubEnv("SKILLSWAP_HOSTED_AI_CALL_LIMIT", "");
    mock.fetch.mockResolvedValueOnce(
      Response.json({
        ...envelope('{"skill":"Figma"}'),
        model: "DeepSeek-V4.1-Flash-1214",
      }),
    );
    await expect(
      demoAiJson({ ...base, accountId: "verified-product" }),
    ).resolves.toEqual({
      mode: "live",
      value: { skill: "Figma" },
    });
    expect(mock.hostedAccess).toHaveBeenCalledWith(
      "verified-product",
      expect.objectContaining({ allVerified: true }),
    );
    expect(mock.hostedReserve).toHaveBeenCalledWith(
      expect.anything(),
      "verified-product",
      expect.any(String),
      { kind: "product" },
      650,
    );
  });

  it("does not route an unaccepted hosted feature to the provider", async () => {
    hosted();
    vi.stubEnv("SKILLSWAP_HOSTED_AI_USAGE_POLICY", "product");
    await expect(
      demoAiJson({ ...base, flow: "board", accountId: "verified-product" }),
    ).resolves.toEqual({ mode: "local", fallback: "configuration" });
    expect(mock.fetch).not.toHaveBeenCalled();
  });

  it("holds the entire reserve when the hosted response omits a recognized Flash model", async () => {
    hosted();
    mock.fetch.mockResolvedValueOnce(
      Response.json({
        ...envelope('{"skill":"Figma"}'),
        model: "deepseek-v4-pro",
      }),
    );
    await expect(
      demoAiJson({
        ...base,
        accountId: "approved-test",
        data: { goal: "unexpected model fixture" },
      }),
    ).resolves.toEqual({ mode: "local", fallback: "invalid_response" });
    expect(mock.hostedReserve).toHaveBeenCalledTimes(1);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    expect(mock.reconcile).not.toHaveBeenCalled();
  });

  it("holds the reservation after timeout and does not retry automatically", async () => {
    hosted();
    mock.fetch.mockRejectedValueOnce(
      new DOMException("fixture", "TimeoutError"),
    );
    await expect(
      demoAiJson({
        ...base,
        accountId: "approved-test",
        data: { goal: "timeout fixture" },
      }),
    ).resolves.toEqual({ mode: "local", fallback: "unavailable" });
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    expect(mock.reconcile).not.toHaveBeenCalled();
  });
});

describe("Match provider contract and catalog grounding", () => {
  const learner: DemoProfile = {
    id: "6744ed5b-e02c-4472-b071-7b4695e53abd",
    displayName: "Test learner",
    city: "almaty",
    university: "",
    bio: "",
    languages: ["en"],
    availability: [{ day: "mon", start: "17:00", end: "19:00" }],
    teachSkills: [{ name: "Figma", level: "intermediate" }],
    learnSkills: [{ name: "Swift", level: "beginner" }],
    synthetic: true,
    visible: true,
  };
  const teacher: DemoPublicProfile = {
    ...learner,
    id: "18e794e2-b713-4c9b-b2ba-d7048cc873e5",
    displayName: "Catalog learner",
    teachSkills: [{ name: "Swift", level: "advanced" }],
    learnSkills: [],
    bookable: true,
    canSave: true,
    saved: false,
    reputation: null,
  };
  const focus = "Implement one reusable button.";
  const run = (input: object = {}, catalog = [teacher]) =>
    findDemoMatches(
      crypto.randomUUID(),
      learner,
      catalog,
      demoMatchInput.parse({
        mode: "live",
        locale: "en",
        goal: "I have a Figma mockup and want to implement its mobile screen in Swift. Help me build a reusable SwiftUI button for the screen.",
        ...input,
      }),
    );

  it("accepts harmless format variation while ignoring generated IDs and profile fields", async () => {
    mock.fetch.mockResolvedValueOnce(
      completion(
        JSON.stringify({
          skill: "  swift ",
          focus,
          profileId: "11111111-1111-4111-8111-111111111111",
          candidates: [{ name: "Invented partner" }],
        }),
      ),
    );
    const result = await run();
    expect(result).toMatchObject({
      engine: "live",
      interpretedSkill: "Swift",
      intent: { focus, level: null },
      candidates: [
        { id: teacher.id, name: teacher.displayName, learn: "Swift" },
      ],
    });
    expect(result.candidates).toHaveLength(1);
    const messages = JSON.parse(mock.fetch.mock.calls[0][1].body).messages;
    expect(messages[0].content).toContain("only skill, focus and level");
    expect(messages[1].content).not.toContain(teacher.id);
    expect(messages[1].content).not.toContain(teacher.displayName);
  });

  it.each([
    ["unknown skill", { skill: "Mystery framework", focus }],
    ["missing skill", { focus }],
    ["missing focus", { skill: "Swift", level: "beginner" }],
    ["invalid level", { skill: "Swift", focus, level: "expert" }],
  ])("falls back when required output is invalid: %s", async (_, response) => {
    mock.fetch.mockResolvedValueOnce(completion(JSON.stringify(response)));
    const result = await run();
    expect(result).toMatchObject({
      engine: "local",
      fallback: "invalid_response",
      interpretedSkill: "Swift",
      candidates: [{ id: teacher.id }],
    });
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });

  it("permits an explicit no-match only when there is no selected skill", async () => {
    mock.fetch
      .mockResolvedValueOnce(completion(JSON.stringify({ skill: null, focus })))
      .mockResolvedValueOnce(
        completion(JSON.stringify({ skill: null, focus })),
      );
    await expect(run()).resolves.toMatchObject({
      engine: "live",
      interpretedSkill: null,
      candidates: [],
    });
    await expect(run({ skill: "Swift" })).resolves.toMatchObject({
      engine: "local",
      fallback: "invalid_response",
      candidates: [{ id: teacher.id }],
    });
  });

  const excelTeacher: DemoPublicProfile = {
    ...teacher,
    teachSkills: [{ name: "Microsoft Excel", level: "advanced" }],
  };
  const unrelatedTeacher: DemoPublicProfile = {
    ...teacher,
    id: "9771e6f2-4fa6-4a20-b389-44ecb8ba2463",
    teachSkills: [{ name: "Google Sheets", level: "advanced" }],
  };
  const excelGoals = [
    ["en", "Excel"],
    ["en", "I want to learn Microsoft Excel"],
    ["en", "Help me make spreadsheets"],
    ["ru", "Научите меня Эксель"],
    [
      "ru",
      "Я хочу научиться составлять таблицы в майкрософт ексель, какие люди могут мне в этом помочь",
    ],
    ["ru", "Электронные таблицы"],
    ["ru", "Создание таблиц и формул"],
    ["kk", "Электрондық кестелермен жұмыс"],
    ["kk", "Кестелер мен формулаларды үйрену"],
  ] as const;

  it.each(excelGoals)(
    "grounds a local Excel goal (%s): %s",
    async (locale, goal) => {
      await expect(
        run({ locale, goal, mode: "local" }, [unrelatedTeacher, excelTeacher]),
      ).resolves.toMatchObject({
        engine: "local",
        interpretedSkill: "Microsoft Excel",
        candidates: [{ id: excelTeacher.id, learn: "Microsoft Excel" }],
      });
      await expect(
        run({ locale, goal, mode: "local" }, [unrelatedTeacher]),
      ).resolves.toMatchObject({ interpretedSkill: null, candidates: [] });
      expect(mock.fetch).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["en", "I want to build an Excel spreadsheet", "Excel"],
    ["ru", "Майкрософт Ексель", "Эксель"],
    ["kk", "Электрондық кестелерді үйрену", "Microsoft Excel"],
  ])(
    "accepts a catalog-grounded modeled Excel response in %s",
    async (locale, goal, skill) => {
      mock.fetch.mockResolvedValueOnce(
        completion(JSON.stringify({ skill, focus })),
      );
      await expect(
        run({ locale, goal }, [unrelatedTeacher, excelTeacher]),
      ).resolves.toMatchObject({
        engine: "live",
        interpretedSkill: "Microsoft Excel",
        candidates: [{ id: excelTeacher.id, learn: "Microsoft Excel" }],
      });
      expect(mock.fetch).toHaveBeenCalledTimes(1);
    },
  );

  it("distinguishes a disabled feature, admission limit and provider error", async () => {
    vi.stubEnv("SKILLSWAP_AI_MODE", "demo");
    await expect(run()).resolves.toMatchObject({
      engine: "local",
      fallback: "configuration",
    });
    vi.stubEnv("SKILLSWAP_AI_MODE", "live");
    mock.limit.mockResolvedValueOnce(false);
    await expect(run()).resolves.toMatchObject({
      engine: "local",
      fallback: "limit",
    });
    expect(mock.fetch).not.toHaveBeenCalled();

    mock.fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    await expect(run()).resolves.toMatchObject({
      engine: "local",
      fallback: "unavailable",
    });
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      "[demo-ai] provider fallback",
      expect.objectContaining({ reason: "PROVIDER_ERROR", status: 429 }),
    );
  });

  it("diagnoses missing versus null fields without recording their values", async () => {
    mock.fetch.mockResolvedValueOnce(
      completion(
        JSON.stringify({
          skill: "Swift",
          focus: null,
          privateMarker: "not a log field",
        }),
      ),
    );
    await run();
    expect(console.warn).toHaveBeenCalledWith(
      "[demo-ai] provider fallback",
      expect.objectContaining({
        issues: [
          { path: ["focus"], code: "invalid_type", receivedType: "null" },
        ],
      }),
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toMatch(
      /privateMarker|not a log field/,
    );
    expect(
      inspectDeepSeekCompletion(envelope(JSON.stringify({})), schema),
    ).toMatchObject({ issues: [{ path: ["skill"], receivedType: "missing" }] });
  });
});

describe("Companion diagram entry", () => {
  it.each([
    ["Suggest a flowchart for variables", "flowchart"],
    ["concept map", "mindmap"],
    ["Блок-схема жаса", "flowchart"],
    ["Explain what a flowchart is", undefined],
  ])("routes %s to the intended contract", (prompt, format) => {
    expect(companionDiagramKind(prompt)).toBe(format);
  });
});
