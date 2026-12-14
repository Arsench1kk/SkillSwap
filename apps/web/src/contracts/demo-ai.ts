import { z } from "zod";
import { locales } from "@/src/i18n/config";

export const demoAiMode = z.enum(["local", "live"]);
export type DemoAiMode = z.infer<typeof demoAiMode>;
export type DemoAiFallback =
  | "configuration"
  | "unavailable"
  | "invalid_response"
  | "limit"
  | "busy"
  | "rate"
  | "daily"
  | "budget";

export const demoAiInput = {
  mode: demoAiMode.optional(),
  locale: z.enum(locales).default("en"),
};

export const demoAiLevel = z.enum(["beginner", "intermediate", "advanced"]);
export const demoAssistantIntents = [
  "prepare",
  "questions",
  "explain",
  "practice",
  "next",
] as const;

const preparationInput = z.object({
  ...demoAiInput,
  kind: z.literal("assistant"),
  goal: z.string().trim().min(2).max(240),
  intent: z.enum(demoAssistantIntents).optional(),
});
const lessonInput = z.object({
  ...demoAiInput,
  kind: z.enum(["plan", "next"]),
  exchange: z.uuid(),
  lesson: z.uuid(),
  goal: z.string().trim().min(2).max(240).optional(),
  level: demoAiLevel.optional(),
  minutes: z.number().int().min(15).max(60).optional(),
});

export const demoLearningInput = z.discriminatedUnion("kind", [
  preparationInput.strict(),
  lessonInput.strict(),
]);
export type DemoLearningKind = z.infer<typeof demoLearningInput>["kind"];

export const demoLearningAdvice = z.strictObject({
  focus: z.string().trim().min(1).max(180),
  steps: z.tuple([
    z.string().trim().min(1).max(160),
    z.string().trim().min(1).max(160),
    z.string().trim().min(1).max(160),
  ]),
  outcome: z.string().trim().min(1).max(180).optional(),
});
// Existing stored and user-edited plans keep their optional outcome.
export const demoGeneratedLearningAdvice = demoLearningAdvice.required({
  outcome: true,
});
export const demoLearningEdit = demoLearningAdvice.extend({
  exchange: z.uuid(),
  lesson: z.uuid(),
});

export type DemoLearningResult = {
  mode: DemoAiMode;
  fallback?: DemoAiFallback;
  skill: string | null;
  edited?: boolean;
  advice?: {
    focus: string;
    steps: string[];
    outcome?: string;
  };
};
