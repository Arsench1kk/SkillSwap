import { z } from "zod";
import { demoAiInput } from "./demo-ai";
import { lessonReference } from "./learning-workspace";

export const companionInput = z.strictObject({
  ...demoAiInput,
  prompt: z.string().trim().min(2).max(360),
  previous: z.array(z.string().trim().min(2).max(360)).max(5).default([]),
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
