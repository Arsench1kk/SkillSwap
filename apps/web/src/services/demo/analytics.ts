import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db/client";
import {
  demoEvents,
  demoProfiles,
  type DemoEventKind,
  type DemoEventProperties,
} from "@/src/db/demo-schema";
import { demoWallets } from "@/src/db/demo-wallet-schema";

const day = 86_400_000;
const hour = 3_600_000;

export const demoAnalyticsFilters = z.strictObject({
  dataset: z
    .enum(["synthetic_history", "observed_demo"])
    .default("synthetic_history"),
  days: z.enum(["7", "30", "56"]).default("56"),
  kind: z.enum(["SWAP", "LESSON"]).optional(),
  source: z.enum(["direct", "referral"]).optional(),
  category: z
    .enum(["design", "data", "programming", "languages", "other"])
    .optional(),
});
type Filters = z.infer<typeof demoAnalyticsFilters>;
type Event = {
  id: string;
  eventName: DemoEventKind;
  actorProfileId: string | null;
  properties: DemoEventProperties;
  occurredAt: Date;
};

const staged = [
  ["signup", new Set<DemoEventKind>(["signup_completed"])],
  ["onboarding", new Set<DemoEventKind>(["onboarding_completed"])],
  [
    "discovery",
    new Set<DemoEventKind>(["search_performed", "match_results_shown"]),
  ],
  ["offer", new Set<DemoEventKind>(["offer_sent"])],
  ["accept", new Set<DemoEventKind>(["offer_accepted"])],
  ["lesson", new Set<DemoEventKind>(["session_confirmed"])],
] as const;
const activeNames = new Set<DemoEventKind>([
  "search_performed",
  "match_results_shown",
  "offer_sent",
  "offer_accepted",
  "session_confirmed",
  "feedback_submitted",
]);
const ratio = (part: number, whole: number) =>
  whole > 0 ? part / whole : null;
const avg = (numbers: number[]) =>
  numbers.length
    ? numbers.reduce((sum, next) => sum + next, 0) / numbers.length
    : null;
function median(numbers: number[]) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return null;
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}
function firstByActor(events: Event[]) {
  const result = new Map<string, Event>();
  for (const event of events)
    if (event.actorProfileId && !result.has(event.actorProfileId))
      result.set(event.actorProfileId, event);
  return result;
}

function unique(events: Event[], property: "sessionId" | "agreementId") {
  return new Set(
    events.map((event) => event.properties[property]).filter(Boolean),
  ).size;
}

const localDay = (value: Date) =>
  Math.floor((value.getTime() + 5 * hour) / day);
const localWeek = (value: Date) => Math.floor((localDay(value) + 3) / 7);

export function aggregateAnalytics(
  events: Event[],
  filters: Filters,
  now: Date,
  liveWallet?: { available: number; reserved: number },
) {
  const since = new Date(now.getTime() - Number(filters.days) * day);
  const historical = events
    .filter((event) => event.occurredAt <= now)
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  const signupMap = firstByActor(
    historical.filter((event) => event.eventName === "signup_completed"),
  );
  const agreements = new Set(
    historical
      .filter(
        (event) =>
          event.properties.agreementId &&
          (!filters.kind || event.properties.offerKind === filters.kind) &&
          (!filters.category || event.properties.category === filters.category),
      )
      .map((event) => event.properties.agreementId),
  );
  const eligibleActors = new Set(
    historical
      .filter(
        (event) =>
          (!filters.kind || event.properties.offerKind === filters.kind) &&
          (!filters.category || event.properties.category === filters.category),
      )
      .map((event) => event.actorProfileId),
  );
  const segmented = historical.filter(
    ({ properties, actorProfileId }) =>
      !(filters.kind || filters.category) ||
      (properties.agreementId && agreements.has(properties.agreementId)) ||
      (!properties.agreementId &&
        !properties.offerKind &&
        !properties.category &&
        eligibleActors.has(actorProfileId)) ||
      ((!filters.kind || properties.offerKind === filters.kind) &&
        (!filters.category || properties.category === filters.category)),
  );
  const actorSource = (actor: string | null) =>
    actor ? signupMap.get(actor)?.properties.source : undefined;
  const filtered = segmented.filter(
    ({ actorProfileId }) =>
      !filters.source || actorSource(actorProfileId) === filters.source,
  );
  const agreementSource = new Map<string, ReturnType<typeof actorSource>>();
  for (const { eventName, actorProfileId, properties } of historical) {
    if (eventName === "offer_sent" && properties.agreementId) {
      agreementSource.set(properties.agreementId, actorSource(actorProfileId));
    }
  }
  const attendanceEvents = segmented.filter(
    ({ eventName, properties }) =>
      (eventName === "session_confirmed" ||
        eventName === "session_no_show_verified") &&
      (!filters.source ||
        (properties.agreementId &&
          agreementSource.get(properties.agreementId) === filters.source)),
  );
  const period = filtered.filter((event) => event.occurredAt >= since);
  const named = (name: DemoEventKind) =>
    period.filter((event) => event.eventName === name);
  const signup = named("signup_completed");
  const matchRequests = named("match_results_shown");
  const lesson = named("session_confirmed");
  const reviews = named("feedback_submitted").filter(
    (event) => event.properties.reviewerRole === "learner",
  );
  const completed = named("exchange_completed").filter(
    (event) => event.properties.offerKind === "SWAP",
  );
  const resolved = named("dispute_resolved");
  const disputed = named("dispute_opened");
  const terminal = period.filter(
    (event) =>
      event.properties.offerKind === "SWAP" &&
      (
        [
          "exchange_completed",
          "exchange_cancelled",
          "dispute_resolved",
        ] as DemoEventKind[]
      ).includes(event.eventName),
  );
  const accepted = named("offer_accepted");
  const confirmedBySession = new Map<string, Event>();
  for (const event of filtered) {
    const { sessionId } = event.properties;
    if (
      event.eventName === "session_confirmed" &&
      sessionId &&
      !confirmedBySession.has(sessionId)
    ) {
      confirmedBySession.set(sessionId, event);
    }
  }
  const lessonIds = new Set(
    lesson.map((event) => event.properties.sessionId).filter(Boolean),
  );
  const rated = filtered.filter(
    (event) =>
      event.eventName === "feedback_submitted" &&
      event.properties.reviewerRole === "learner" &&
      lessonIds.has(event.properties.sessionId),
  );
  const verifiedConfirmedSessions = new Set(
    attendanceEvents
      .filter(({ eventName }) => eventName === "session_confirmed")
      .map(({ properties }) => properties.sessionId)
      .filter(Boolean),
  );
  const attendancePeriod = attendanceEvents.filter(
    ({ occurredAt }) => occurredAt >= since,
  );
  const verifiedMissed = unique(
    attendancePeriod.filter(
      ({ eventName, properties }) =>
        eventName === "session_no_show_verified" &&
        properties.sessionId &&
        !verifiedConfirmedSessions.has(properties.sessionId),
    ),
    "sessionId",
  );
  const verifiedAttendance =
    unique(
      attendancePeriod.filter(
        ({ eventName }) => eventName === "session_confirmed",
      ),
      "sessionId",
    ) + verifiedMissed;
  // Bucket by the time the learner confirmed the lesson. Later ratings enrich
  // the original week once available, and each learner counts once per bucket.
  const weekCount = Math.ceil(Number(filters.days) / 7);
  const successfulLearners = Array.from(
    { length: weekCount },
    () => new Set<string>(),
  );
  for (const review of filtered) {
    if (
      review.eventName !== "feedback_submitted" ||
      review.properties.reviewerRole !== "learner" ||
      (review.properties.usefulScore ?? 0) < 4 ||
      !review.properties.sessionId
    )
      continue;
    const confirmation = confirmedBySession.get(review.properties.sessionId);
    if (
      !confirmation ||
      confirmation.occurredAt < since ||
      confirmation.occurredAt > review.occurredAt
    )
      continue;
    const learner = review.actorProfileId ?? confirmation.actorProfileId;
    if (!learner) continue;
    const fromLatest = Math.floor(
      (now.getTime() - confirmation.occurredAt.getTime()) / (7 * day),
    );
    successfulLearners[Math.max(0, weekCount - 1 - fromLatest)].add(learner);
  }
  const learnerTrend = successfulLearners.map((learners, index) => ({
    since: new Date(
      Math.max(since.getTime(), now.getTime() - (weekCount - index) * 7 * day),
    ).toISOString(),
    until: new Date(
      now.getTime() - (weekCount - 1 - index) * 7 * day,
    ).toISOString(),
    count: learners.size,
  }));
  const started = named("topup_started");
  const succeeded = named("topup_succeeded");
  const unsuccessful = named("topup_failed");
  const failedCheckout = unsuccessful.filter(
    ({ properties }) => properties.reason !== "cancelled",
  );
  const cancelledCheckout = unsuccessful.filter(
    ({ properties }) => properties.reason === "cancelled",
  );
  const checkoutStudents = new Set(
    started.map((event) => event.actorProfileId).filter(Boolean),
  );
  const payingStudents = new Set(
    succeeded.map((event) => event.actorProfileId).filter(Boolean),
  );
  const invited = named("referral_attributed");
  const qualified = named("referral_qualified");
  const transferCredits = named("coins_transferred").filter(
    (event) => event.properties.incoming,
  );
  const sum = (rows: Event[], key: "amount" | "amountKzt" = "amount") =>
    rows.reduce((total, event) => total + (event.properties[key] ?? 0), 0);
  const funnelCounts = Array<number>(staged.length).fill(0);
  for (const [actor, entry] of firstByActor(signup)) {
    const chain = filtered.filter(
      (event) =>
        (event.actorProfileId === actor ||
          event.properties.beneficiaryId === actor) &&
        event.occurredAt >= entry.occurredAt &&
        event.occurredAt.getTime() - entry.occurredAt.getTime() <= 7 * day,
    );
    let next = 0;
    for (const event of chain) {
      if (next === staged.length) break;
      if (!staged[next][1].has(event.eventName)) continue;
      funnelCounts[next++] += 1;
    }
  }
  const meaningful = filtered.filter(
    (event) =>
      activeNames.has(event.eventName) &&
      ((event.eventName !== "search_performed" &&
        event.eventName !== "match_results_shown") ||
        Boolean(event.properties.resultCount)),
  );
  const cohort = (cohortName: "signup" | "first_lesson", entries: Event[]) => {
    const participants = [...firstByActor(entries).entries()].filter(
      ([, entry]) => entry.occurredAt >= since,
    );
    const localDayElapsed = (entry: Event) =>
      localDay(now) - localDay(entry.occurredAt);
    const localWeekElapsed = (entry: Event) =>
      localWeek(now) - localWeek(entry.occurredAt);
    const retentionWindow = (
      elapsed: (entry: Event) => number,
      target: number,
    ) => {
      const eligible = participants.filter(
        ([, entry]) => elapsed(entry) > target,
      );
      const returned = eligible.filter(([actor, entry]) =>
        meaningful.some(
          (event) =>
            event.actorProfileId === actor &&
            elapsed(entry) - elapsed(event) === target,
        ),
      ).length;
      return {
        eligible: eligible.length,
        returned,
        rate: ratio(returned, eligible.length),
      };
    };
    const daySeven = retentionWindow(localDayElapsed, 7);
    const nextWeek = retentionWindow(localWeekElapsed, 1);
    return {
      cohort: cohortName,
      size: participants.length,
      d7: daySeven.rate,
      w1: nextWeek.rate,
      daySeven,
      nextWeek,
    };
  };
  const elapsed = (targets: Event[]) =>
    median(
      [...firstByActor(targets)].flatMap(([actor, event]) => {
        const initial = signupMap.get(actor);
        return initial && initial.occurredAt <= event.occurredAt
          ? [(event.occurredAt.getTime() - initial.occurredAt.getTime()) / hour]
          : [];
      }),
    );
  const selected = new Set(
    named("match_selected").map((event) => event.properties.matchRequestId),
  );
  const opening = sum(
    filtered.filter(
      (event) => event.eventName === "coins_issued" && event.occurredAt < since,
    ),
  );
  const issuance = named("coins_issued");
  const issued = sum(issuance);
  const issuanceReasons = [
    "welcome",
    "profile_reward",
    "topup_succeeded",
    "swap_bonus",
    "challenge_reward",
    "referral_reward",
  ] as const;
  type IssuanceReason = (typeof issuanceReasons)[number];
  const issuanceTotals = new Map<IssuanceReason | "other", number>();
  for (const entry of issuance) {
    const reason = entry.properties.reason as IssuanceReason;
    const key = issuanceReasons.includes(reason) ? reason : "other";
    issuanceTotals.set(
      key,
      (issuanceTotals.get(key) ?? 0) + (entry.properties.amount ?? 0),
    );
  }
  const distribution = [1, 2, 3, 4, 5].map((score) => ({
    score,
    usefulness: reviews.filter(
      ({ properties }) => properties.usefulScore === score,
    ).length,
    trust: reviews.filter(({ properties }) => properties.trustScore === score)
      .length,
  }));
  const lessonCoins = sum(
    transferCredits.filter(
      (event) => event.properties.reason === "lesson_transfer",
    ),
  );
  const active = (days: number) =>
    new Set(
      meaningful
        .filter(
          (event) => event.occurredAt.getTime() >= now.getTime() - days * day,
        )
        .map((event) => event.actorProfileId)
        .filter(Boolean),
    ).size;

  return {
    dataset: filters.dataset,
    since: since.toISOString(),
    until: now.toISOString(),
    kpis: {
      weeklySuccessfulLearners: learnerTrend.at(-1)?.count ?? 0,
      active7: active(7),
      active30: active(30),
      confirmedLessons: unique(lesson, "sessionId"),
      completedSwaps: unique(completed, "agreementId"),
      feedbackCoverage: ratio(
        unique(rated, "sessionId"),
        unique(lesson, "sessionId"),
      ),
    },
    learnerTrend,
    funnel: staged.map(([step], index) => ({
      step,
      count: funnelCounts[index],
    })),
    matching: {
      requests: matchRequests.length,
      live: matchRequests.filter(
        ({ properties }) => properties.engineMode === "live",
      ).length,
      fallback: matchRequests.filter(
        ({ properties }) => properties.engineFallback !== undefined,
      ).length,
      coverage: ratio(
        matchRequests.filter((event) => event.properties.resultCount).length,
        matchRequests.length,
      ),
      mutualCoverage: ratio(
        matchRequests.filter((event) => event.properties.mutualCount).length,
        matchRequests.length,
      ),
      selection: ratio(
        matchRequests.filter((event) =>
          selected.has(event.properties.matchRequestId),
        ).length,
        matchRequests.length,
      ),
      firstMatchHours: elapsed(
        matchRequests.filter((event) => event.properties.resultCount),
      ),
      firstLessonHours: elapsed(lesson),
    },
    outcomes: {
      terminalSwaps: unique(terminal, "agreementId"),
      completedSwaps: unique(completed, "agreementId"),
      completion: ratio(
        unique(completed, "agreementId"),
        unique(terminal, "agreementId"),
      ),
      disputes: unique(disputed, "agreementId"),
      disputeRate: ratio(
        unique(
          disputed.filter((event) =>
            accepted.some(
              (accept) =>
                accept.properties.agreementId === event.properties.agreementId,
            ),
          ),
          "agreementId",
        ),
        unique(accepted, "agreementId"),
      ),
      verifiedMissed,
      verifiedAttendance,
      noShowRate: ratio(verifiedMissed, verifiedAttendance),
      compensated: resolved.filter(
        (event) =>
          event.properties.reason === "initiator_fulfilled" ||
          event.properties.reason === "partner_fulfilled",
      ).length,
      medianResolutionHours: median(
        resolved.flatMap((event) => {
          const opened = filtered.find(
            (item) =>
              item.eventName === "dispute_opened" &&
              item.properties.agreementId === event.properties.agreementId,
          );
          return opened
            ? [
                (event.occurredAt.getTime() - opened.occurredAt.getTime()) /
                  hour,
              ]
            : [];
        }),
      ),
      confirmedPerSwap: ratio(
        unique(
          lesson.filter(
            (event) =>
              event.properties.offerKind === "SWAP" &&
              accepted.some(
                (accept) =>
                  accept.properties.agreementId ===
                  event.properties.agreementId,
              ),
          ),
          "sessionId",
        ),
        unique(
          accepted.filter((event) => event.properties.offerKind === "SWAP"),
          "agreementId",
        ),
      ),
    },
    quality: {
      distribution,
      usefulness: avg(
        reviews.flatMap((event) => event.properties.usefulScore ?? []),
      ),
      trust: avg(reviews.flatMap((event) => event.properties.trustScore ?? [])),
      ratedUseful: ratio(
        reviews.filter((event) => (event.properties.usefulScore ?? 0) >= 4)
          .length,
        reviews.length,
      ),
    },
    retention: [
      cohort(
        "signup",
        filtered.filter((event) => event.eventName === "signup_completed"),
      ),
      cohort(
        "first_lesson",
        filtered.filter((event) => event.eventName === "session_confirmed"),
      ),
    ],
    wallet: {
      opening,
      issued,
      issuance: [...issuanceReasons, "other" as const].map((reason) => ({
        reason,
        coins: issuanceTotals.get(reason) ?? 0,
      })),
      closing: opening + issued,
      available: liveWallet?.available ?? null,
      reserved: liveWallet?.reserved ?? null,
      transfers: sum(transferCredits),
      lessonCoins,
      compensationCoins: sum(
        transferCredits.filter(
          (event) => event.properties.reason === "compensation_transfer",
        ),
      ),
      spendToEarn: ratio(
        lessonCoins,
        sum(transferCredits) +
          sum(
            named("coins_issued").filter((event) =>
              ["swap_bonus", "challenge_reward", "referral_reward"].includes(
                event.properties.reason ?? "",
              ),
            ),
          ),
      ),
    },
    growth: {
      topupStarted: checkoutStudents.size,
      topupSucceeded: payingStudents.size,
      topupConversion: ratio(
        [...payingStudents].filter((actor) => checkoutStudents.has(actor))
          .length,
        checkoutStudents.size,
      ),
      checkoutOrders: {
        started: started.length,
        succeeded: succeeded.length,
        failed: failedCheckout.length,
        cancelled: cancelledCheckout.length,
      },
      simulatedKzt: sum(succeeded, "amountKzt"),
      invited: invited.length,
      qualified: qualified.length,
      referralRate: ratio(
        qualified.filter((q) =>
          invited.some((i) => i.actorProfileId === q.actorProfileId),
        ).length,
        invited.length,
      ),
      rewardsCoins: sum(named("reward_claimed")),
    },
    events: [...period]
      .reverse()
      .slice(0, 100)
      .map((event) => ({
        id: event.id,
        name: event.eventName,
        occurredAt: event.occurredAt.toISOString(),
        agreementId: event.properties.agreementId ?? null,
        sessionId: event.properties.sessionId ?? null,
      })),
  };
}

export async function loadAnalytics(filters: Filters) {
  const rows = await db
    .select()
    .from(demoEvents)
    .where(eq(demoEvents.dataset, filters.dataset));
  const live =
    filters.dataset === "observed_demo" &&
    !filters.kind &&
    !filters.source &&
    !filters.category;
  const identity =
    filters.dataset === "observed_demo"
      ? await db
          .select({
            profile: demoProfiles.id,
            wallet: demoWallets.id,
          })
          .from(demoProfiles)
          .innerJoin(
            demoWallets,
            eq(demoWallets.ownerId, demoProfiles.accountId),
          )
          .where(and(sql`${demoProfiles.accountId} IS NOT NULL`))
      : [];
  const aliases = new Map(
    identity.map(({ profile, wallet }) => [profile, wallet]),
  );
  const [wallet] = live
    ? await db
        .select({
          available: sql<number>`coalesce(sum(${demoWallets.available}), 0)::int`,
          reserved: sql<number>`coalesce(sum(${demoWallets.reserved}), 0)::int`,
        })
        .from(demoWallets)
    : [];
  const events = rows.map((row) => ({
    ...row,
    actorProfileId: row.actorProfileId
      ? (aliases.get(row.actorProfileId) ?? row.actorProfileId)
      : null,
  }));
  return aggregateAnalytics(events, filters, new Date(), wallet);
}
