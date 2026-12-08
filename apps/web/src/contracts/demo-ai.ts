import { z } from "zod";
import { locales } from "@/src/i18n/config";

export const demoAiMode = z.enum(["local", "live"]);
export type DemoAiMode = z.infer<typeof demoAiMode>;
export type DemoAiFallback = "configuration" | "unavailable" | "limit";

export const demoAiInput = {
  mode: demoAiMode.optional(),
  locale: z.enum(locales).default("en"),
};

const preparationInput = z.object({
  ...demoAiInput,
  kind: z.literal("assistant"),
  goal: z.string().trim().min(2).max(240),
});
const lessonInput = z.object({
  ...demoAiInput,
  kind: z.enum(["plan", "next"]),
  exchange: z.uuid(),
  lesson: z.uuid(),
  goal: z.string().trim().min(2).max(240).optional(),
});

export const demoLearningInput = z.discriminatedUnion("kind", [
  preparationInput.strict(),
  lessonInput.strict(),
]);
export type DemoLearningKind = z.infer<typeof demoLearningInput>["kind"];

export const demoAiLevel = z.enum(["beginner", "intermediate", "advanced"]);

export type DemoLearningResult = {
  mode: DemoAiMode;
  fallback?: DemoAiFallback;
  skill: string | null;
  advice?: {
    focus: string;
    steps: string[];
  };
};
