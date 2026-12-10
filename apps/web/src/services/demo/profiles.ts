import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type {
  DemoCatalogInput,
  DemoProfile,
  DemoProfileInput,
  DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import { db } from "@/src/db/client";
import { demoReviews } from "@/src/db/demo-communications-schema";
import { demoTrustReviews } from "@/src/db/demo-polish-schema";
import { classifyDemoSkill } from "./categories";
import {
  demoEvents,
  demoProfiles,
  demoSavedProfiles,
  type DemoEventKind,
  type DemoEventProperties,
} from "@/src/db/demo-schema";

const profileColumns = {
  id: demoProfiles.id,
  details: demoProfiles.details,
  visible: demoProfiles.visible,
  synthetic: demoProfiles.synthetic,
};

type ProfileRow = Pick<
  typeof demoProfiles.$inferSelect,
  keyof typeof profileColumns
>;
type EventWriter = Pick<typeof db, "insert">;

function toProfile({ details, ...identity }: ProfileRow): DemoProfile {
  return { ...details, ...identity };
}

export function recordDemoEvent(
  connection: EventWriter,
  eventName: DemoEventKind,
  actorProfileId: string | null,
  properties: DemoEventProperties,
  operationKey?: string,
) {
  return connection
    .insert(demoEvents)
    .values({
      eventName,
      actorProfileId,
      properties,
      operationKey,
      dataset: "observed_demo",
    })
    .onConflictDoNothing({ target: demoEvents.operationKey });
}

export async function getDemoProfile(accountId: string) {
  const [row] = await db
    .select(profileColumns)
    .from(demoProfiles)
    .where(eq(demoProfiles.accountId, accountId));
  return row ? toProfile(row) : null;
}

export function writeDemoProfile(accountId: string, input: DemoProfileInput) {
  const { visible, ...details } = input;
  return db.transaction(async (tx) => {
    const updatedAt = new Date();
    const [profile] = await tx
      .insert(demoProfiles)
      .values({ accountId, details, visible, updatedAt })
      .onConflictDoUpdate({
        target: demoProfiles.accountId,
        set: { details, visible, updatedAt },
      })
      .returning(profileColumns);
    await recordDemoEvent(
      tx,
      "onboarding_completed",
      profile.id,
      {},
      `onboarding:${profile.id}`,
    );
    return toProfile(profile);
  });
}

export async function listDemoProfiles(
  {
    profileId,
    q,
    city,
    language,
    side,
    saved,
    mutual,
    day,
    category,
    sort,
  }: DemoCatalogInput,
  accountId: string | null,
): Promise<DemoPublicProfile[]> {
  if ((saved || mutual) && !accountId) return [];

  const details = demoProfiles.details;
  const searchableSkills =
    side === "teach"
      ? sql`${details}->'teachSkills'`
      : side === "learn"
        ? sql`${details}->'learnSkills'`
        : sql`(${details}->'teachSkills') || (${details}->'learnSkills')`;
  const matchesQuery = q
    ? sql`(${side ? sql`false` : sql`position(lower(${q}) in lower(${details}->>'displayName')) > 0`}
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(${searchableSkills}) AS skill
        WHERE position(lower(${q}) in lower(skill->>'name')) > 0
      ))`
    : undefined;

  const reputation = db
    .select({
      owner: demoReviews.recipientId,
      count: sql<number>`count(*)::int`.as("review_count"),
      usefulness: sql<number>`round(avg(${demoReviews.useful}), 1)::float8`.as(
        "review_usefulness",
      ),
      trust: sql<number>`round(avg(${demoReviews.trust}), 1)::float8`.as(
        "review_trust",
      ),
    })
    .from(demoReviews)
    .where(eq(demoReviews.publicReview, true))
    .groupBy(demoReviews.recipientId)
    .as("public_reputation");

  const rows = await db
    .select({
      ...profileColumns,
      scores: {
        count: reputation.count,
        usefulness: reputation.usefulness,
        trust: reputation.trust,
      },
      saved: sql<boolean>`${demoSavedProfiles.profileId} IS NOT NULL`,
      bookable: sql<boolean>`${demoProfiles.accountId} IS NOT NULL`,
      canSave: accountId
        ? sql<boolean>`${demoProfiles.accountId} IS DISTINCT FROM ${accountId}`
        : sql<boolean>`false`,
    })
    .from(demoProfiles)
    .leftJoin(reputation, eq(reputation.owner, demoProfiles.accountId))
    .leftJoin(
      demoSavedProfiles,
      accountId
        ? and(
            eq(demoSavedProfiles.profileId, demoProfiles.id),
            eq(demoSavedProfiles.accountId, accountId),
          )
        : sql`false`,
    )
    .where(
      and(
        eq(demoProfiles.visible, true),
        profileId ? eq(demoProfiles.id, profileId) : undefined,
        city ? sql`${details}->>'city' = ${city}` : undefined,
        language ? sql`${details}->'languages' ? ${language}` : undefined,
        saved ? isNotNull(demoSavedProfiles.profileId) : undefined,
        matchesQuery,
        day
          ? sql`EXISTS (SELECT 1 FROM jsonb_array_elements(${details}->'availability') AS times WHERE times->>'day' = ${day})`
          : undefined,
      ),
    )
    .orderBy(
      ...(sort === "reviews"
        ? [sql`coalesce(${reputation.count}, 0) DESC`]
        : []),
      asc(sql`lower(${details}->>'displayName')`),
      asc(demoProfiles.id),
    )
    .limit(100);

  const actor =
    accountId &&
    (q || city || language || side || saved || mutual || day || category)
      ? await getDemoProfile(accountId)
      : null;
  const hasSkill = (a: { name: string }[], b: { name: string }[]) =>
    a.some(({ name }) =>
      b.some((other) => other.name.toLowerCase() === name.toLowerCase()),
    );
  function rehearsalKey(details: Omit<DemoProfileInput, "visible">) {
    return JSON.stringify([
      details.displayName.trim().toLowerCase(),
      details.teachSkills.map(({ name }) => name.toLowerCase()).sort(),
      details.learnSkills.map(({ name }) => name.toLowerCase()).sort(),
    ]);
  }
  const connectedDemoProfiles = new Set(
    rows.flatMap(({ synthetic, bookable, details }) =>
      synthetic && bookable ? [rehearsalKey(details)] : [],
    ),
  );
  const filtered = rows.filter(
    ({ id, details, synthetic, bookable }) =>
      (!synthetic ||
        bookable ||
        !connectedDemoProfiles.has(rehearsalKey(details))) &&
      (!category ||
        [...details.teachSkills, ...details.learnSkills].some(
          ({ name }) => classifyDemoSkill(name) === category,
        )) &&
      (!mutual ||
        (actor &&
          id !== actor.id &&
          hasSkill(actor.teachSkills, details.learnSkills) &&
          hasSkill(actor.learnSkills, details.teachSkills))),
  );
  if (actor)
    await recordDemoEvent(db, "search_performed", actor.id, {
      resultCount: filtered.length,
      filteredByCity: Boolean(city),
      filteredByLanguage: Boolean(language),
      savedOnly: Boolean(saved),
      category,
    });

  const verification = filtered.length
    ? await db
        .select({
          id: demoTrustReviews.profileId,
          skill: demoTrustReviews.subject,
        })
        .from(demoTrustReviews)
        .where(
          and(
            inArray(
              demoTrustReviews.profileId,
              filtered.map(({ id }) => id),
            ),
            eq(demoTrustReviews.kind, "skill"),
            eq(demoTrustReviews.state, "approved"),
          ),
        )
    : [];
  return filtered.map(
    ({
      details: profile,
      id,
      synthetic,
      saved: isSaved,
      canSave,
      bookable,
      scores,
    }) => ({
      ...profile,
      id,
      synthetic,
      saved: isSaved,
      canSave,
      bookable,
      verifiedSkills: verification
        .filter(
          (proof) =>
            proof.id === id &&
            profile.teachSkills.some(({ name }) => name === proof.skill),
        )
        .map(({ skill }) => skill),
      reputation: scores?.count ? scores : null,
    }),
  );
}

export async function setDemoProfileSaved(
  accountId: string,
  profileId: string,
  saving: boolean,
) {
  if (!saving) {
    await db
      .delete(demoSavedProfiles)
      .where(
        and(
          eq(demoSavedProfiles.accountId, accountId),
          eq(demoSavedProfiles.profileId, profileId),
        ),
      );
    return true;
  }

  return db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: demoProfiles.id, accountId: demoProfiles.accountId })
      .from(demoProfiles)
      .where(
        and(eq(demoProfiles.id, profileId), eq(demoProfiles.visible, true)),
      )
      .for("share");
    if (!target || target.accountId === accountId) return false;
    await tx
      .insert(demoSavedProfiles)
      .values({ accountId, profileId })
      .onConflictDoNothing();
    return true;
  });
}
