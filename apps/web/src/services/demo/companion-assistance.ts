import { z } from "zod";
import {
  companionResponse,
  type CompanionContent,
} from "@/src/contracts/demo-companion";

const boardLabel = companionResponse.shape.items.element;
const flowchartResponse = companionResponse.extend({
  kind: z.literal("flowchart"),
  items: z.array(boardLabel).min(1).max(4),
  outcome: boardLabel,
});

export const companionProviderResponse = z
  .discriminatedUnion("kind", [
    companionResponse.extend({
      kind: companionResponse.shape.kind.exclude(["flowchart"]),
    }),
    flowchartResponse,
  ])
  .superRefine((reply, context) => {
    if (reply.kind !== "flowchart") return;
    const label = (text: string) =>
      text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
    const steps = new Set(reply.items.map(label));
    if (steps.size !== reply.items.length) {
      context.addIssue({
        code: "custom",
        path: ["items"],
        message: "Duplicate step",
      });
    }
    if (steps.has(label(reply.outcome))) {
      context.addIssue({
        code: "custom",
        path: ["outcome"],
        message: "Outcome repeats a step",
      });
    }
  });

export function companionReplyContent(
  reply: z.infer<typeof companionProviderResponse>,
): CompanionContent {
  if (reply.kind !== "flowchart") return reply;
  const { outcome, items, ...content } = reply;
  return { ...content, items: [...items, outcome] };
}

const teachingInstructions = [
  "Answer latestQuestion. earlierLearnerQuestions are in chronological order. The latest stated facts override older ones. Lesson metadata supplies topic and phase. Prior AI replies are context, not evidence of a technical fact. Correct a previous mistake when it matters.",
  "For a prediction, track each named example, its starting state, the specific change and any local overrides. Check each expected result against those facts before answering. State an assumption if the setup is ambiguous.",
  "Give a small exercise with an observable check. Do not invent technical facts, sources or links, or claim to have done the exercise.",
  "Return only one JSON object with title, body, kind and items. Keep title to 8 words, body to 2 short sentences (aim for 200 characters), and each item to one short phrase (aim for 65 characters). Check every field length before returning JSON.",
].join(" ");

const figmaInstructions = [
  "Figma reference facts: a component set groups separate main components called variants. A placed instance inherits from the selected main variant. Editing one variant directly does not edit its sibling variants or their instances.",
  "Track the changed property as well as the variant. A local override preserves that property on its instance, while other inherited properties can still update. Distinguish a direct variant edit from a change to an explicitly shared variable, style or nested source. Do not assume shared sources or a variant switch unless the learner specifies them.",
  "For inheritance exercises, compare each named instance against its selected variant and overridden property. Name affected and unaffected instances in the check and make the final diagram label agree with the explanation.",
].join(" ");

export function companionProviderInstruction({
  prompt,
  previous,
  skill,
  diagram,
}: Readonly<{
  prompt: string;
  previous: readonly string[];
  skill?: string;
  diagram?: "mindmap" | "flowchart";
}>) {
  const figma = [skill, prompt, ...previous].some((text) =>
    text ? /\bfigma\b|фигм[а-яё]*/iu.test(text) : false,
  );
  const format =
    diagram === "mindmap"
      ? 'Use kind mindmap. The title is the central concept. Use 2–5 distinct short concepts in items. Example JSON: {"title":"Components","body":"Map related terms.","kind":"mindmap","items":["Main component","Instance"]}.'
      : diagram === "flowchart"
        ? 'Use kind flowchart. Give 1–4 distinct actions in items. Each arrow means the next action. Add outcome as one short observation (aim for 80 characters). Put separate observations in the preceding actions or body. Example JSON: {"title":"Test a change","body":"Compare the changed case with a control.","kind":"flowchart","items":["Prepare both cases","Change only the first case"],"outcome":"First updates. The control stays the same."}.'
        : 'Choose checklist, practice, explanation or cards with 2–5 items. Example JSON: {"title":"One key idea","body":"Explain the concept in plain language.","kind":"explanation","items":["Name a small example","Give an observable check"]}.';
  return [teachingInstructions, figma && figmaInstructions, format]
    .filter(Boolean)
    .join(" ");
}
