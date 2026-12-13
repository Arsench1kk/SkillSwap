import { createHash, timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import type { DemoEventKind } from "@/src/db/demo-schema";

type Environment = Readonly<Record<string, string | undefined>>;

/**
 * Every product event kind is exported, including zero counts, so a dashboard
 * panel never disappears because an event has not happened yet.
 */
export const monitoredEvents = [
  "signup_completed",
  "onboarding_completed",
  "search_performed",
  "match_requested",
  "match_results_shown",
  "match_selected",
  "offer_sent",
  "offer_revised",
  "offer_accepted",
  "offer_declined",
  "offer_expired",
  "session_scheduled",
  "session_started",
  "session_confirmed",
  "session_no_show_verified",
  "exchange_completed",
  "exchange_cancelled",
  "feedback_submitted",
  "dispute_opened",
  "dispute_resolved",
  "coins_issued",
  "coins_reserved",
  "coins_released",
  "coins_transferred",
  "topup_started",
  "topup_succeeded",
  "topup_failed",
  "skill_review_requested",
  "profile_reported",
  "trust_review_resolved",
  "referral_attributed",
  "referral_qualified",
  "reward_claimed",
] as const satisfies readonly DemoEventKind[];

// Fails to compile when a new event kind is added without monitoring it.
type Unmonitored = Exclude<DemoEventKind, (typeof monitoredEvents)[number]>;
const everyEventMonitored: Unmonitored extends never ? true : false = true;
void everyEventMonitored;

const accountId = /^[A-Za-z0-9_-]{1,128}$/;

/** The token must be long enough to resist guessing; otherwise the endpoint stays off. */
export function metricsToken(env: Environment = process.env) {
  const token = env.SKILLSWAP_METRICS_TOKEN?.trim();
  return token && token.length >= 32 ? token : undefined;
}

/** Accounts of the team, QA and reviewers that must not count as users. */
export function excludedAccounts(env: Environment = process.env) {
  return (env.SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => accountId.test(id));
}

const digest = (value: string) => createHash("sha256").update(value).digest();

export function isAuthorizedScrape(
  authorization: string | null,
  token: string,
): boolean {
  const presented = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!presented) return false;
  // Comparing fixed-length digests keeps the check constant-time.
  return timingSafeEqual(digest(presented), digest(token));
}

export type Sample = {
  name: string;
  help: string;
  type: "gauge" | "counter";
  values: { labels?: Record<string, string>; value: number }[];
};

const escapeLabel = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');

/** Prometheus text exposition format 0.0.4. */
export function renderPrometheus(samples: Sample[]): string {
  const lines: string[] = [];
  for (const sample of samples) {
    lines.push(`# HELP ${sample.name} ${sample.help}`);
    lines.push(`# TYPE ${sample.name} ${sample.type}`);
    for (const { labels, value } of sample.values) {
      const rendered = labels
        ? "{" +
          Object.entries(labels)
            .map(([key, label]) => `${key}="${escapeLabel(label)}"`)
            .join(",") +
          "}"
        : "";
      lines.push(
        `${sample.name}${rendered} ${Number.isFinite(value) ? value : "NaN"}`,
      );
    }
  }
  return lines.join("\n") + "\n";
}

const windows = [
  ["1d", "1 day"],
  ["7d", "7 days"],
  ["30d", "30 days"],
] as const;

/**
 * Real accounts: verified, not a reviewer, not on the exclusion list and not a
 * synthetic fixture profile. Only aggregate numbers leave this function.
 */
const realAccounts = `
  SELECT u.id
  FROM "user" u
  WHERE u.email_verified
    AND NOT (u.id = ANY($1::text[]))
    AND NOT EXISTS (SELECT 1 FROM demo_admins a WHERE a.account_id = u.id)
    AND NOT EXISTS (
      SELECT 1 FROM demo_profiles p WHERE p.account_id = u.id AND p.synthetic
    )`;

export async function collectProductSamples(
  pool: Pick<Pool, "query">,
  excluded: string[],
): Promise<Sample[]> {
  const params = [excluded];
  const [accounts, active, events, profiles] = await Promise.all([
    pool.query<{ verified: string; unverified: string }>(
      `SELECT
         (SELECT count(*) FROM (${realAccounts}) r) AS verified,
         (SELECT count(*) FROM "user" u
            WHERE NOT u.email_verified AND NOT (u.id = ANY($1::text[]))
         ) AS unverified`,
      params,
    ),
    pool.query<{ window: string; accounts: string }>(
      `WITH real AS (${realAccounts}),
       activity AS (
         SELECT p.account_id AS id, e.occurred_at AS at
         FROM demo_events e
         JOIN demo_profiles p ON p.id = e.actor_profile_id
         WHERE e.dataset = 'observed_demo'
         UNION ALL
         SELECT s.user_id, s.updated_at FROM session s
         UNION ALL
         SELECT s.user_id, s.created_at FROM session s
       )
       SELECT w.label AS window, count(DISTINCT a.id) AS accounts
       FROM (VALUES ${windows
         .map(
           (_, index) =>
             `($${index * 2 + 2}::text, $${index * 2 + 3}::interval)`,
         )
         .join(", ")}) AS w(label, span)
       LEFT JOIN activity a
         ON a.at >= now() - w.span AND a.id IN (SELECT id FROM real)
       GROUP BY w.label`,
      [excluded, ...windows.flat()],
    ),
    pool.query<{ event: string; total: string; last_day: string }>(
      `WITH real AS (${realAccounts})
       SELECT e.event_name AS event,
              count(*) AS total,
              count(*) FILTER (WHERE e.occurred_at >= now() - interval '1 day')
                AS last_day
       FROM demo_events e
       JOIN demo_profiles p ON p.id = e.actor_profile_id
       WHERE e.dataset = 'observed_demo'
         AND p.account_id IN (SELECT id FROM real)
       GROUP BY e.event_name`,
      params,
    ),
    pool.query<{ profiles: string; visible: string }>(
      `WITH real AS (${realAccounts})
       SELECT count(*) AS profiles,
              count(*) FILTER (WHERE p.visible) AS visible
       FROM demo_profiles p
       WHERE p.account_id IN (SELECT id FROM real)`,
      params,
    ),
  ]);

  const byWindow = new Map(
    active.rows.map((row) => [row.window, Number(row.accounts)]),
  );
  const byEvent = new Map(events.rows.map((row) => [row.event, row]));

  return [
    {
      name: "skillswap_accounts",
      help: "Accounts by email verification. Team, QA, reviewer and fixture accounts are excluded from verified.",
      type: "gauge",
      values: [
        {
          labels: { verified: "true" },
          value: Number(accounts.rows[0]?.verified ?? 0),
        },
        {
          labels: { verified: "false" },
          value: Number(accounts.rows[0]?.unverified ?? 0),
        },
      ],
    },
    {
      name: "skillswap_active_accounts",
      help: "Distinct real accounts with a product event or a session refresh in the rolling window (1d = DAU, 7d = WAU, 30d = MAU).",
      type: "gauge",
      values: windows.map(([label]) => ({
        labels: { window: label },
        value: byWindow.get(label) ?? 0,
      })),
    },
    {
      name: "skillswap_profiles",
      help: "Profiles of real accounts, total and visible in search.",
      type: "gauge",
      values: [
        {
          labels: { state: "created" },
          value: Number(profiles.rows[0]?.profiles ?? 0),
        },
        {
          labels: { state: "visible" },
          value: Number(profiles.rows[0]?.visible ?? 0),
        },
      ],
    },
    {
      name: "skillswap_product_events_total",
      help: "Append-only product events recorded for real accounts since launch.",
      type: "counter",
      values: monitoredEvents.map((event) => ({
        labels: { event },
        value: Number(byEvent.get(event)?.total ?? 0),
      })),
    },
    {
      name: "skillswap_product_events_last_day",
      help: "Product events recorded for real accounts in the last 24 hours.",
      type: "gauge",
      values: monitoredEvents.map((event) => ({
        labels: { event },
        value: Number(byEvent.get(event)?.last_day ?? 0),
      })),
    },
  ];
}

export function runtimeSamples(
  env: Environment = process.env,
  memory = process.memoryUsage(),
  uptime = process.uptime(),
): Sample[] {
  return [
    {
      name: "skillswap_build_info",
      help: "Running release. Always 1; labels identify the build.",
      type: "gauge",
      values: [
        {
          labels: {
            release: env.HEROKU_RELEASE_VERSION ?? "unknown",
            commit: (
              env.HEROKU_SLUG_COMMIT ??
              env.SOURCE_VERSION ??
              "unknown"
            ).slice(0, 12),
          },
          value: 1,
        },
      ],
    },
    {
      name: "process_resident_memory_bytes",
      help: "Resident memory of the web process.",
      type: "gauge",
      values: [{ value: memory.rss }],
    },
    {
      name: "nodejs_heap_used_bytes",
      help: "V8 heap in use.",
      type: "gauge",
      values: [{ value: memory.heapUsed }],
    },
    {
      name: "process_uptime_seconds",
      help: "Seconds since the web process started.",
      type: "gauge",
      values: [{ value: uptime }],
    },
  ];
}
