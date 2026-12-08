import { and, eq, sql } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoEvents, demoProfiles } from "@/src/db/demo-schema";
import { rankDemoMatches } from "./matching";
import { getDemoProfile, listDemoProfiles } from "./profiles";

export async function getMatchSelection(
  owner: string,
  partner: string,
  skill: string,
  match: string,
) {
  const profile = await getDemoProfile(owner);
  if (!profile) return null;
  const [result] = await db
    .select({ id: demoEvents.id })
    .from(demoEvents)
    .where(
      and(
        eq(demoEvents.actorProfileId, profile.id),
        eq(demoEvents.eventName, "match_results_shown"),
        sql`${demoEvents.properties}->>'matchRequestId' = ${match}`,
        sql`${demoEvents.properties}->'candidateIds' ? ${partner}`,
      ),
    )
    .limit(1);
  if (!result) return null;
  const target = (await listDemoProfiles({}, null)).find(
    ({ id }) => id === partner,
  );
  const [candidate] = target ? rankDemoMatches(profile, [target], skill) : [];
  if (!candidate) return null;
  const [row] = await db
    .select({ owner: demoProfiles.accountId })
    .from(demoProfiles)
    .where(and(eq(demoProfiles.id, partner), eq(demoProfiles.visible, true)))
    .limit(1);
  return { profile, candidate, partnerOwner: row?.owner ?? null };
}
