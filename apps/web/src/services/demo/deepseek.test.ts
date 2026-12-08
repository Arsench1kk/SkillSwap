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
  vi.stubEnv("SKILLSWAP_AI_MODE", "");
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
