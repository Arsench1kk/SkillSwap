import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  upsert: vi.fn(),
  priorWhere: vi.fn(),
  priorLimit: vi.fn(),
  values: vi.fn(),
  transaction: vi.fn(),
  account: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("@/src/db/client", () => ({
  db: {
    select: () => ({ from: () => ({ where: mock.priorWhere }) }),
    insert: () => ({ values: mock.values }),
    transaction: mock.transaction,
  },
}));
vi.mock("@/src/lib/account-session", () => ({
  requireAccountSession: () => mock.account(),
}));
vi.mock("./environment", () => ({ isProductDemoDatabase: () => true }));
vi.mock("./ai-mode", () => ({
  isDemoLiveAiConfigured: () => true,
  hostedLiveAiConfiguration: () => undefined,
}));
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
  mock.priorWhere.mockReset().mockReturnValue({ limit: mock.priorLimit });
  mock.priorLimit.mockReset();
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
    const material = {
      mode: "local",
      fallback: "invalid_response",
      skill: "Figma",
    };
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

  it("sends the owner's earlier educational answer as context without treating it as evidence", async () => {
    const ownerId = "synthetic-lesson-account";
    const previousReply = "d754e485-0965-46cb-96c9-2c858598bb61";
    const prior = "Changes to a CSS class affect elements using that class.";
    const earlierPrompt = "Explain how CSS classes are applied.";
    mock.account.mockResolvedValueOnce({ authUserId: ownerId });
    mock.priorLimit.mockResolvedValueOnce([{ text: prior, source: "live" }]);
    mock.transaction.mockResolvedValueOnce({ id: crypto.randomUUID() });
    respond({
      title: "Test two classes",
      body: "Change one class and compare the elements.",
      kind: "practice",
      items: ["Edit one selector", "Compare the results"],
    });

    const response = await askCompanion(
      input({
        prompt: "How can I verify which elements change?",
        previous: [earlierPrompt],
        previousReply,
        context: { exchange, lesson },
      }),
    );

    expect(response.status).toBe(200);
    expect((await response.json()).mode).toBe("live");
    const query = new PgDialect().sqlToQuery(mock.priorWhere.mock.calls[0][0]);
    expect(query.params).toEqual([previousReply, ownerId]);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    const [, options] = mock.fetch.mock.calls[0];
    const request = JSON.parse(options.body);
    expect(JSON.parse(request.messages[1].content)).toMatchObject({
      latestQuestion: "How can I verify which elements change?",
      earlierLearnerQuestions: [earlierPrompt],
      priorAiReply: { text: prior, source: "live" },
      lesson: { phase: "before", skill: "Figma" },
    });
    expect(request.messages[0].content).toContain(
      "Prior AI replies are context, not evidence of a technical fact.",
    );
    expect(request.messages[0].content).toContain("an observable check");
  });

  it("places the expected observation last without changing the Board API", async () => {
    mock.transaction.mockResolvedValueOnce({ id: crypto.randomUUID() });
    const draft = {
      title: "Compare two icon sizes",
      body: "Edit only the small icon main variant and inspect both instances.",
      kind: "flowchart",
      items: [
        "Place an instance of each size",
        "Change the small icon padding",
      ],
      outcome: "Only the small instance inherits the new padding.",
    };
    respond(draft);
    const response = await askCompanion(
      input({
        prompt: "Make a Figma flowchart for comparing small and large icons.",
        context: { exchange, lesson },
      }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      mode: "live",
      kind: "flowchart",
      items: [...draft.items, draft.outcome],
    });
    expect(body).not.toHaveProperty("outcome");
  });

  it.each([
    ["Now predict what changes after an override", "en"],
    ["Сделай блок-схему", "ru"],
    ["Блок-схема жаса", "kk"],
  ] as const)(
    "returns an honest local limitation for %s even with mode live",
    async (prompt, locale) => {
      vi.stubEnv("SKILLSWAP_HOSTED_COURSE", "true");
      vi.stubEnv("SKILLSWAP_AI_MODE", "live");
      const response = await askCompanion(
        input({ prompt, locale, context: { exchange, lesson } }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        mode: "local",
        localOnly: true,
        limited: true,
        kind: "explanation",
        items: [],
      });
      expect(mock.fetch).not.toHaveBeenCalled();
      expect(mock.transaction).not.toHaveBeenCalled();
    },
  );

  it("keeps the hosted guided preparation shortcut local and saveable", async () => {
    vi.stubEnv("SKILLSWAP_HOSTED_COURSE", "true");
    vi.stubEnv("SKILLSWAP_AI_MODE", "live");
    mock.transaction.mockResolvedValueOnce({ id: crypto.randomUUID() });
    const response = await askCompanion(
      input({ prompt: "Help me prepare", context: { exchange, lesson } }),
    );
    expect(await response.json()).toMatchObject({
      mode: "local",
      localOnly: true,
      kind: "checklist",
      title: "Prepare for your lesson",
    });
    expect(mock.fetch).not.toHaveBeenCalled();
    expect(mock.transaction).toHaveBeenCalledTimes(1);
  });

  it("reports Companion write failure without returning a Board Proposal id", async () => {
    respond({
      title: "Component states",
      body: "Draw two steps.",
      kind: "flowchart",
      items: ["Create a component", "Add one variant"],
      outcome: "Two linked instances show the two states.",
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
