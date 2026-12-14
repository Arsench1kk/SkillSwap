import { createHash, timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import type { DemoEventKind } from "@/src/db/demo-schema";
import {
  observedClasses,
  observedDimensions,
  productCohort,
  readProductSnapshot,
} from "./product-analytics";

export { excludedAccounts } from "./product-analytics";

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

/** The token must be long enough to resist guessing; otherwise the endpoint stays off. */
export function metricsToken(env: Environment = process.env) {
  const token = env.SKILLSWAP_METRICS_TOKEN?.trim();
  return token && token.length >= 32 ? token : undefined;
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

function gauge(name: string, help: string, value: number): Sample {
  return { name, help, type: "gauge", values: [{ value }] };
}

export async function collectProductSamples(
  pool: Pick<Pool, "query">,
  cohort = productCohort(),
  asOf = new Date(),
): Promise<Sample[]> {
  const snapshot = await readProductSnapshot(pool, cohort, asOf);
  const census: Sample = {
    name: "skillswap_analytics_accounts",
    help: "Account census for operational review, including unclassified accounts.",
    type: "gauge",
    values: [
      { labels: { class: "registered" }, value: snapshot.registered },
      { labels: { class: "excluded" }, value: snapshot.excluded },
      { labels: { class: "confirmed_real" }, value: snapshot.confirmedReal },
      {
        labels: { class: "unclassified" },
        value: snapshot.unclassifiedAccounts,
      },
    ],
  };
  const overview: Sample[] = [
    census,
    {
      name: "skillswap_analytics_overview",
      help: "Observed product inventory across all account provenances.",
      type: "gauge",
      values: [
        { labels: { metric: "email_verified" }, value: snapshot.emailVerified },
        {
          labels: { metric: "completed_profiles" },
          value: snapshot.completedProfiles,
        },
        {
          labels: { metric: "recorded_events" },
          value: snapshot.recordedEvents,
        },
        ...(cohort.qa?.length
          ? [{ labels: { metric: "qa_accounts" }, value: snapshot.qaAccounts }]
          : []),
      ],
    },
    {
      name: "skillswap_analytics_observed_activity",
      help: "Cumulative events or current inventory by verified provenance, including controlled testing.",
      type: "gauge",
      values: observedDimensions.flatMap((metric) => {
        const counts = snapshot.observed[metric] ?? {};
        return [
          {
            labels: { metric, cohort: "total" },
            value: Object.values(counts).reduce((a, b) => a + b, 0),
          },
          ...observedClasses
            .filter(
              (className) =>
                (className !== "qa" || cohort.qa?.length) &&
                (className !== "confirmed_real" ||
                  (snapshot.coverageStart && metric !== "stored_plans")),
            )
            .map((className) => ({
              labels: { metric, cohort: className },
              value: counts[className] ?? 0,
            })),
        ];
      }),
    },
    gauge(
      "skillswap_product_retention_window_ready",
      "Whether verified coverage spans the full offer-retention observation window.",
      Number(snapshot.retentionWindowReady),
    ),
    ...(snapshot.firstObservedEvent
      ? [
          gauge(
            "skillswap_analytics_first_event_seconds",
            "Earliest observed product event, Unix seconds.",
            Date.parse(snapshot.firstObservedEvent) / 1000,
          ),
        ]
      : []),
  ];
  const observed = snapshot.nonExcluded;
  overview.push(
    {
      name: "skillswap_analytics_observed_accounts",
      help: "Account census for observed non-excluded accounts.",
      type: "gauge",
      values: [
        { labels: { metric: "registered" }, value: observed.registered },
        { labels: { metric: "email_verified" }, value: observed.verified },
        { labels: { metric: "completed_profiles" }, value: observed.profiles },
      ],
    },
    {
      name: "skillswap_analytics_observed_active_accounts",
      help: "Distinct email-verified non-excluded accounts with a dated qualifying action.",
      type: "gauge",
      values: [
        { labels: { window: "day" }, value: observed.dau },
        { labels: { window: "month" }, value: observed.mau },
      ],
    },
    {
      name: "skillswap_analytics_observed_product",
      help: "Recorded activity for non-excluded accounts in local calendar periods.",
      type: "gauge",
      values: [
        ...observedDimensions
          .filter((metric) => metric !== "stored_plans")
          .flatMap((metric) => [
            {
              labels: { metric, window: "day" },
              value: observed.daily[metric] ?? 0,
            },
            {
              labels: { metric, window: "month" },
              value: observed.monthly[metric] ?? 0,
            },
          ]),
        {
          labels: { metric: "stored_plans", window: "inventory" },
          value: observed.storedPlans,
        },
      ],
    },
  );
  if (!snapshot.coverageStart) return overview;

  const at = (name: string, value: number) => ({
    labels: { window: name },
    value,
  });
  return [
    ...overview,
    gauge(
      "skillswap_analytics_coverage_start_seconds",
      "Start of verified cohort evidence, Unix seconds.",
      Date.parse(snapshot.coverageStart) / 1000,
    ),
    {
      name: "skillswap_active_accounts",
      help: "Distinct confirmed students with meaningful activity in Almaty calendar windows.",
      type: "gauge",
      values: [
        at("day", snapshot.dau),
        at("week", snapshot.wau),
        at("month", snapshot.mau),
        at("rolling_30d", snapshot.rolling30d),
      ],
    },
    {
      name: "skillswap_accounts",
      help: "Current email-verified accounts in the confirmed real cohort.",
      type: "gauge",
      values: [{ labels: { verified: "true" }, value: snapshot.confirmedReal }],
    },
    {
      name: "skillswap_profiles",
      help: "Profiles of the confirmed real cohort.",
      type: "gauge",
      values: [
        { labels: { state: "created" }, value: snapshot.profiles },
        { labels: { state: "visible" }, value: snapshot.visibleProfiles },
      ],
    },
    {
      name: "skillswap_product_registrations",
      help: "Distinct confirmed cohort registrations this Almaty calendar month.",
      type: "gauge",
      values: [{ value: snapshot.registrations }],
    },
    gauge(
      "skillswap_product_activations",
      "Registered this month and subsequently active.",
      snapshot.activations,
    ),
    {
      name: "skillswap_product_exchange_offers",
      help: "Distinct offers this month with a complete 24-hour acceptance window.",
      type: "gauge",
      values: [
        { labels: { state: "eligible" }, value: snapshot.offers },
        { labels: { state: "accepted_within_24h" }, value: snapshot.accepted },
      ],
    },
    gauge(
      "skillswap_product_lessons_completed",
      "Distinct confirmed lessons this Almaty calendar month.",
      snapshot.lessons,
    ),
    ...(snapshot.retentionWindowReady && snapshot.retentionEligible > 0
      ? [
          gauge(
            "skillswap_product_offer_retention_ratio",
            "Share of a mature first observed offer cohort that initiated a different offer within 30 days.",
            snapshot.retentionReturned / snapshot.retentionEligible,
          ),
        ]
      : []),
    ...(
      [
        ["skillswap_product_events_total", "Covered history", "total"],
        ["skillswap_product_events_last_day", "Trailing 24 hours", "last_day"],
        ["skillswap_product_events_last_hour", "Trailing hour", "last_hour"],
      ] as const
    ).map(([name, help, field]): Sample => ({
      name,
      help: help + " of classified product events.",
      // Counts can decrease when cohort membership is corrected.
      type: "gauge",
      values: monitoredEvents.map((event) => ({
        labels: { event },
        value: snapshot.events[event]?.[field] ?? 0,
      })),
    })),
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
