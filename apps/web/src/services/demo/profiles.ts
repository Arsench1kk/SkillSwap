import { earnedMedals } from "./achievements";
import { and, asc, eq, inArray, isNotNull, or, desc, sql } from "drizzle-orm";
import {
  profileSkillKey,
  type DemoCatalogInput,
  type DemoProfile,
  type DemoProfileInput,
  type DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import { db } from "@/src/db/client";
import { containsContactData } from "@/src/domain/events";
import { demoReviews } from "@/src/db/demo-communications-schema";
import { demoTrustReviews } from "@/src/db/demo-polish-schema";
import { classifyDemoDiscipline } from "./categories";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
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

export function demoProfileHasContactData(profile: DemoProfileInput): boolean {
  return [
    profile.displayName,
    profile.university,
    profile.bio,
    ...profile.teachSkills.map(({ name }) => name),
    ...profile.learnSkills.map(({ name }) => name),
    ...(profile.portfolio ?? []).flatMap(({ title, description, skill }) => [
      title,
      description ?? "",
      skill ?? "",
    ]),
  ].some(containsContactData);
}

export function writeDemoProfile(accountId: string, input: DemoProfileInput) {
  return db.transaction((tx) => persistDemoProfile(tx, accountId, input));
}

export async function persistDemoProfile(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  accountId: string,
  input: DemoProfileInput,
  mode: "upsert" | "create" = "upsert",
) {
  const { visible, ...details } = input;
  const updatedAt = new Date();
  const insert = tx
    .insert(demoProfiles)
    .values({ accountId, details, visible, updatedAt });
  const [created] = await (
    mode === "create"
      ? insert.onConflictDoNothing({ target: demoProfiles.accountId })
      : insert.onConflictDoUpdate({
          target: demoProfiles.accountId,
          set: { details, visible, updatedAt },
        })
  ).returning(profileColumns);
  if (created) {
    await recordDemoEvent(
      tx,
      "onboarding_completed",
      created.id,
      {},
      `onboarding:${created.id}`,
    );
    return toProfile(created);
  }

  const [existing] = await tx
    .select(profileColumns)
    .from(demoProfiles)
    .where(eq(demoProfiles.accountId, accountId));
  if (!existing) throw new Error("Profile was not persisted");
  return toProfile(existing);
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
      accountId: demoProfiles.accountId,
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

  const actor = accountId ? await getDemoProfile(accountId) : null;
  function sharedSkills<T extends { name: string }>(
    a: T[],
    b: { name: string }[],
  ) {
    const targets = new Set(b.map(({ name }) => profileSkillKey(name)));
    return a
      .filter(({ name }) => targets.has(profileSkillKey(name)))
      .map(({ name }) => name);
  }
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
          ({ name }) => classifyDemoDiscipline(name) === category,
        )) &&
      (!mutual ||
        (actor &&
          id !== actor.id &&
          sharedSkills(actor.teachSkills, details.learnSkills).length > 0 &&
          sharedSkills(actor.learnSkills, details.teachSkills).length > 0)),
  );
  if (
    actor &&
    !profileId &&
    (q || city || language || side || saved || mutual || day || category)
  )
    await recordDemoEvent(db, "search_performed", actor.id, {
      resultCount: filtered.length,
      filteredByCity: Boolean(city),
      filteredByLanguage: Boolean(language),
      savedOnly: Boolean(saved),
      category:
        category === "business" ||
        category === "marketing" ||
        category === "education"
          ? "other"
          : category,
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
  const owner = profileId ? filtered[0]?.accountId : null;
  const ownerAgreements = owner
    ? or(
        eq(demoAgreements.initiatorId, owner),
        eq(demoAgreements.partnerId, owner),
      )
    : undefined;
  function confirmedSession(taughtByOwner: boolean) {
    const teacherId = sql`CASE lesson.value->>'teacher'
      WHEN 'initiator' THEN ${demoAgreements.initiatorId}
      WHEN 'partner' THEN ${demoAgreements.partnerId}
    END`;
    const match = taughtByOwner
      ? sql`${teacherId} = ${owner}`
      : sql`${teacherId} <> ${owner}`;
    return sql<boolean>`coalesce(bool_or(EXISTS (
      SELECT 1 FROM jsonb_array_elements(${demoAgreements.lessons}) AS lesson
      WHERE lesson.value->>'status' = 'confirmed' AND ${match}
    )), false)`;
  }
  const [[progress], threads] = await Promise.all([
    ownerAgreements
      ? db
          .select({
            count: sql<number>`count(*) FILTER (WHERE ${demoAgreements.status} = 'completed')::int`,
            completedSwap: sql<boolean>`coalesce(bool_or(
              ${demoAgreements.status} = 'completed' AND ${demoAgreements.kind} = 'SWAP'
            ), false)`,
            taughtSession: confirmedSession(true),
            firstLearningSession: confirmedSession(false),
          })
          .from(demoAgreements)
          .where(ownerAgreements)
      : [],
    ownerAgreements && accountId && owner !== accountId
      ? db
          .select({ id: demoAgreements.id })
          .from(demoAgreements)
          .where(
            and(
              ownerAgreements,
              or(
                eq(demoAgreements.initiatorId, accountId),
                eq(demoAgreements.partnerId, accountId),
              ),
            ),
          )
          .orderBy(desc(demoAgreements.createdAt))
          .limit(1)
      : [],
  ]);
  const earned =
    owner &&
    filtered[0]?.details.showcase?.length &&
    !filtered[0].details.achievementsHidden
      ? await earnedMedals(owner)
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
    }) => {
      const {
        avatarImage,
        bannerImage,
        portfolioHidden,
        achievementsHidden,
        showcase,
        ...publicFields
      } = profile;
      return {
        ...publicFields,
        portfolio: portfolioHidden ? undefined : profile.portfolio,
        avatarUrl: avatarImage
          ? `/api/demo/profile-media/${id}?kind=avatar`
          : undefined,
        bannerUrl: bannerImage
          ? `/api/demo/profile-media/${id}?kind=banner`
          : undefined,
        medals: earned.filter(({ id }) => showcase?.includes(id)),
        id,
        synthetic,
        saved: isSaved,
        canSave,
        bookable,
        compatibility:
          actor && actor.id !== id
            ? {
                learn: sharedSkills(profile.teachSkills, actor.learnSkills),
                teach: sharedSkills(actor.teachSkills, profile.learnSkills),
              }
            : undefined,
        messageExchangeId: threads[0]?.id,
        completedExchanges: progress?.count,
        achievements:
          !achievementsHidden && progress
            ? {
                completedSwap: progress.completedSwap,
                taughtSession: progress.taughtSession,
                firstLearningSession: progress.firstLearningSession,
              }
            : undefined,
        verifiedSkills: verification
          .filter(
            (proof) =>
              proof.id === id &&
              profile.teachSkills.some(({ name }) => name === proof.skill),
          )
          .map(({ skill }) => skill),
        reputation: scores?.count ? scores : null,
      };
    },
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
