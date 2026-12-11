import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  upsert: vi.fn(),
  values: vi.fn(),
  transaction: vi.fn(),
  account: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("@/src/db/client", () => ({
  db: {
    insert: () => ({ values: mock.values }),
    transaction: mock.transaction,
  },
}));
vi.mock("@/src/lib/account-session", () => ({
  requireAccountSession: () => mock.account(),
}));
vi.mock("./environment", () => ({ isProductDemoDatabase: () => true }));
vi.mock("./ai-mode", () => ({ isDemoLiveAiConfigured: () => true }));
vi.mock("@/src/domain/rate-limit", () => ({
  allowRateLimitedAttempt: () => Promise.resolve(true),
}));
vi.mock("./profiles", () => ({
  getDemoProfile: () => Promise.resolve(null),
}));
vi.mock("./exchanges", () => ({
  DemoExchangeError: class extends Error {},
  getExchange: () =>
    Promise.resolve({
      status: "scheduled",
      lessons: [
        { id: lesson, skill: "Figma", role: "learn", status: "scheduled" },
      ],
    }),
}));

import { POST as generatePlan } from "../../../app/api/demo/learning/route";
import { POST as askCompanion } from "../../../app/api/demo/companion/route";

const lesson = "bfa8572e-924d-41ff-9bf7-dcb00f31157d";
const exchange = "d580519c-5d6c-4815-988b-c31de6b80f42";
const advice = {
  focus: "Build a Figma component",
  steps: ["Select layers", "Create the component", "Verify an instance"],
  outcome: "A working instance",
};

function input(data: object) {
  return new Request("http://localhost/api/demo", {
    method: "POST",
    body: JSON.stringify({ locale: "en", mode: "live", ...data }),
  });
}

function respond(data: unknown) {
  mock.fetch.mockResolvedValueOnce(
    Response.json({
      choices: [
        { finish_reason: "stop", message: { content: JSON.stringify(data) } },
      ],
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("DEEPSEEK_API_KEY", "disposable-mock-key");
  vi.stubGlobal("fetch", mock.fetch.mockReset());
  mock.account
    .mockReset()
    .mockResolvedValue({ authUserId: crypto.randomUUID() });
  mock.values.mockReset().mockReturnValue({ onConflictDoUpdate: mock.upsert });
  mock.upsert.mockReset().mockResolvedValue(undefined);
  mock.transaction.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AI material persistence", () => {
  it("returns the accepted generated plan after writing it", async () => {
    respond(advice);
    const response = await generatePlan(
      input({ kind: "plan", exchange, lesson }),
    );
    const material = { mode: "live", skill: "Figma", advice };
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(material);
    expect(mock.values).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: lesson,
        kind: "plan",
        result: material,
      }),
    );
    expect(mock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ set: { result: material } }),
    );
  });

  it("writes and returns Local fallback when the provider result is invalid", async () => {
    respond({ focus: "Missing required steps" });
    const response = await generatePlan(
      input({ kind: "plan", exchange, lesson }),
    );
    const material = { mode: "local", fallback: "unavailable", skill: "Figma" };
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(material);
    expect(mock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ set: { result: material } }),
    );
  });

  it("reports plan write failure without returning an unsaved plan", async () => {
    respond(advice);
    mock.upsert.mockRejectedValueOnce(new Error("private SQL marker"));
    const response = await generatePlan(
      input({ kind: "plan", exchange, lesson }),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(console.warn).toHaveBeenCalledWith(
      "[demo-ai] material write failed",
      {
        flow: "learning-plan",
        operation: "generate",
        reason: "PERSISTENCE_FAILED",
      },
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "private SQL marker",
    );
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });

  it("reports Companion write failure without returning a Board Proposal id", async () => {
    respond({
      title: "Component states",
      body: "Draw two steps.",
      kind: "flowchart",
      items: ["Create a component", "Add one variant"],
    });
    mock.transaction.mockRejectedValueOnce(new Error("private write marker"));
    const response = await askCompanion(input({ prompt: "Make a flowchart" }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(console.warn).toHaveBeenCalledWith(
      "[demo-ai] material write failed",
      {
        flow: "companion",
        operation: "generate",
        reason: "PERSISTENCE_FAILED",
      },
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "private write marker",
    );
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });
});
