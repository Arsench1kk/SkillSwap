import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db/client";
import { demoTrustReviews } from "@/src/db/demo-polish-schema";
import { demoProfiles } from "@/src/db/demo-schema";
import { requireAccountSession } from "@/src/lib/account-session";
import { containsContactData } from "@/src/domain/events";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { isDemoAdmin } from "@/src/services/demo/exchanges";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { recordDemoEvent } from "@/src/services/demo/profiles";

const reason = z.enum(["misleading", "inappropriate", "other"]);
const action = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("skill"),
    skill: z.string().trim().min(1).max(50),
  }),
  z.strictObject({ kind: z.literal("report"), profileId: z.uuid(), reason }),
  z.strictObject({
    kind: z.literal("review"),
    id: z.uuid(),
    decision: z.enum(["approved", "dismissed"]),
  }),
]);

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const admin = await isDemoAdmin(authUserId);
    const queue = new URL(request.url).searchParams.get("queue") === "1";
    if (queue && !admin) return demoJson({ error: "access_denied" }, 403);
    const reviews = await db
      .select({
        id: demoTrustReviews.id,
        kind: demoTrustReviews.kind,
        subject: demoTrustReviews.subject,
        state: demoTrustReviews.state,
        name: demoProfiles.details,
      })
      .from(demoTrustReviews)
      .innerJoin(demoProfiles, eq(demoTrustReviews.profileId, demoProfiles.id))
      .where(
        queue
          ? eq(demoTrustReviews.state, "pending")
          : eq(demoTrustReviews.accountId, authUserId),
      )
      .orderBy(desc(demoTrustReviews.createdAt))
      .limit(50);
    return demoJson({
      reviews: reviews.map(({ name, ...review }) => ({
        ...review,
        profileName: name.displayName,
      })),
    });
  } catch (error) {
    return demoApiError(error);
  }
}

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const parsed = action.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return demoJson({ error: "invalid" }, 400);
    const input = parsed.data;
    if (input.kind === "review") {
      if (!(await isDemoAdmin(authUserId)))
        return demoJson({ error: "access_denied" }, 403);
      return db.transaction(async (tx) => {
        const [updated] = await tx
          .update(demoTrustReviews)
          .set({ state: input.decision })
          .where(
            and(
              eq(demoTrustReviews.id, input.id),
              eq(demoTrustReviews.state, "pending"),
            ),
          )
          .returning({ kind: demoTrustReviews.kind });
        if (updated)
          await recordDemoEvent(
            tx,
            "trust_review_resolved",
            null,
            { reason: input.decision },
            `trust-review:${input.id}`,
          );
        return updated
          ? demoJson({ success: true })
          : demoJson({ error: "changed" }, 409);
      });
    }
    return db.transaction(async (tx) => {
      const [actor] = await tx
        .select({ id: demoProfiles.id, details: demoProfiles.details })
        .from(demoProfiles)
        .where(eq(demoProfiles.accountId, authUserId))
        .limit(1);
      if (!actor) return demoJson({ error: "profile_required" }, 409);
      const target =
        input.kind === "skill"
          ? actor
          : (
              await tx
                .select({ id: demoProfiles.id })
                .from(demoProfiles)
                .where(
                  and(
                    eq(demoProfiles.id, input.profileId),
                    eq(demoProfiles.visible, true),
                    ne(demoProfiles.id, actor.id),
                  ),
                )
                .limit(1)
            )[0];
      const subject = input.kind === "report" ? input.reason : input.skill;
      if (
        !target ||
        (input.kind === "skill" &&
          (containsContactData(subject) ||
            !actor.details.teachSkills.some(({ name }) => name === subject)))
      )
        return demoJson({ error: "invalid" }, 400);
      const [record] = await tx
        .insert(demoTrustReviews)
        .values({
          accountId: authUserId,
          profileId: target.id,
          kind: input.kind,
          subject,
        })
        .onConflictDoNothing()
        .returning({ id: demoTrustReviews.id });
      if (record)
        await recordDemoEvent(
          tx,
          input.kind === "skill"
            ? "skill_review_requested"
            : "profile_reported",
          actor.id,
          {},
          `trust-request:${record.id}`,
        );
      return demoJson({ success: true, created: Boolean(record) });
    });
  } catch (error) {
    return demoApiError(error);
  }
}
