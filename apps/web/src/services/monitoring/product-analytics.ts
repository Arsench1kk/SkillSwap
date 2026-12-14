import type { Pool } from "pg";
import { z } from "zod";
import type { DemoEventKind } from "@/src/db/demo-schema";

type Cohort = {
  excluded: string[];
  qa?: string[];
  excludedEvents?: string[];
  confirmed: string[];
  since: Date | null;
};
export const observedDimensions = [
  "marketplace_searches",
  "match_results",
  "live_match_results",
  "stored_plans",
  "exchange_proposals",
  "accepted_exchanges",
  "completed_swaps",
  "completed_lessons",
  "completed_sessions",
] as const;
export const observedClasses = [
  "qa",
  "unclassified",
  "confirmed_real",
  "other_excluded",
] as const;
type ObservedDimension = (typeof observedDimensions)[number];
type ObservedClass = (typeof observedClasses)[number];
type Environment = Readonly<Record<string, string | undefined>>;
const accountId = /^[A-Za-z0-9_-]{1,128}$/;
const eventId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const activeEvents = [
  "search_performed",
  "match_results_shown",
  "offer_sent",
  "offer_accepted",
  "session_confirmed",
  "feedback_submitted",
] as const satisfies readonly DemoEventKind[];
const agreementActivity = [
  "offer_sent",
  "offer_accepted",
  "session_confirmed",
  "feedback_submitted",
] as const satisfies readonly DemoEventKind[];

function accountList(value: string | undefined) {
  return [
    ...new Set(
      (value ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
}

export function excludedAccounts(env: Environment = process.env) {
  return accountList(env.SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS).filter((id) =>
    accountId.test(id),
  );
}

export function productCohort(env: Environment = process.env): Cohort {
  const excluded = accountList(env.SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS);
  const qa = accountList(env.SKILLSWAP_METRICS_QA_ACCOUNT_IDS);
  const confirmed = accountList(env.SKILLSWAP_METRICS_REAL_ACCOUNT_IDS);
  const since = z.iso.datetime().safeParse(env.SKILLSWAP_METRICS_REAL_SINCE);
  return {
    excluded: excluded.filter((id) => accountId.test(id)),
    qa:
      qa.length && qa.every((id) => accountId.test(id) && excluded.includes(id))
        ? qa
        : undefined,
    excludedEvents: accountList(env.SKILLSWAP_METRICS_EXCLUDED_EVENT_IDS)
      .filter((id) => eventId.test(id))
      .map((id) => id.toLowerCase()),
    confirmed:
      since.success &&
      [...excluded, ...confirmed].every((id) => accountId.test(id))
        ? confirmed
        : [],
    since: since.success ? new Date(since.data) : null,
  };
}

type EventCounts = { total: number; last_day: number; last_hour: number };
type ProductSnapshot = {
  registered: number;
  emailVerified: number;
  qaAccounts: number;
  completedProfiles: number;
  recordedEvents: number;
  firstObservedEvent: string | null;
  observed: Partial<
    Record<ObservedDimension, Partial<Record<ObservedClass, number>>>
  >;
  nonExcluded: {
    registered: number;
    verified: number;
    profiles: number;
    dau: number;
    mau: number;
    daily: Partial<Record<ObservedDimension, number>>;
    monthly: Partial<Record<ObservedDimension, number>>;
    storedPlans: number;
  };
  excluded: number;
  confirmedReal: number;
  unclassifiedAccounts: number;
  confirmedRecords: number;
  excludedRecords: number;
  unclassifiedRecords: number;
  unresolvedActorRecords: number;
  syntheticHistoryRecords: number;
  coverageStart: string | null;
  dau: number;
  wau: number;
  mau: number;
  rolling30d: number;
  profiles: number;
  visibleProfiles: number;
  registrations: number;
  activations: number;
  offers: number;
  accepted: number;
  lessons: number;
  retentionEligible: number;
  retentionReturned: number;
  retentionWindowReady: boolean;
  events: Record<string, EventCounts>;
};

/** One read-only aggregate for the current scrape or an explicit historical cutoff. */
export async function readProductSnapshot(
  pool: Pick<Pool, "query">,
  cohort = productCohort(),
  asOf = new Date(),
): Promise<ProductSnapshot> {
  const { rows } = await pool.query<{ snapshot: ProductSnapshot }>(
    `WITH bounds AS (
       SELECT $4::timestamptz AS until_at, $3::timestamptz AS coverage,
              date_trunc('day', $4::timestamptz, 'Asia/Almaty') AS day_at,
              date_trunc('week', $4::timestamptz, 'Asia/Almaty') AS week_at,
              date_trunc('month', $4::timestamptz, 'Asia/Almaty') AS month_at
     ), periods AS (
       SELECT *,
              ((day_at AT TIME ZONE 'Asia/Almaty') - interval '29 days') AT TIME ZONE 'Asia/Almaty' AS trailing_at,
              ((day_at AT TIME ZONE 'Asia/Almaty') - interval '60 days') AT TIME ZONE 'Asia/Almaty' AS retention_start,
              ((day_at AT TIME ZONE 'Asia/Almaty') - interval '30 days') AT TIME ZONE 'Asia/Almaty' AS retention_end
       FROM bounds
     ), accounts AS (
       SELECT u.id, u.email_verified, u.created_at, u.id = ANY($7::text[]) AS qa,
              (u.id = ANY($1::text[]) OR a.account_id IS NOT NULL OR
               coalesce(p.synthetic, false)) AS excluded
       FROM "user" u
       LEFT JOIN demo_admins a ON a.account_id = u.id
       LEFT JOIN demo_profiles p ON p.account_id = u.id
     ), real AS (
       SELECT a.id
       FROM accounts a CROSS JOIN periods b
       WHERE NOT a.excluded AND a.email_verified
         AND a.id = ANY($2::text[]) AND a.created_at < b.until_at
         AND b.coverage < b.until_at
     ), aliases AS (
       SELECT id AS alias, id AS owner FROM accounts
       UNION SELECT id::text, account_id FROM demo_profiles WHERE account_id IS NOT NULL
       UNION SELECT id::text, owner_id FROM demo_wallets
     ), identities AS (
       SELECT alias, min(owner) AS owner FROM aliases GROUP BY alias HAVING count(*) = 1
     ), resolved AS (
       SELECT e.id, e.actor_profile_id, e.event_name, e.occurred_at, e.dataset, i.owner,
              actor.email_verified, actor.created_at AS owner_created_at,
              (actor.qa OR initiator.qa OR partner.qa) AS qa,
              e.properties->>'matchRequestId' AS match_key,
              e.properties->>'engineMode' AS engine_mode,
              e.properties->>'agreementId' AS agreement_key,
              e.properties->>'sessionId' AS lesson_key,
              a.initiator_id, a.partner_id, a.lessons, a.kind, a.status,
              CASE
                WHEN e.dataset = 'synthetic_history' OR source_profile.synthetic OR
                     actor.excluded OR initiator.excluded OR partner.excluded THEN 'excluded'
                WHEN e.dataset <> 'observed_demo' OR e.occurred_at < b.coverage
                  OR known.id IS NULL OR e.occurred_at < actor.created_at THEN 'unclassified'
                WHEN e.properties ? 'agreementId' OR e.event_name = ANY($6::text[]) THEN
                  CASE WHEN left_real.id IS NOT NULL AND right_real.id IS NOT NULL
                         AND i.owner IN (a.initiator_id, a.partner_id)
                         AND (e.event_name <> 'offer_sent' OR i.owner = a.initiator_id)
                       THEN 'confirmed' ELSE 'unclassified' END
                ELSE 'confirmed'
              END AS provenance
       FROM demo_events e
       CROSS JOIN periods b
       LEFT JOIN identities i ON i.alias = e.actor_profile_id::text
       LEFT JOIN demo_profiles source_profile ON source_profile.id = e.actor_profile_id
       LEFT JOIN accounts actor ON actor.id = i.owner
       LEFT JOIN real known ON known.id = i.owner
       LEFT JOIN demo_agreements a ON a.id::text = e.properties->>'agreementId'
       LEFT JOIN accounts initiator ON initiator.id = a.initiator_id
       LEFT JOIN accounts partner ON partner.id = a.partner_id
       LEFT JOIN real left_real ON left_real.id = a.initiator_id
       LEFT JOIN real right_real ON right_real.id = a.partner_id
       WHERE e.occurred_at < b.until_at AND NOT (e.id::text = ANY($8::text[]))
     ), observations AS (
       SELECT e.*,
              CASE WHEN qa THEN 'qa'
                   WHEN provenance = 'confirmed' THEN 'confirmed_real'
                   WHEN provenance = 'excluded' THEN 'other_excluded'
                   ELSE 'unclassified' END AS cohort
       FROM resolved e WHERE dataset = 'observed_demo'
     ), observed_proposals AS (
       SELECT agreement_key, min(occurred_at) AS sent_at
       FROM observations WHERE event_name = 'offer_sent' AND owner = initiator_id
       GROUP BY agreement_key
     ), observed_acceptances AS (
       SELECT e.cohort, e.agreement_key, e.owner, e.occurred_at
       FROM observations e JOIN observed_proposals p USING (agreement_key)
       WHERE e.event_name = 'offer_accepted' AND e.owner IN (e.initiator_id, e.partner_id)
         AND e.occurred_at >= p.sent_at
     ), observed_matches AS (
       SELECT DISTINCT ON (coalesce(match_key, id::text))
              coalesce(match_key, id::text) AS identity, cohort, engine_mode, occurred_at
       FROM observations WHERE event_name = 'match_results_shown' AND owner IS NOT NULL
       ORDER BY coalesce(match_key, id::text), occurred_at, id
     ), observed_plans AS (
       SELECT m.account_id, m.lesson_id,
              CASE WHEN a.qa THEN 'qa' WHEN a.excluded THEN 'other_excluded'
                   ELSE 'unclassified' END AS cohort
       FROM demo_learning_materials m JOIN accounts a ON a.id = m.account_id
       CROSS JOIN periods b
       WHERE m.kind = 'plan' AND a.created_at < b.until_at
     ), activity_rows AS (
       SELECT 'marketplace_searches' AS metric, cohort, id::text AS key, occurred_at
       FROM observations WHERE event_name = 'search_performed' AND owner IS NOT NULL
       UNION ALL SELECT 'match_results', cohort, identity, occurred_at FROM observed_matches
       UNION ALL SELECT 'live_match_results', cohort, identity, occurred_at FROM observed_matches WHERE engine_mode = 'live'
       UNION ALL SELECT 'stored_plans', cohort, jsonb_build_array(account_id, lesson_id)::text, NULL::timestamptz FROM observed_plans
       UNION ALL SELECT 'exchange_proposals', cohort, agreement_key, occurred_at FROM observations
         WHERE event_name = 'offer_sent' AND owner = initiator_id
       UNION ALL SELECT 'accepted_exchanges', cohort, agreement_key, occurred_at FROM observed_acceptances
       UNION ALL SELECT CASE WHEN kind = 'SWAP' THEN 'completed_swaps' ELSE 'completed_lessons' END,
                        cohort, agreement_key, occurred_at
         FROM observations WHERE event_name = 'exchange_completed' AND status = 'completed'
           AND owner IN (initiator_id, partner_id) AND kind IN ('SWAP', 'LESSON')
       UNION ALL SELECT 'completed_sessions', e.cohort, jsonb_build_array(e.agreement_key, e.lesson_key)::text, e.occurred_at
         FROM observations e WHERE e.event_name = 'session_confirmed' AND EXISTS (
           SELECT FROM jsonb_array_elements(e.lessons) l
           WHERE l->>'id' = e.lesson_key AND l->>'status' = 'confirmed'
             AND ((l->>'teacher' = 'initiator' AND e.owner = e.partner_id)
               OR (l->>'teacher' = 'partner' AND e.owner = e.initiator_id))
         )
     ), distinct_activity AS (
       -- Keep one observation per entity even when a lifecycle event was repeated.
       SELECT DISTINCT ON (metric, key) metric, cohort, occurred_at
       FROM activity_rows
       ORDER BY metric, key, CASE cohort WHEN 'qa' THEN 0 WHEN 'other_excluded' THEN 1
                                       WHEN 'unclassified' THEN 2 ELSE 3 END, occurred_at
     ), activity_counts AS (
       SELECT metric, cohort, count(*) AS count FROM distinct_activity GROUP BY metric, cohort
     ), activity_totals AS (
       SELECT metric, jsonb_object_agg(cohort, count) AS counts FROM activity_counts GROUP BY metric
     ), non_excluded_totals AS (
       SELECT metric,
              count(*) FILTER (WHERE occurred_at >= b.day_at) AS daily,
              count(*) FILTER (WHERE occurred_at >= b.month_at) AS monthly
       FROM distinct_activity CROSS JOIN periods b
       WHERE cohort IN ('unclassified', 'confirmed_real') AND occurred_at IS NOT NULL
       GROUP BY metric
     ), non_excluded_active AS (
       SELECT e.owner, e.occurred_at FROM observations e
       WHERE e.cohort IN ('unclassified', 'confirmed_real')
         AND e.email_verified AND e.occurred_at >= e.owner_created_at
         AND (
           e.event_name IN ('search_performed', 'match_results_shown')
           OR (e.event_name = 'offer_sent' AND e.owner = e.initiator_id)
           OR (e.event_name = 'offer_accepted' AND EXISTS (
             SELECT FROM observed_acceptances a
             WHERE a.agreement_key = e.agreement_key AND a.owner = e.owner AND a.occurred_at = e.occurred_at))
           OR (e.event_name IN ('session_started', 'session_confirmed', 'feedback_submitted')
             AND e.owner IN (e.initiator_id, e.partner_id) AND EXISTS (
               SELECT FROM jsonb_array_elements(e.lessons) l WHERE l->>'id' = e.lesson_key
               AND (e.event_name <> 'session_confirmed'
                 OR (l->>'teacher' = 'initiator' AND e.owner = e.partner_id)
                 OR (l->>'teacher' = 'partner' AND e.owner = e.initiator_id))))
         )
     ), confirmed AS (
       SELECT * FROM resolved WHERE provenance = 'confirmed'
     ), eligible_lessons AS (
       SELECT DISTINCT e.agreement_key, e.lesson_key, e.owner, e.occurred_at
       FROM confirmed e
       WHERE e.event_name = 'session_confirmed' AND EXISTS (
         SELECT 1 FROM jsonb_array_elements(e.lessons) l
         WHERE l->>'id' = e.lesson_key
           AND ((l->>'teacher' = 'initiator' AND e.owner = e.partner_id)
             OR (l->>'teacher' = 'partner' AND e.owner = e.initiator_id))
       )
     ), active AS (
       SELECT owner, occurred_at FROM confirmed
       WHERE event_name = ANY($5::text[]) AND event_name <> 'session_confirmed'
       UNION ALL SELECT owner, occurred_at FROM eligible_lessons
     ), signups AS (
       SELECT owner, min(occurred_at) AS registered_at
       FROM confirmed WHERE event_name = 'signup_completed' GROUP BY owner
     ), offers AS (
       SELECT agreement_key, owner, min(occurred_at) AS sent_at
       FROM confirmed
       WHERE event_name = 'offer_sent' AND owner = initiator_id
       GROUP BY agreement_key, owner
     ), first_offers AS (
       SELECT DISTINCT ON (owner) owner, agreement_key, sent_at
       FROM offers ORDER BY owner, sent_at, agreement_key
     ), totals AS (
       SELECT e.event_name, count(*) AS total,
              count(*) FILTER (WHERE occurred_at >= b.until_at - interval '24 hours') AS last_day,
              count(*) FILTER (WHERE occurred_at >= b.until_at - interval '1 hour') AS last_hour
       FROM confirmed e CROSS JOIN periods b GROUP BY e.event_name
     )
     SELECT jsonb_build_object(
       'registered', (SELECT count(*) FROM accounts WHERE created_at < b.until_at),
       'emailVerified', (SELECT count(*) FROM accounts WHERE created_at < b.until_at AND email_verified),
       'qaAccounts', (SELECT count(*) FROM accounts WHERE created_at < b.until_at AND qa),
       'completedProfiles', (SELECT count(DISTINCT e.owner) FROM observations e
         JOIN demo_profiles p ON p.id = e.actor_profile_id AND p.account_id = e.owner
         WHERE e.event_name = 'onboarding_completed' AND NOT p.synthetic),
       'recordedEvents', (SELECT count(*) FROM observations),
       'firstObservedEvent', (SELECT min(occurred_at) FROM observations),
       'observed', coalesce((SELECT jsonb_object_agg(metric, counts) FROM activity_totals), '{}'::jsonb),
       'nonExcluded', jsonb_build_object(
         'registered', (SELECT count(*) FROM accounts WHERE created_at < b.until_at AND NOT excluded),
         'verified', (SELECT count(*) FROM accounts WHERE created_at < b.until_at AND NOT excluded AND email_verified),
         'profiles', (SELECT count(DISTINCT e.owner) FROM observations e
           JOIN demo_profiles p ON p.id = e.actor_profile_id AND p.account_id = e.owner
           WHERE e.event_name = 'onboarding_completed' AND e.cohort IN ('unclassified', 'confirmed_real')),
         'dau', (SELECT count(DISTINCT owner) FROM non_excluded_active WHERE occurred_at >= b.day_at),
         'mau', (SELECT count(DISTINCT owner) FROM non_excluded_active WHERE occurred_at >= b.month_at),
         'daily', coalesce((SELECT jsonb_object_agg(metric, daily) FROM non_excluded_totals), '{}'::jsonb),
         'monthly', coalesce((SELECT jsonb_object_agg(metric, monthly) FROM non_excluded_totals), '{}'::jsonb),
         'storedPlans', (SELECT count(*) FROM observed_plans plan WHERE plan.cohort = 'unclassified'
         AND NOT EXISTS (SELECT FROM demo_agreements ag
           JOIN accounts a ON a.id IN (ag.initiator_id, ag.partner_id) AND a.excluded
           WHERE ag.lessons @> jsonb_build_array(jsonb_build_object('id', plan.lesson_id))))
       ),
       'excluded', (SELECT count(*) FROM accounts WHERE created_at < b.until_at AND excluded),
       'confirmedReal', (SELECT count(*) FROM real),
       'unclassifiedAccounts', (SELECT count(*) FROM accounts a
         WHERE a.created_at < b.until_at AND NOT a.excluded AND NOT EXISTS (SELECT 1 FROM real r WHERE r.id = a.id)),
       'confirmedRecords', (SELECT count(*) FROM confirmed),
       'excludedRecords', (SELECT count(*) FROM resolved WHERE provenance = 'excluded'),
       'unclassifiedRecords', (SELECT count(*) FROM resolved WHERE provenance = 'unclassified'),
       'unresolvedActorRecords', (SELECT count(*) FROM resolved WHERE dataset = 'observed_demo' AND owner IS NULL),
       'syntheticHistoryRecords', (SELECT count(*) FROM resolved WHERE dataset = 'synthetic_history'),
       'coverageStart', CASE WHEN EXISTS (SELECT FROM real) THEN b.coverage END,
       'dau', (SELECT count(DISTINCT owner) FROM active WHERE occurred_at >= b.day_at),
       'wau', (SELECT count(DISTINCT owner) FROM active WHERE occurred_at >= b.week_at),
       'mau', (SELECT count(DISTINCT owner) FROM active WHERE occurred_at >= b.month_at),
       'rolling30d', (SELECT count(DISTINCT owner) FROM active WHERE occurred_at >= b.trailing_at),
       'profiles', (SELECT count(*) FROM demo_profiles p JOIN real r ON r.id = p.account_id),
       'visibleProfiles', (SELECT count(*) FROM demo_profiles p JOIN real r ON r.id = p.account_id WHERE p.visible),
       'registrations', (SELECT count(*) FROM signups WHERE registered_at >= b.month_at),
       'activations', (SELECT count(*) FROM signups s WHERE s.registered_at >= b.month_at
         AND EXISTS (SELECT 1 FROM active a WHERE a.owner = s.owner AND a.occurred_at > s.registered_at)),
       'offers', (SELECT count(*) FROM offers o WHERE o.sent_at >= b.month_at AND o.sent_at + interval '24 hours' <= b.until_at),
       'accepted', (SELECT count(*) FROM offers o WHERE o.sent_at >= b.month_at AND o.sent_at + interval '24 hours' <= b.until_at
         AND EXISTS (SELECT 1 FROM confirmed e WHERE e.event_name = 'offer_accepted' AND e.agreement_key = o.agreement_key
           AND e.occurred_at >= o.sent_at AND e.occurred_at <= o.sent_at + interval '24 hours')),
       'lessons', (SELECT count(DISTINCT (agreement_key, lesson_key)) FROM eligible_lessons WHERE occurred_at >= b.month_at),
       'retentionEligible', (SELECT count(*) FROM first_offers f WHERE f.sent_at >= b.retention_start AND f.sent_at < b.retention_end),
       'retentionReturned', (SELECT count(*) FROM first_offers f WHERE f.sent_at >= b.retention_start AND f.sent_at < b.retention_end
         AND EXISTS (SELECT 1 FROM offers o WHERE o.owner = f.owner AND o.agreement_key <> f.agreement_key
           AND o.sent_at > f.sent_at AND o.sent_at <= f.sent_at + interval '720 hours')),
       'retentionWindowReady', coalesce(b.coverage <= b.retention_start, false),
       'events', coalesce((SELECT jsonb_object_agg(event_name,
         jsonb_build_object('total', total, 'last_day', last_day, 'last_hour', last_hour)) FROM totals), '{}'::jsonb)
     ) AS snapshot
     FROM periods b`,
    [
      cohort.excluded,
      cohort.confirmed,
      cohort.since,
      asOf,
      activeEvents,
      agreementActivity,
      (cohort.qa ?? []).filter((id) => cohort.excluded.includes(id)),
      (cohort.excludedEvents ?? [])
        .filter((id) => eventId.test(id))
        .map((id) => id.toLowerCase()),
    ],
  );
  return rows[0].snapshot;
}
