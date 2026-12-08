import { and, eq, sql } from "drizzle-orm";
import { demoOfferPreviewInput } from "@/src/contracts/demo-match";
import { db } from "@/src/db/client";
import { demoEvents } from "@/src/db/demo-schema";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { rankDemoMatches } from "@/src/services/demo/matching";
import {
  getDemoProfile,
  listDemoProfiles,
  recordDemoEvent,
} from "@/src/services/demo/profiles";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const session = await requireAccountSession(request.headers);
    const query = new URL(request.url).searchParams;
    const input = demoOfferPreviewInput.safeParse({
      partner: query.get("partner"),
      skill: query.get("skill"),
      match: query.get("match"),
    });
    if (!input.success) return demoJson({ error: "unavailable" }, 404);
    const profile = await getDemoProfile(session.authUserId);
    if (!profile) return demoJson({ error: "profile_required" }, 409);

    const [result] = await db
      .select({ id: demoEvents.id })
      .from(demoEvents)
      .where(
        and(
          eq(demoEvents.actorProfileId, profile.id),
          eq(demoEvents.eventName, "match_results_shown"),
          sql`${demoEvents.properties}->>'matchRequestId' = ${input.data.match}`,
          sql`${demoEvents.properties}->'candidateIds' ? ${input.data.partner}`,
        ),
      )
      .limit(1);
    if (!result) return demoJson({ error: "unavailable" }, 404);

    const catalog = await listDemoProfiles({}, null);
    const target = catalog.find(({ id }) => id === input.data.partner);
    const [candidate] = target
      ? rankDemoMatches(profile, [target], input.data.skill)
      : [];
    if (!candidate) return demoJson({ error: "unavailable" }, 404);

    await recordDemoEvent(
      db,
      "match_selected",
      profile.id,
      {
        matchRequestId: input.data.match,
        engineMode: "local",
        offerKind: candidate.kind,
      },
      `match-selected:${input.data.match}:${candidate.id}`,
    );
    return demoJson({ candidate });
  } catch (error) {
    return demoApiError(error);
  }
}
