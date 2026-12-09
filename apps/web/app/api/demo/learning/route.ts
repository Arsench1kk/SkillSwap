import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoLearningMaterials } from "@/src/db/demo-polish-schema";
import {
  demoLearningInput,
  type DemoLearningResult,
} from "@/src/contracts/demo-ai";
import { requireAccountSession } from "@/src/lib/account-session";
import { catalogLearningSkills } from "@/src/services/demo/ai-matching";
import { demoAiJson, isSafeLearningText } from "@/src/services/demo/deepseek";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { getExchange } from "@/src/services/demo/exchanges";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { demoJson } from "@/src/services/demo/http";
import { interpretLearningGoal } from "@/src/services/demo/matching";
import { getDemoProfile, listDemoProfiles } from "@/src/services/demo/profiles";

const advice = {
  focus: z.string().trim().min(1).max(180),
  steps: z.tuple([
    z.string().trim().min(1).max(160),
    z.string().trim().min(1).max(160),
    z.string().trim().min(1).max(160),
  ]),
};
const format =
  '{"focus":"A specific goal","steps":["First exercise","Practice","Check understanding"]}';

const savedQuery = z.object({
  exchange: z.uuid(),
  lesson: z.uuid(),
  kind: z.enum(["plan", "next"]),
});

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const input = savedQuery.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return demoJson({ error: "invalid" }, 400);
    const { exchange, lesson, kind } = input.data;
    const agreement = await getExchange(authUserId, exchange);
    if (!agreement.lessons.some((candidate) => candidate.id === lesson))
      return demoJson({ error: "not_found" }, 404);
    const [saved] = await db
      .select({ result: demoLearningMaterials.result })
      .from(demoLearningMaterials)
      .where(
        and(
          eq(demoLearningMaterials.accountId, authUserId),
          eq(demoLearningMaterials.lessonId, lesson),
          eq(demoLearningMaterials.kind, kind),
        ),
      )
      .limit(1);
    return demoJson({ material: saved?.result ?? null });
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const parsed = demoLearningInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success || !isSafeLearningText(parsed.data.goal ?? ""))
      return demoJson({ error: "invalid_goal" }, 400);
    const { kind, goal, locale, mode } = parsed.data;
    const context = { accountId: authUserId, locale, mode };

    if (parsed.data.kind === "assistant") {
      const [profile, catalog] = await Promise.all([
        getDemoProfile(authUserId),
        listDemoProfiles({}, null),
      ]);
      if (!profile) return demoJson({ error: "profile_required" }, 409);
      const skills = catalogLearningSkills(catalog, profile.id);
      const localSkill = interpretLearningGoal(parsed.data.goal, skills);
      const options = [
        ...new Set([
          ...(localSkill ? [localSkill] : []),
          ...skills.slice(0, 100),
        ]),
      ];
      const result = await demoAiJson({
        ...context,
        instruction: `Turn the learner's goal into a practical study task, a start, a focused practice step and a way to check the result. Choose an exact catalog skill only if relevant, otherwise use null. Example JSON ${format.slice(0, -1)},"skill":"Figma"}.`,
        data: { goal, skills: options },
        schema: z.strictObject({
          ...advice,
          skill: z
            .string()
            .refine((skill) => options.includes(skill))
            .nullable(),
        }),
      });
      return demoJson(
        (result.mode === "live"
          ? { mode: "live", skill: result.value.skill, advice: result.value }
          : { ...result, skill: localSkill }) satisfies DemoLearningResult,
      );
    }

    const { exchange: exchangeId, lesson: lessonId } = parsed.data;
    const exchange = await getExchange(authUserId, exchangeId);
    const lesson = exchange.lessons.find(({ id }) => id === lessonId);
    if (!lesson || !isSafeLearningText(lesson.skill))
      return demoJson({ error: "not_found" }, 404);
    if (
      (kind === "next" &&
        (lesson.role !== "learn" || lesson.status !== "confirmed")) ||
      (kind === "plan" &&
        (!["scheduled", "in_progress"].includes(exchange.status) ||
          !["scheduled", "started", "awaiting"].includes(lesson.status)))
    )
      return demoJson({ error: "changed" }, 409);

    // Only the lesson skill and an explicitly submitted learning note leave the app.
    // In particular, no agreement goal, stored feedback, participant or ledger data.
    const result = await demoAiJson({
      ...context,
      instruction:
        kind === "plan"
          ? `Write three concrete activities for a 45-minute peer lesson: orient for 5 minutes, practice for 30, reflect for 10. Example JSON ${format}.`
          : `Suggest independent practice after a confirmed peer lesson. Tie three concrete steps to the learner's voluntary reflection if present, without assuming outcomes. Example JSON ${format}.`,
      data: { skill: lesson.skill, goal },
      schema: z.strictObject(advice),
    });
    const material: DemoLearningResult =
      result.mode === "live"
        ? { mode: "live", skill: lesson.skill, advice: result.value }
        : { ...result, skill: lesson.skill };
    await db
      .insert(demoLearningMaterials)
      .values({
        accountId: authUserId,
        lessonId,
        kind: parsed.data.kind,
        result: material,
      })
      .onConflictDoUpdate({
        target: [
          demoLearningMaterials.accountId,
          demoLearningMaterials.lessonId,
          demoLearningMaterials.kind,
        ],
        set: { result: material },
      });
    return demoJson(material);
  } catch (error) {
    return demoExchangeError(error);
  }
}
