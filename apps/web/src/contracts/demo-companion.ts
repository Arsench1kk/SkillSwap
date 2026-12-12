import { z } from "zod";
import { demoAiInput } from "./demo-ai";
import { locales } from "@/src/i18n/config";
import { lessonReference } from "./learning-workspace";

export const companionInput = z.strictObject({
  ...demoAiInput,
  prompt: z.string().trim().min(2).max(360),
  previous: z.array(z.string().trim().min(2).max(360)).max(5).default([]),
  previousReply: z.uuid().optional(),
  context: lessonReference.optional(),
});

export const companionResponse = z.strictObject({
  title: z.string().trim().min(2).max(85),
  body: z.string().trim().min(2).max(360),
  kind: z.enum([
    "checklist",
    "practice",
    "explanation",
    "mindmap",
    "flowchart",
    "cards",
  ]),
  items: z.array(z.string().trim().min(2).max(125)).min(2).max(5),
});
export type CompanionContent = z.infer<typeof companionResponse>;
export type CompanionReply = CompanionContent & {
  id: string;
  mode: "live" | "local";
  fallback?: "configuration" | "limit" | "unavailable";
  skill?: string;
};

export const companionDraftInput = z
  .strictObject({
    action: z.enum(["polish", "questions"]),
    text: z.string().trim().max(800),
    locale: z.enum(locales),
  })
  .refine(({ action, text }) => action === "questions" || text.length >= 2);

export type CompanionDraftAction = z.infer<
  typeof companionDraftInput
>["action"];
export type CompanionDraftSuggestion = {
  suggestion: string;
  mode: "local";
};
