import { randomUUID } from "node:crypto";
import {
  demoMatchInput,
  type DemoMatchResult,
} from "@/src/contracts/demo-match";
import { db } from "@/src/db/client";
import { classifyDemoSkill } from "@/src/services/demo/categories";
import { containsContactData } from "@/src/domain/events";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import {
  interpretLearningGoal,
  rankDemoMatches,
} from "@/src/services/demo/matching";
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
      containsContactData(input.data.goal) ||
      containsContactData(input.data.skill ?? "")
    )
      return demoJson({ error: "invalid_goal" }, 400);
    const profile = await getDemoProfile(session.authUserId);
    if (!profile) return demoJson({ error: "profile_required" }, 409);

    const catalog = await listDemoProfiles({}, null);
    const interpretedSkill =
      input.data.skill ??
      interpretLearningGoal(
        input.data.goal,
        catalog.flatMap((item) => item.teachSkills.map(({ name }) => name)),
      );
    const id = randomUUID();
    const candidates = interpretedSkill
      ? rankDemoMatches(profile, catalog, interpretedSkill)
      : [];
    const properties = {
      matchRequestId: id,
      engineMode: "local" as const,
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
      mode: "local",
      interpretedSkill,
      candidates,
    } satisfies DemoMatchResult);
  } catch (error) {
    return demoApiError(error);
  }
}
