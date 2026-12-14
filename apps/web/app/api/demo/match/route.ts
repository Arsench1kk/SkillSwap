import { randomUUID } from "node:crypto";
import {
  demoMatchInput,
  type DemoMatchResult,
} from "@/src/contracts/demo-match";
import { db } from "@/src/db/client";
import { classifyDemoSkill } from "@/src/services/demo/categories";
import { isSafeLearningText } from "@/src/services/demo/deepseek";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { findDemoMatches } from "@/src/services/demo/ai-matching";
import {
  getDemoProfile,
  listDemoProfiles,
  recordDemoEvent,
} from "@/src/services/demo/profiles";

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const session = await requireAccountSession(request.headers);
    const input = demoMatchInput.safeParse(
      await request.json().catch(() => null),
    );
    if (
      !input.success ||
      !isSafeLearningText(input.data.goal) ||
      !isSafeLearningText(input.data.skill ?? "") ||
      !isSafeLearningText(input.data.clarification ?? "") ||
      input.data.clarifications?.some((text) => !isSafeLearningText(text))
    )
      return demoJson({ error: "invalid_goal" }, 400);
    const profile = await getDemoProfile(session.authUserId);
    if (!profile) return demoJson({ error: "profile_required" }, 409);

    const catalog = await listDemoProfiles(
      input.data.partner ? { profileId: input.data.partner } : {},
      session.authUserId,
    );
    const { engine, fallback, intent, interpretedSkill, candidates } =
      await findDemoMatches(session.authUserId, profile, catalog, input.data);
    const id = randomUUID();
    const properties = {
      matchRequestId: id,
      engineMode: engine,
      engineFallback: fallback,
      category: interpretedSkill
        ? classifyDemoSkill(interpretedSkill)
        : undefined,
    };
    await db.transaction(async (tx) => {
      await recordDemoEvent(tx, "match_requested", profile.id, properties);
      await recordDemoEvent(tx, "match_results_shown", profile.id, {
        ...properties,
        resultCount: candidates.length,
        mutualCount: candidates.filter(({ kind }) => kind === "SWAP").length,
        candidateIds: candidates.map((candidate) => candidate.id),
      });
    });
    return demoJson({
      id,
      mode: engine,
      fallback,
      intent,
      interpretedSkill,
      candidates,
    } satisfies DemoMatchResult);
  } catch (error) {
    return demoApiError(error);
  }
}
