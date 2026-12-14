"use client";

import { useEffect, useState } from "react";
import type { MessageKey } from "@/messages/en";
import { useLanguage } from "@/src/i18n/provider";
import { intlLocale } from "@/src/i18n/config";
import type { aggregateAnalytics } from "@/src/services/demo/analytics";
import workspace from "./demo-workspace.module.css";
import fields from "./demo-profiles.module.css";
import styles from "./demo-analytics.module.css";
import { analyticsCopy, type AnalyticsKey } from "./demo-analytics-copy";

type Report = ReturnType<typeof aggregateAnalytics>;
type Filters = {
  dataset: string;
  days: string;
  kind: string;
  source: string;
  category: string;
};
type MetricKind =
  "count" | "ratio" | "hours" | "coins" | "kzt" | "rating" | "multiple";
type Label = MessageKey | AnalyticsKey;
const issuanceLabels: Record<
  Report["wallet"]["issuance"][number]["reason"],
  MessageKey
> = {
  welcome: "demoWalletWelcome",
  profile_reward: "demoWalletProfileReward",
  topup_succeeded: "demoWalletTopupCompleted",
  swap_bonus: "demoWalletSwapBonus",
  challenge_reward: "demoWalletReviewReward",
  referral_reward: "demoWalletReferralReward",
  other: "demoAnalyticsOther",
};
const scenarioStudents = 200;
const scenarioFee = 0.03;
const scenarioCosts = 12_000;

const defaults: Filters = {
  dataset: "synthetic_history",
  days: "56",
  kind: "",
  source: "",
  category: "",
};
const filterOptions: {
  key: keyof Filters;
  title: MessageKey;
  options: [string, MessageKey][];
}[] = [
  {
    key: "dataset",
    title: "demoAnalyticsDataset",
    options: [
      ["synthetic_history", "demoAnalyticsSynthetic"],
      ["observed_demo", "demoAnalyticsCurrent"],
    ],
  },
  {
    key: "days",
    title: "demoAnalyticsRange",
    options: [
      ["7", "demoAnalytics7"],
      ["30", "demoAnalytics30"],
      ["56", "demoAnalytics56"],
    ],
  },
  {
    key: "kind",
    title: "demoAnalyticsKind",
    options: [
      ["", "demoAnalyticsAll"],
      ["SWAP", "demoMatchSwap"],
      ["LESSON", "demoMatchLesson"],
    ],
  },
  {
    key: "source",
    title: "demoAnalyticsSource",
    options: [
      ["", "demoAnalyticsAll"],
      ["direct", "demoAnalyticsDirect"],
      ["referral", "demoAnalyticsReferral"],
    ],
  },
  {
    key: "category",
    title: "demoAnalyticsCategory",
    options: [
      ["", "demoAnalyticsAll"],
      ["design", "prototypeFilterDesign"],
      ["data", "prototypeFilterData"],
      ["programming", "prototypeFilterCode"],
      ["languages", "demoProfileLanguages"],
      ["other", "demoAnalyticsOther"],
    ],
  },
];
const stepLabels: Record<Report["funnel"][number]["step"], MessageKey> = {
  signup: "demoAnalyticsSignup",
  onboarding: "demoAnalyticsOnboarding",
  discovery: "demoWorkspaceExplore",
  offer: "demoAnalyticsOffer",
  accept: "demoAnalyticsAccept",
  lesson: "demoAnalyticsConfirmed",
};

export function DemoAnalytics() {
  const { language, translate: t } = useLanguage();
  const locale = intlLocale[language];
  const copy = (key: AnalyticsKey) => analyticsCopy[language][key];
  const label = (key: Label) =>
    Object.hasOwn(analyticsCopy.en, key)
      ? copy(key as AnalyticsKey)
      : t(key as MessageKey);
  const [filters, setFilters] = useState(defaults);
  const [expandedFilters, setExpandedFilters] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    filters: Filters;
    attempt: number;
    report?: Report;
    status?: number;
  }>();
  const [query, setQuery] = useState("");
  const [conversion, setConversion] = useState(10);
  const [order, setOrder] = useState(1500);
  const current =
    result?.filters === filters && result.attempt === attempt
      ? result
      : undefined;
  const report = current?.report;
  const [visibleEvents, setVisibleEvents] = useState(30);
  const projectedGross = ((scenarioStudents * conversion) / 100) * order;
  const processing = projectedGross * scenarioFee;
  const contribution = projectedGross - processing - scenarioCosts;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(
      Object.entries(filters).filter(([, value]) => value),
    );
    async function load() {
      try {
        const response = await fetch(`/api/demo/analytics?${params}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          if (!controller.signal.aborted)
            setResult({ filters, attempt, status: response.status });
          return;
        }
        const report: Report = await response.json();
        if (!controller.signal.aborted) setResult({ filters, attempt, report });
      } catch {
        if (!controller.signal.aborted)
          setResult({ filters, attempt, status: 503 });
      }
    }
    void load();
    return () => controller.abort();
  }, [filters, attempt]);

  function format(value: number | null, kind: MetricKind = "count") {
    if (value === null) return t("demoAnalyticsNA");
    const num = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
      style: kind === "ratio" ? "percent" : "decimal",
    }).format(value);
    if (kind === "coins") return `${num} SC`;
    if (kind === "kzt") return `${num} ₸`;
    if (kind === "hours") return `${num} ${t("demoAnalyticsHours")}`;
    if (kind === "multiple") return `${num}×`;
    return kind === "rating" ? `${num}/5` : num;
  }

  function section(
    title: Label,
    metrics: [Label, number | null, MetricKind?][],
    details?: string,
  ) {
    return (
      <section className={styles.compactPanel}>
        <h2>{label(title)}</h2>
        {details && <p className={styles.meta}>{details}</p>}
        <dl className={styles.metrics}>
          {metrics.map(([key, value, kind]) => (
            <div key={key}>
              <dt>{label(key)}</dt>
              <dd>{format(value, kind)}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }

  const matched = report?.events.filter((event) =>
    [event.name, event.agreementId, event.sessionId].some((value) =>
      value?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  const stamp = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Almaty",
  });

  return (
    <section className={fields.screen} aria-labelledby="demo-analytics-title">
      <header className={styles.overview}>
        <h1 id="demo-analytics-title">{t("demoAnalyticsTitle")}</h1>
        <p>{t("demoAnalyticsIntro")}</p>
      </header>

      <div className={`${workspace.panel} ${styles.filterPanel}`}>
        <div className={styles.dataset}>
          <strong>
            {t(
              filters.dataset === "synthetic_history"
                ? "demoAnalyticsSyntheticNote"
                : "demoAnalyticsCurrentNote",
            )}
          </strong>
          {report && (
            <p className={styles.meta}>
              {stamp.format(new Date(report.since))} ·{" "}
              {stamp.format(new Date(report.until))} · UTC+5
            </p>
          )}
        </div>
        <button
          className={`${workspace.secondary} ${styles.segmentToggle}`}
          type="button"
          aria-controls="demo-analytics-filters"
          aria-expanded={expandedFilters}
          onClick={() => setExpandedFilters(!expandedFilters)}
        >
          {t(expandedFilters ? "demoWorkspaceLess" : "demoCatalogFilters")}
        </button>
        <div
          className={styles.filters}
          id="demo-analytics-filters"
          data-expanded={expandedFilters}
        >
          {filterOptions.map(({ key, title, options }) => (
            <div
              key={key}
              className={fields.field}
              data-segmentation={key !== "dataset" && key !== "days"}
            >
              <label htmlFor={`demo-analytics-filter-${key}`}>{t(title)}</label>
              <select
                id={`demo-analytics-filter-${key}`}
                value={filters[key]}
                onChange={(event) =>
                  setFilters({ ...filters, [key]: event.target.value })
                }
              >
                {options.map(([value, message]) => (
                  <option key={value} value={value}>
                    {t(message)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <button
          className={workspace.secondary}
          type="button"
          onClick={() => setAttempt((value) => value + 1)}
        >
          {t("demoAnalyticsRefresh")}
        </button>
      </div>

      {!current && <p role="status">{t("loading")}</p>}
      {current?.status && (
        <p role="alert">
          {t(
            current.status === 403
              ? "demoAnalyticsForbidden"
              : "demoAnalyticsError",
          )}
        </p>
      )}
      {report && (
        <>
          <div className={styles.kpis}>
            <section className={`${workspace.panel} ${styles.northStar}`}>
              <h2>{t("demoAnalyticsValue")}</h2>
              <strong className={styles.big}>
                {format(report.kpis.weeklySuccessfulLearners)}
              </strong>
              <p className={styles.meta}>{copy("successDefinition")}</p>
            </section>
            <section className={workspace.panel}>
              <h2>{t("demoAnalyticsConfirmed")}</h2>
              <strong
                className={styles.big}
                data-testid="demo-analytics-confirmed-lessons"
              >
                {format(report.kpis.confirmedLessons)}
              </strong>
              <p className={styles.meta}>
                {t("demoAnalyticsCoverage")}{" "}
                <strong>{format(report.kpis.feedbackCoverage, "ratio")}</strong>
              </p>
              <p className={styles.meta}>{copy("coverageDefinition")}</p>
            </section>
            {section("demoAnalyticsActivity", [
              ["demoAnalyticsActive7", report.kpis.active7],
              ["demoAnalyticsActive30", report.kpis.active30],
              ["demoAnalyticsSwaps", report.kpis.completedSwaps],
            ])}
          </div>
          <section
            className={workspace.panel}
            aria-labelledby="demo-analytics-trend"
          >
            <h2 id="demo-analytics-trend">{copy("trend")}</h2>
            <p className={styles.meta}>{copy("trendDefinition")}</p>
            <ol className={styles.chart}>
              {report.learnerTrend.map(({ since, until, count }) => {
                const date = new Intl.DateTimeFormat(locale, {
                  month: "short",
                  day: "numeric",
                  timeZone: "Asia/Almaty",
                });
                return (
                  <li key={since}>
                    <span>
                      <time dateTime={since}>
                        {date.format(new Date(since))}
                      </time>
                      –
                      <time dateTime={until}>
                        {date.format(new Date(until))}
                      </time>
                    </span>
                    <meter
                      aria-hidden="true"
                      min={0}
                      max={Math.max(
                        1,
                        ...report.learnerTrend.map((week) => week.count),
                      )}
                      value={count}
                    />
                    <strong>{format(count)}</strong>
                  </li>
                );
              })}
            </ol>
          </section>
          <section
            className={workspace.panel}
            aria-labelledby="demo-analytics-funnel"
          >
            <h2 id="demo-analytics-funnel">{t("demoAnalyticsFunnel")}</h2>
            <p className={styles.meta}>
              {t("demoAnalyticsFunnelDefinition")} {copy("funnelCaveat")}
            </p>
            <ol className={`${styles.chart} ${styles.funnel}`}>
              {report.funnel.map(({ step, count }, index, steps) => {
                const signupCount = steps[0].count;
                const previous = steps[index - 1]?.count;
                const fromSignup = signupCount > 0 ? count / signupCount : null;
                const fromPrevious =
                  previous && previous > 0 ? count / previous : null;
                return (
                  <li key={step}>
                    <span>{t(stepLabels[step])}</span>
                    <meter
                      aria-hidden="true"
                      min={0}
                      max={Math.max(1, signupCount)}
                      value={count}
                    />
                    <strong>{format(count)}</strong>
                    <span className={`${styles.meta} ${styles.stepDetail}`}>
                      {copy("fromSignup").replace(
                        "{rate}",
                        format(fromSignup, "ratio"),
                      )}
                      {previous !== undefined && (
                        <>
                          {" · "}
                          {copy("fromPrevious")
                            .replace("{loss}", format(previous - count))
                            .replace("{rate}", format(fromPrevious, "ratio"))}
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
          <div className={styles.groups}>
            {section("demoAnalyticsMatching", [
              ["demoAnalyticsRequests", report.matching.requests],
              ["demoAnalyticsLiveMatches", report.matching.live],
              ["demoAnalyticsLocalFallbacks", report.matching.fallback],
              ["demoAnalyticsMatchCoverage", report.matching.coverage, "ratio"],
              ["demoAnalyticsMutual", report.matching.mutualCoverage, "ratio"],
              ["demoAnalyticsSelection", report.matching.selection, "ratio"],
              [
                "demoAnalyticsFirstMatch",
                report.matching.firstMatchHours,
                "hours",
              ],
              [
                "demoAnalyticsFirstLesson",
                report.matching.firstLessonHours,
                "hours",
              ],
            ])}
            {section(
              "demoAnalyticsOutcomes",
              [
                ["demoAnalyticsTerminal", report.outcomes.terminalSwaps],
                [
                  "demoAnalyticsCompletion",
                  report.outcomes.completion,
                  "ratio",
                ],
                ["demoDisputeTitle", report.outcomes.disputes],
                [
                  "demoAnalyticsDisputeRate",
                  report.outcomes.disputeRate,
                  "ratio",
                ],
                ["verifiedMissed", report.outcomes.verifiedMissed],
                ["verifiedAttendance", report.outcomes.verifiedAttendance],
                ["noShowRate", report.outcomes.noShowRate, "ratio"],
                ["demoAnalyticsCompensated", report.outcomes.compensated],
                [
                  "demoAnalyticsResolution",
                  report.outcomes.medianResolutionHours,
                  "hours",
                ],
                [
                  "demoAnalyticsLessonsPerSwap",
                  report.outcomes.confirmedPerSwap,
                ],
              ],
              copy("noShowDefinition"),
            )}
            <section className={styles.compactPanel}>
              <h2>{t("demoAnalyticsQuality")}</h2>
              <p className={styles.meta}>{copy("ratingsDefinition")}</p>
              <dl className={styles.summaryMetrics}>
                <div>
                  <dt>{t("demoFeedbackUseful")}</dt>
                  <dd>{format(report.quality.usefulness, "rating")}</dd>
                </div>
                <div>
                  <dt>{t("demoFeedbackTrust")}</dt>
                  <dd>{format(report.quality.trust, "rating")}</dd>
                </div>
                <div>
                  <dt>{t("demoAnalyticsRatedUseful")}</dt>
                  <dd>{format(report.quality.ratedUseful, "ratio")}</dd>
                </div>
              </dl>
              <table className={styles.table}>
                <caption>{copy("ratingsTitle")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{copy("score")}</th>
                    <th scope="col">{t("demoFeedbackUseful")}</th>
                    <th scope="col">{t("demoFeedbackTrust")}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.quality.distribution.map(
                    ({ score, usefulness, trust }) => (
                      <tr key={score}>
                        <th scope="row">{format(score)}</th>
                        <td>{format(usefulness)}</td>
                        <td>{format(trust)}</td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </section>
            {section(
              "demoWalletTitle",
              [
                ["demoAnalyticsOpening", report.wallet.opening, "coins"],
                ["demoAnalyticsIssued", report.wallet.issued, "coins"],
                ["demoAnalyticsClosing", report.wallet.closing, "coins"],
                ["demoWorkspaceAvailable", report.wallet.available, "coins"],
                ["demoWorkspaceReserved", report.wallet.reserved, "coins"],
                ["demoAnalyticsTransfers", report.wallet.transfers, "coins"],
                [
                  "demoAnalyticsLessonCoins",
                  report.wallet.lessonCoins,
                  "coins",
                ],
                [
                  "demoAnalyticsCompensation",
                  report.wallet.compensationCoins,
                  "coins",
                ],
                [
                  "demoAnalyticsSpendEarn",
                  report.wallet.spendToEarn,
                  "multiple",
                ],
              ],
              copy("walletDefinition"),
            )}
            <section className={styles.compactPanel}>
              <h2>{copy("issuance")}</h2>
              <p className={styles.meta}>{copy("issuanceDefinition")}</p>
              <dl className={styles.metrics}>
                {report.wallet.issuance.map(({ reason, coins }) => (
                  <div key={reason}>
                    <dt>{t(issuanceLabels[reason])}</dt>
                    <dd>{format(coins, "coins")}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className={styles.compactPanel}>
              <h2>{copy("checkout")}</h2>
              <p className={styles.meta}>{copy("checkoutDefinition")}</p>
              <dl className={styles.metrics}>
                <div>
                  <dt>{t("demoAnalyticsTopupStarted")}</dt>
                  <dd>{format(report.growth.topupStarted)}</dd>
                </div>
                <div>
                  <dt>{t("demoAnalyticsTopupSucceeded")}</dt>
                  <dd>{format(report.growth.topupSucceeded)}</dd>
                </div>
                <div>
                  <dt>{t("demoAnalyticsTopupConversion")}</dt>
                  <dd>{format(report.growth.topupConversion, "ratio")}</dd>
                </div>
                <div>
                  <dt>{copy("ordersStarted")}</dt>
                  <dd>{format(report.growth.checkoutOrders.started)}</dd>
                </div>
                <div>
                  <dt>{copy("ordersSucceeded")}</dt>
                  <dd>{format(report.growth.checkoutOrders.succeeded)}</dd>
                </div>
                <div>
                  <dt>{copy("ordersFailed")}</dt>
                  <dd>{format(report.growth.checkoutOrders.failed)}</dd>
                </div>
                <div>
                  <dt>{copy("ordersCancelled")}</dt>
                  <dd>{format(report.growth.checkoutOrders.cancelled)}</dd>
                </div>
                <div>
                  <dt>{t("demoAnalyticsSimulatedKzt")}</dt>
                  <dd>{format(report.growth.simulatedKzt, "kzt")}</dd>
                </div>
              </dl>
            </section>
            {section(
              "referrals",
              [
                ["demoRewardInvited", report.growth.invited],
                ["demoRewardQualified", report.growth.qualified],
                [
                  "demoAnalyticsReferralRate",
                  report.growth.referralRate,
                  "ratio",
                ],
                ["demoAnalyticsRewards", report.growth.rewardsCoins, "coins"],
              ],
              copy("referralDefinition"),
            )}
          </div>
          <section className={workspace.panel}>
            <h2>{t("demoAnalyticsRetention")}</h2>
            <p className={styles.meta}>
              {t("demoAnalyticsRetentionDefinition")}
            </p>
            <div className={styles.cohorts}>
              {report.retention.map(({ cohort, size, daySeven, nextWeek }) => (
                <article key={cohort} className={styles.cohort}>
                  <h3>
                    {t(
                      cohort === "signup"
                        ? "demoAnalyticsSignup"
                        : "demoAnalyticsFirstLesson",
                    )}
                  </h3>
                  <p className={styles.meta}>
                    {copy("cohortSize").replace("{count}", format(size))}
                  </p>
                  <dl className={styles.metrics}>
                    {(
                      [
                        ["D7", daySeven],
                        ["W1", nextWeek],
                      ] as const
                    ).map(([window, { eligible, returned, rate }]) => (
                      <div key={window}>
                        <dt>{window}</dt>
                        <dd>
                          <strong>{format(rate, "ratio")}</strong>
                          <span className={styles.meta}>
                            {copy("returned")
                              .replace("{returned}", format(returned))
                              .replace("{eligible}", format(eligible))}
                          </span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
          </section>
          <section className={workspace.panel}>
            <h2>{t("demoAnalyticsScenario")}</h2>
            <p>{t("demoAnalyticsScenarioText")}</p>
            <div className={styles.filters}>
              <div className={fields.field}>
                <label htmlFor="demo-analytics-scenario-conversion">
                  {t("demoAnalyticsScenarioConversion")}
                </label>
                <select
                  id="demo-analytics-scenario-conversion"
                  value={conversion}
                  onChange={(event) =>
                    setConversion(Number(event.target.value))
                  }
                >
                  {[5, 10, 15].map((value) => (
                    <option value={value} key={value}>
                      {format(value / 100, "ratio")}
                    </option>
                  ))}
                </select>
              </div>
              <div className={fields.field}>
                <label htmlFor="demo-analytics-scenario-order">
                  {t("demoAnalyticsScenarioOrder")}
                </label>
                <select
                  id="demo-analytics-scenario-order"
                  value={order}
                  onChange={(event) => setOrder(Number(event.target.value))}
                >
                  {[500, 1500, 3000].map((value) => (
                    <option value={value} key={value}>
                      {format(value, "kzt")}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <dl className={styles.metrics}>
              <div>
                <dt>{t("demoAnalyticsScenarioGross")}</dt>
                <dd>{format(projectedGross, "kzt")}</dd>
              </div>
              <div>
                <dt>
                  {copy("processing").replace(
                    "{rate}",
                    format(scenarioFee, "ratio"),
                  )}
                </dt>
                <dd>{format(processing, "kzt")}</dd>
              </div>
              <div>
                <dt>{copy("variableCosts")}</dt>
                <dd>{format(scenarioCosts, "kzt")}</dd>
              </div>
              <div>
                <dt>{copy("contribution")}</dt>
                <dd>{format(contribution, "kzt")}</dd>
              </div>
              <div>
                <dt>{copy("contributionRate")}</dt>
                <dd>
                  {format(
                    projectedGross > 0 ? contribution / projectedGross : null,
                    "ratio",
                  )}
                </dd>
              </div>
            </dl>
            <p className={styles.meta}>{copy("scenarioCaveat")}</p>
          </section>
          <section className={workspace.panel}>
            <h2>{copy("experiments")}</h2>
            <ul className={styles.experiments}>
              <li>
                <strong>{copy("matchExperiment")}</strong>
                <p>{t("demoAnalyticsHypothesisMatch")}</p>
                <p className={styles.meta}>{copy("matchProtocol")}</p>
              </li>
              <li>
                <strong>{copy("trustExperiment")}</strong>
                <p>{t("demoAnalyticsHypothesisTrust")}</p>
                <p className={styles.meta}>{copy("trustProtocol")}</p>
              </li>
            </ul>
          </section>
          <section className={workspace.panel}>
            <h2>
              {report.dataset === "observed_demo"
                ? t("demoAnalyticsEvents")
                : copy("syntheticEvents")}
            </h2>
            <p className={styles.meta}>{copy("eventScope")}</p>
            <label className={fields.field}>
              {t("demoAnalyticsFindEvent")}
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisibleEvents(30);
                }}
              />
            </label>
            {matched?.length ? (
              <ul className={styles.events}>
                {matched.slice(0, visibleEvents).map((event) => (
                  <li key={event.id}>
                    <strong>{event.name}</strong>
                    <time dateTime={event.occurredAt}>
                      {stamp.format(new Date(event.occurredAt))}
                    </time>
                    <div className={styles.eventRefs}>
                      {event.agreementId && (
                        <span>
                          {copy("agreementReference")}{" "}
                          <code>{event.agreementId}</code>
                        </span>
                      )}
                      {event.sessionId && (
                        <span>
                          {copy("lessonReference")}{" "}
                          <code>{event.sessionId}</code>
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status">{t("demoAnalyticsNoEvents")}</p>
            )}
            {matched && matched.length > visibleEvents && (
              <button
                className={workspace.secondary}
                type="button"
                onClick={() => setVisibleEvents((limit) => limit + 30)}
              >
                {copy("moreEvents")}
              </button>
            )}
          </section>
        </>
      )}
    </section>
  );
}
