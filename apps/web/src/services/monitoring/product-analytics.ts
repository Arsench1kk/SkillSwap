import type { Pool } from "pg";
import { z } from "zod";
import type { DemoEventKind } from "@/src/db/demo-schema";

type Environment = Readonly<Record<string, string | undefined>>;
const accountId = /^[A-Za-z0-9_-]{1,128}$/;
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

export function productCohort(env: Environment = process.env) {
  const excluded = accountList(env.SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS);
  const confirmed = accountList(env.SKILLSWAP_METRICS_REAL_ACCOUNT_IDS);
  const since = z.iso.datetime().safeParse(env.SKILLSWAP_METRICS_REAL_SINCE);
  return {
    excluded: excluded.filter((id) => accountId.test(id)),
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
       SELECT u.id, u.email_verified, u.created_at,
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
       SELECT e.event_name, e.occurred_at, e.dataset, i.owner,
              e.properties->>'agreementId' AS agreement_key,
              e.properties->>'sessionId' AS lesson_key,
              a.initiator_id, a.partner_id, a.lessons,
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
       WHERE e.occurred_at < b.until_at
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
    ],
  );
  return rows[0].snapshot;
}
