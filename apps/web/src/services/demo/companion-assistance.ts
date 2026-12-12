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
  "Choose checklist, practice, explanation, mindmap, flowchart or cards. Return JSON only. Use title (85 characters), body (360 characters), kind and items (2–5 labels, up to 125 characters each).",
  "For a requested flowchart use flowchart, 1–4 distinct ordered actions in items and a separate outcome of up to 125 characters. Each arrow means next action. The final outcome states what should be observed or produced, including which cases changed and why if asked. Do not repeat an action as the outcome or use the arrows to imply cause between alternatives.",
  'Flowchart JSON example: {"title":"Test a scope change","body":"Compare one changed case with a control.","kind":"flowchart","items":["Prepare the changed case and a control","Apply the change only to the first case"],"outcome":"Only the changed case updates. The control stays the same."}.',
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
}: Readonly<{ prompt: string; previous: readonly string[]; skill?: string }>) {
  const figma = [skill, prompt, ...previous].some((text) =>
    text ? /\bfigma\b|фигм[а-яё]*/iu.test(text) : false,
  );
  return figma
    ? `${teachingInstructions} ${figmaInstructions}`
    : teachingInstructions;
}
