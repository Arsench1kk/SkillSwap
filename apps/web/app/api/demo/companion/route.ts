import { and, eq, lt } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoLibrarySaves } from "@/src/db/demo-workspace-schema";
import {
  companionDiagramKind,
  companionDraftInput,
  companionInput,
  type CompanionDraftSuggestion,
  type CompanionReply,
} from "@/src/contracts/demo-companion";
import { requireAccountSession } from "@/src/lib/account-session";
import {
  companionProviderInstruction,
  companionProviderResponse,
  companionReplyContent,
} from "@/src/services/demo/companion-assistance";
import { hostedLiveAiConfiguration } from "@/src/services/demo/ai-mode";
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
  hostedLocalCompanion,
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

    const diagram = companionDiagramKind(prompt);
    const flow = diagram ? "board" : "companion";
    const localOnly =
      process.env.SKILLSWAP_HOSTED_COURSE === "true" &&
      process.env.SKILLSWAP_AI_MODE === "live" &&
      !hostedLiveAiConfiguration()?.features.includes(flow);
    const guidance = localOnly
      ? hostedLocalCompanion(locale, prompt, skill)
      : null;
    if (guidance?.limited) {
      return demoJson({
        ...guidance.content,
        id: crypto.randomUUID(),
        mode: "local",
        localOnly: true,
        limited: true,
        skill,
      } satisfies CompanionReply);
    }

    const [prior] =
      !localOnly && previousReply && previous.length > 0
        ? await db
            .select({
              text: demoLibrarySaves.text,
              source: demoLibrarySaves.source,
            })
            .from(demoLibrarySaves)
            .where(
              and(
                eq(demoLibrarySaves.id, previousReply),
                eq(demoLibrarySaves.accountId, authUserId),
              ),
            )
            .limit(1)
        : [];
    const priorText = prior?.text.slice(0, 650);
    // Keep the most recent turns and the trusted snippet inside the provider budget.
    const recent = previous.slice(-2);
    const priorAiReply =
      prior && priorText && isSafeLearningText(priorText)
        ? { source: prior.source, text: priorText }
        : undefined;
    const result = await demoAiJson({
      flow,
      accountId: authUserId,
      locale,
      mode: localOnly ? "local" : mode,
      instruction: companionProviderInstruction({
        prompt,
        previous: recent,
        skill,
        diagram,
      }),
      data: {
        latestQuestion: prompt,
        earlierLearnerQuestions: recent,
        lesson: { phase, skill },
        priorAiReply,
      },
      schema: companionProviderResponse.refine(
        ({ kind }) =>
          diagram
            ? kind === diagram
            : kind !== "flowchart" && kind !== "mindmap",
        { path: ["kind"], message: "Wrong response format for this input" },
      ),
    });
    const content =
      result.mode === "live"
        ? companionReplyContent(result.value)
        : (guidance?.content ??
          localCompanion(
            locale,
            phase,
            prompt,
            `${skill ?? ""} ${previous.join(" ")} ${prompt}`,
          ));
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
      ...(localOnly && { localOnly: true as const }),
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
