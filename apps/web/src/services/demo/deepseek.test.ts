import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const mock = vi.hoisted(() => ({ limit: vi.fn(), fetch: vi.fn() }));
vi.mock("@/src/db/client", () => ({ db: {} }));
vi.mock("@/src/domain/rate-limit", () => ({
  allowRateLimitedAttempt: mock.limit,
}));

import { demoAiJson } from "./deepseek";
import { interpretLearningGoal } from "./matching";

const schema = z.strictObject({ skill: z.enum(["Figma", "SQL"]) });
const base = {
  locale: "en" as const,
  mode: "live" as const,
  instruction: "Return a JSON catalog skill.",
  data: { goal: "Design an app screen", skills: ["Figma", "SQL"] },
  schema,
};

function completion(content: unknown, finish = "stop") {
  return Response.json({
    choices: [{ finish_reason: finish, message: { content } }],
  });
}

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
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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

  it.each([
    ["invented skill", '{"skill":"Nonexistent"}', "stop"],
    ["extra claim", '{"skill":"Figma","verified":true}', "stop"],
    ["blank", " ", "stop"],
    ["truncated", '{"skill":"Figma"}', "length"],
  ])("falls back on %s", async (label, value, finish) => {
    mock.fetch.mockResolvedValueOnce(completion(value, finish));
    expect(await demoAiJson({ ...base, accountId: label })).toEqual({
      mode: "local",
      fallback: "unavailable",
    });
  });

  it("reports a contract rejection without logging the returned content", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      mock.fetch.mockResolvedValueOnce(
        completion(
          JSON.stringify({
            focus: "Build a component",
            steps: ["Prepare", "sensitive-fixture ".repeat(12), "Verify"],
          }),
        ),
      );
      const { demoLearningAdvice } = await import("@/src/contracts/demo-ai");
      expect(
        await demoAiJson({
          ...base,
          accountId: "overlong-step",
          schema: demoLearningAdvice,
        }),
      ).toEqual({ mode: "local", fallback: "unavailable" });
      expect(warning).toHaveBeenCalledWith("[demo-ai] provider fallback", {
        stage: "contract",
        status: undefined,
      });
      expect(JSON.stringify(warning.mock.calls)).not.toContain(
        "sensitive-fixture",
      );
    } finally {
      warning.mockRestore();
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

  it("falls back promptly on a provider failure", async () => {
    mock.fetch.mockRejectedValueOnce(
      new DOMException("timed out", "TimeoutError"),
    );
    expect(await demoAiJson({ ...base, accountId: "failed" })).toEqual({
      mode: "local",
      fallback: "unavailable",
    });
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
