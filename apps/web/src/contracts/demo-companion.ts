import type { DemoAiFallback } from "@/src/contracts/demo-ai";
import { z } from "zod";
import { demoAiInput } from "./demo-ai";
import { locales } from "@/src/i18n/config";
import { lessonReference } from "./learning-workspace";

export const companionStarterPrompts = {
  en: ["Help me prepare", "Suggest a practice task", "Make a flowchart"],
  ru: ["Помоги подготовиться", "Предложи упражнение", "Сделай блок-схему"],
  kk: ["Дайындалуға көмектес", "Жаттығу ұсын", "Блок-схема жаса"],
} as const satisfies Record<(typeof locales)[number], readonly string[]>;

export function companionDiagramKind(prompt: string) {
  const asksForDiagram =
    /\b(?:make|draw|create|generate|show|design|draft|give|build|suggest|prepare)\b|сдела[йть]|созда[йть]|постро[йить]|нарису|покажи|жаса|көрсет|құр/iu;
  const diagramLabel =
    /^(?:mind\s*map|concept\s*(?:map|diagram)|flow\s*chart|diagram|блок[ -]?схема|ұғымдар картасы)[.!?]?$/iu;
  if (!asksForDiagram.test(prompt) && !diagramLabel.test(prompt.trim())) return;
  if (
    /mind\s*map|concept\s*(?:map|diagram)|карт[ау] (?:идей|понятий)|концептуальн|ұғымдар картасы/iu.test(
      prompt,
    )
  ) {
    return "mindmap" as const;
  }
  if (/flow\s*chart|diagram|блок[ -]?схем|схем[ауые]|сызба/iu.test(prompt)) {
    return "flowchart" as const;
  }
}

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
  fallback?: DemoAiFallback;
  localOnly?: true;
  limited?: true;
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
