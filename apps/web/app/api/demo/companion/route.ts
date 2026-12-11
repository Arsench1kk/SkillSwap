import { and, eq, lt } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoLibrarySaves } from "@/src/db/demo-workspace-schema";
import {
  companionDraftInput,
  companionInput,
  type CompanionDraftSuggestion,
  companionResponse,
  type CompanionReply,
} from "@/src/contracts/demo-companion";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { getExchange } from "@/src/services/demo/exchanges";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { demoJson } from "@/src/services/demo/http";
import {
  demoAiJson,
  isSafeLearningText,
  persistAiMaterial,
} from "@/src/services/demo/deepseek";
import {
  localCompanion,
  type LessonPhase,
} from "@/src/services/demo/companion-copy";

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const payload: unknown = await request.json().catch(() => null);
    const draft = companionDraftInput.safeParse(payload);
    if (draft.success) {
      const { action, locale, text } = draft.data;
      if (!isSafeLearningText(text)) return demoJson({ error: "invalid" }, 400);
      const suggestion =
        action === "questions"
          ? localCompanion(locale, "before", "flashcards", text).items.join(
              "\n",
            )
          : polishDraft(text, locale);
      return demoJson({
        suggestion,
        mode: "local",
      } satisfies CompanionDraftSuggestion);
    }

    const input = companionInput.safeParse(payload);
    if (
      !input.success ||
      ![input.data.prompt, ...input.data.previous].every(isSafeLearningText)
    )
      return demoJson({ error: "invalid" }, 400);
    const { context, locale, mode, prompt, previous, previousReply } =
      input.data;
    let phase: LessonPhase = "between";
    let skill: string | undefined;
    if (context) {
      const agreement = await getExchange(authUserId, context.exchange);
      const lesson = agreement.lessons.find(({ id }) => id === context.lesson);
      if (!lesson) return demoJson({ error: "not_found" }, 404);
      phase =
        lesson.status === "scheduled"
          ? "before"
          : lesson.status === "started"
            ? "during"
            : "after";
      skill = isSafeLearningText(lesson.skill) ? lesson.skill : undefined;
    }

    const [prior] = previousReply
      ? await db
          .select({ text: demoLibrarySaves.text })
          .from(demoLibrarySaves)
          .where(
            and(
              eq(demoLibrarySaves.id, previousReply),
              eq(demoLibrarySaves.accountId, authUserId),
            ),
          )
          .limit(1)
      : [];
    const priorAnswer = prior?.text.slice(0, 1000);
    const result = await demoAiJson({
      flow: "companion",
      accountId: authUserId,
      locale,
      mode,
      instruction: [
        "Be a peer-learning companion. Answer the latest request. Use earlier learner turns and the previous Companion answer to understand follow-ups. Prior AI replies are context, not evidence of a technical fact.",
        "Do not invent technical facts, sources or links. Distinguish established facts from assumptions, and say when you are unsure. Suggest a small practice exercise with an observable check. Do not claim to have performed or verified an action.",
        "For a requested flowchart, use flowchart and put one short step in each item. The board connects items in order, so use a sequence in which each arrow means next step. Put comparisons or relationships in the labels without implying that one subject changes another.",
        "Choose kind checklist, practice, explanation, mindmap, flowchart, or cards. Return exactly title, body, kind and items, without markdown or extra keys. Title: up to 85 characters. Body: one actionable paragraph up to 360 characters. Items: 2–5 separate labels up to 125 characters each.",
        'Example JSON {"title":"Try one example","body":"Explain your choice after testing it","kind":"practice","items":["Try a new input","Compare results"]}.',
      ].join(" "),
      data: {
        prompt,
        previous,
        phase,
        skill,
        priorAnswer:
          priorAnswer && isSafeLearningText(priorAnswer)
            ? priorAnswer
            : undefined,
      },
      schema: companionResponse,
    });
    const content =
      result.mode === "live"
        ? result.value
        : localCompanion(
            locale,
            phase,
            prompt,
            `${skill ?? ""} ${previous.join(" ")} ${prompt}`,
          );
    const fallback = result.mode === "local" ? result.fallback : undefined;
    const reply = await persistAiMaterial("companion", "generate", () =>
      db.transaction(async (tx) => {
        await tx
          .delete(demoLibrarySaves)
          .where(
            and(
              eq(demoLibrarySaves.accountId, authUserId),
              eq(demoLibrarySaves.saved, false),
              lt(
                demoLibrarySaves.addedAt,
                new Date(Date.now() - 24 * 60 * 60 * 1000),
              ),
            ),
          );
        const [created] = await tx
          .insert(demoLibrarySaves)
          .values({
            accountId: authUserId,
            title: content.title,
            text: [content.body, ...content.items].join("\n"),
            skill: skill ?? "",
            source: fallback ? "fallback" : result.mode,
          })
          .returning({ id: demoLibrarySaves.id });
        if (!created) throw new Error("Companion write returned no row");
        return created;
      }),
    );
    return demoJson({
      ...content,
      id: reply.id,
      mode: result.mode,
      fallback,
      skill,
    } satisfies CompanionReply);
  } catch (error) {
    return demoExchangeError(error);
  }
}

function polishDraft(text: string, locale: string): string {
  const lines = text.split(/\n+/).map((line) => {
    const trimmed = line
      .trim()
      .replace(/[ \t]+/g, " ")
      .replace(/\s+([,.!?;:])/g, "$1");
    if (!trimmed) return "";
    const [first, ...rest] = [...trimmed];
    return (
      first.toLocaleUpperCase(locale) +
      rest.join("") +
      (/[.!?…]$/.test(trimmed) ? "" : ".")
    );
  });
  return lines.filter(Boolean).join("\n").slice(0, 800);
}
