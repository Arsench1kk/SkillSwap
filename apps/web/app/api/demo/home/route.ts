import { and, eq, sql } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoReviews } from "@/src/db/demo-communications-schema";
import { demoTrustReviews } from "@/src/db/demo-polish-schema";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { rankDemoMatches } from "@/src/services/demo/matching";
import { getDemoProfile, listDemoProfiles } from "@/src/services/demo/profiles";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const profile = await getDemoProfile(authUserId);
    if (!profile)
      return demoJson({ recommendations: [], reputation: null, verified: [] });
    const [catalog, [reputation], approved] = await Promise.all([
      listDemoProfiles({}, null),
      db
        .select({
          count: sql<number>`count(*)::int`,
          trust: sql<
            number | null
          >`round(avg(${demoReviews.trust}), 1)::float8`,
          usefulness: sql<
            number | null
          >`round(avg(${demoReviews.useful}), 1)::float8`,
        })
        .from(demoReviews)
        .where(
          and(
            eq(demoReviews.recipientId, authUserId),
            eq(demoReviews.publicReview, true),
          ),
        ),
      db
        .select({ skill: demoTrustReviews.subject })
        .from(demoTrustReviews)
        .where(
          and(
            eq(demoTrustReviews.profileId, profile.id),
            eq(demoTrustReviews.kind, "skill"),
            eq(demoTrustReviews.state, "approved"),
          ),
        ),
    ]);
    const candidates = profile.learnSkills
      .flatMap(({ name }) => rankDemoMatches(profile, catalog, name))
      .filter(({ bookable }) => bookable)
      .sort(
        (a, b) =>
          Number(b.kind === "SWAP") - Number(a.kind === "SWAP") ||
          b.score - a.score,
      );
    const unique = new Set<string>();
    const recommendations = candidates
      .filter(({ id }) => {
        if (unique.has(id)) return false;
        unique.add(id);
        return true;
      })
      .slice(0, 3)
      .map((candidate) => ({
        ...candidate,
        avatarUrl: catalog.find(({ id }) => id === candidate.id)?.avatarUrl,
        synthetic:
          catalog.find(({ id }) => id === candidate.id)?.synthetic ?? false,
      }));
    return demoJson({
      recommendations,
      reputation: reputation?.count ? reputation : null,
      verified: approved
        .map(({ skill }) => skill)
        .filter((skill) =>
          profile.teachSkills.some(({ name }) => name === skill),
        ),
    });
  } catch (error) {
    return demoApiError(error);
  }
}
