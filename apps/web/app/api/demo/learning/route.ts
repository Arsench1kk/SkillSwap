import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoLearningMaterials } from "@/src/db/demo-polish-schema";
import {
  demoGeneratedLearningAdvice,
  demoLearningEdit,
  demoLearningInput,
  type DemoLearningResult,
} from "@/src/contracts/demo-ai";
import { exchangeRules } from "@/src/contracts/demo-exchanges";
import { requireAccountSession } from "@/src/lib/account-session";
import { catalogLearningSkills } from "@/src/services/demo/ai-matching";
import {
  demoAiJson,
  isSafeLearningText,
  persistAiMaterial,
} from "@/src/services/demo/deepseek";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { getExchange } from "@/src/services/demo/exchanges";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { demoJson } from "@/src/services/demo/http";
import { interpretLearningGoal } from "@/src/services/demo/matching";
import { getDemoProfile, listDemoProfiles } from "@/src/services/demo/profiles";

const format =
  '{"focus":"One clear learning goal","steps":["Explore a worked example","Apply it to a smaller exercise","Explain the result and check it"],"outcome":"One deliverable the learner can show"}';

const planContract =
  "Use exactly the keys focus, steps and outcome, with no markdown or additional fields. " +
  "Keep focus and outcome within 120 characters each. Return exactly three step strings, each within 120 characters. " +
  "Include a learning goal, a practical task, and an observable outcome without directing actions inside SkillSwap.";

const assistantFocus = {
  prepare: "Provide a preparation checklist for a peer lesson.",
  questions:
    "Write three useful questions the learner can ask the teacher, ordered from understanding to practice.",
  explain:
    "Explain the topic in plain language, using a small worked example and a way to verify understanding.",
  practice:
    "Give a concrete practice task, a constraint and a success criterion.",
  next: "Propose a short progression of next steps with observable outcomes.",
} as const;

function planCanBeUpdated(
  exchangeStatus: string,
  lessonStatus: string,
): boolean {
  return (
    ["scheduled", "in_progress"].includes(exchangeStatus) &&
    ["scheduled", "started", "awaiting"].includes(lessonStatus)
  );
}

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
    const { goal, locale, mode } = parsed.data;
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
        flow: "learning-assistant",
        instruction: `${assistantFocus[parsed.data.intent ?? "prepare"]} Choose an exact catalog skill only if relevant, otherwise use null. Keep the three steps actionable. ${planContract.replace("focus, steps and outcome", "focus, steps, outcome and skill")} Example JSON ${format.slice(0, -1)},"skill":"Figma"}.`,
        data: {
          goal,
          skills: options,
          currentLevel: localSkill
            ? profile.learnSkills.find(({ name }) => name === localSkill)?.level
            : undefined,
        },
        schema: demoGeneratedLearningAdvice.extend({
          skill: z
            .string()
            .refine((skill) => options.includes(skill))
            .nullable(),
        }),
      });
      return demoJson(
        (result.mode === "live"
          ? {
              mode: "live",
              skill: result.value.skill,
              advice: {
                focus: result.value.focus,
                steps: result.value.steps,
                outcome: result.value.outcome,
              },
            }
          : { ...result, skill: localSkill }) satisfies DemoLearningResult,
      );
    }

    const { kind, exchange: exchangeId, lesson: lessonId } = parsed.data;
    const exchange = await getExchange(authUserId, exchangeId);
    const lesson = exchange.lessons.find(({ id }) => id === lessonId);
    if (!lesson || !isSafeLearningText(lesson.skill))
      return demoJson({ error: "not_found" }, 404);
    if (
      (kind === "next" &&
        (lesson.role !== "learn" || lesson.status !== "confirmed")) ||
      (kind === "plan" && !planCanBeUpdated(exchange.status, lesson.status))
    )
      return demoJson({ error: "changed" }, 409);

    const profile = await getDemoProfile(authUserId);
    const ownSkills =
      lesson.role === "teach" ? profile?.teachSkills : profile?.learnSkills;
    const ownLevel = ownSkills?.find(
      ({ name }) => name.toLowerCase() === lesson.skill.toLowerCase(),
    )?.level;
    const currentLevel =
      parsed.data.level ?? (lesson.role === "learn" ? ownLevel : undefined);
    // Send only the public skill label, level, timing, role and voluntary note.
    const flow = kind === "plan" ? "learning-plan" : "learning-next";
    const result = await demoAiJson({
      ...context,
      flow,
      instruction:
        kind === "plan"
          ? `Write three concrete stages for the scheduled peer lesson: a topic and preparation, a practical exercise, and a way to check the learning outcome. Fit the session duration and use the available study time to scope independent preparation and follow-up. Adapt the difficulty to the stated level and use the lesson skill as the teacher's subject. Treat the optional note as the learner's goal. Include the expected artifact or observable outcome. ${planContract} Example JSON ${format}.`
          : `Suggest independent practice after a confirmed peer lesson. Tie three concrete steps and an observable outcome to the learner's voluntary reflection if present, without assuming results. ${planContract} Example JSON ${format}.`,
      data: {
        skill: lesson.skill,
        goal:
          goal ??
          (kind === "plan" &&
          process.env.SKILLSWAP_HOSTED_COURSE !== "true" &&
          exchange.isInitiator &&
          lesson.role === "learn" &&
          isSafeLearningText(exchange.goal)
            ? exchange.goal
            : undefined),
        role: lesson.role,
        learnerLevel: currentLevel,
        teacherLevel: lesson.role === "teach" ? ownLevel : undefined,
        sessionMinutes: exchangeRules.minutes,
        studyMinutes: parsed.data.minutes,
      },
      schema: demoGeneratedLearningAdvice,
    });
    const material: DemoLearningResult =
      result.mode === "live"
        ? { mode: "live", skill: lesson.skill, advice: result.value }
        : { ...result, skill: lesson.skill };
    await persistAiMaterial(flow, "generate", async () => {
      await db
        .insert(demoLearningMaterials)
        .values({
          accountId: authUserId,
          lessonId,
          kind,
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
    });
    return demoJson(material);
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function PUT(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const input = demoLearningEdit.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_goal" }, 400);
    const { exchange: exchangeId, lesson: lessonId, ...advice } = input.data;
    if (
      !Object.values(advice)
        .flat()
        .every((line) => isSafeLearningText(line ?? ""))
    )
      return demoJson({ error: "invalid_goal" }, 400);

    const exchange = await getExchange(authUserId, exchangeId);
    const lesson = exchange.lessons.find(({ id }) => id === lessonId);
    if (!lesson) return demoJson({ error: "not_found" }, 404);
    if (!planCanBeUpdated(exchange.status, lesson.status))
      return demoJson({ error: "changed" }, 409);

    const ownerPlan = and(
      eq(demoLearningMaterials.accountId, authUserId),
      eq(demoLearningMaterials.lessonId, lessonId),
      eq(demoLearningMaterials.kind, "plan"),
    );
    const material = await persistAiMaterial("learning-plan", "edit", () =>
      db.transaction(async (tx) => {
        const [saved] = await tx
          .select({ result: demoLearningMaterials.result })
          .from(demoLearningMaterials)
          .where(ownerPlan)
          .for("update");
        if (!saved) return null;
        const result: DemoLearningResult = {
          ...saved.result,
          advice,
          edited: true,
        };
        await tx.update(demoLearningMaterials).set({ result }).where(ownerPlan);
        return result;
      }),
    );
    return material
      ? demoJson(material)
      : demoJson({ error: "not_found" }, 404);
  } catch (error) {
    return demoExchangeError(error);
  }
}
