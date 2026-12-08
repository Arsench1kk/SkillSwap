"use client";

import { useEffect, useState } from "react";
import type { MessageKey } from "@/messages/en";
import { useLanguage } from "@/src/i18n/provider";
import { intlLocale } from "@/src/i18n/config";
import type { aggregateAnalytics } from "@/src/services/demo/analytics";
import workspace from "./demo-workspace.module.css";
import fields from "./demo-profiles.module.css";
import styles from "./demo-analytics.module.css";

type Report = ReturnType<typeof aggregateAnalytics>;
type Filters = {
  dataset: string;
  days: string;
  kind: string;
  source: string;
  category: string;
};
type MetricKind = "count" | "ratio" | "hours" | "coins" | "kzt" | "rating";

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
  const [filters, setFilters] = useState(defaults);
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
    return kind === "rating" ? `${num}/5` : num;
  }

  function section(
    title: MessageKey,
    metrics: [MessageKey, number | null, MetricKind?][],
  ) {
    return (
      <section className={workspace.panel}>
        <h2>{t(title)}</h2>
        <dl className={styles.metrics}>
          {metrics.map(([key, value, kind]) => (
            <div key={key}>
              <dt>{t(key)}</dt>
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
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Almaty",
  });

  return (
    <section className={fields.screen} aria-labelledby="demo-analytics-title">
      <header className={workspace.lead}>
        <h1 id="demo-analytics-title">{t("demoAnalyticsTitle")}</h1>
        <p>{t("demoAnalyticsIntro")}</p>
      </header>

      <div className={workspace.panel}>
        <div className={styles.filters}>
          {filterOptions.map(({ key, title, options }) => (
            <label key={key} className={fields.field}>
              {t(title)}
              <select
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
            </label>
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
          <p className={workspace.notice}>
            {t(
              report.dataset === "synthetic_history"
                ? "demoAnalyticsSyntheticNote"
                : "demoAnalyticsCurrentNote",
            )}
          </p>
          <div className={styles.kpis}>
            <section className={workspace.panel}>
              <h2>{t("demoAnalyticsValue")}</h2>
              <strong className={styles.big}>
                {format(report.kpis.weeklySuccessfulLearners)}
              </strong>
              <p>{t("demoAnalyticsValueDefinition")}</p>
            </section>
            <section className={workspace.panel}>
              <h2>{t("demoAnalyticsConfirmed")}</h2>
              <strong
                className={styles.big}
                data-testid="demo-analytics-confirmed-lessons"
              >
                {format(report.kpis.confirmedLessons)}
              </strong>
              <p>
                {t("demoAnalyticsCoverage")}{" "}
                {format(report.kpis.feedbackCoverage, "ratio")}
              </p>
            </section>
            {section("demoAnalyticsActivity", [
              ["demoAnalyticsActive7", report.kpis.active7],
              ["demoAnalyticsActive30", report.kpis.active30],
              ["demoAnalyticsSwaps", report.kpis.completedSwaps],
            ])}
          </div>
          <section className={workspace.panel}>
            <h2>{t("demoAnalyticsFunnel")}</h2>
            <p>{t("demoAnalyticsFunnelDefinition")}</p>
            <ol className={styles.funnel}>
              {report.funnel.map(({ step, count }) => (
                <li key={step}>
                  <span>{t(stepLabels[step])}</span>
                  <meter
                    aria-label={t(stepLabels[step])}
                    min={0}
                    max={Math.max(1, report.funnel[0].count)}
                    value={count}
                  />
                  <strong>{format(count)}</strong>
                </li>
              ))}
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
            {section("demoAnalyticsOutcomes", [
              ["demoAnalyticsTerminal", report.outcomes.terminalSwaps],
              ["demoAnalyticsCompletion", report.outcomes.completion, "ratio"],
              ["demoDisputeTitle", report.outcomes.disputes],
              [
                "demoAnalyticsDisputeRate",
                report.outcomes.disputeRate,
                "ratio",
              ],
              ["demoAnalyticsCompensated", report.outcomes.compensated],
              [
                "demoAnalyticsResolution",
                report.outcomes.medianResolutionHours,
                "hours",
              ],
              ["demoAnalyticsLessonsPerSwap", report.outcomes.confirmedPerSwap],
            ])}
            {section("demoAnalyticsQuality", [
              ["demoFeedbackUseful", report.quality.usefulness, "rating"],
              ["demoFeedbackTrust", report.quality.trust, "rating"],
              ["demoAnalyticsRatedUseful", report.quality.ratedUseful, "ratio"],
            ])}
            {section("demoWalletTitle", [
              ["demoAnalyticsOpening", report.wallet.opening, "coins"],
              ["demoAnalyticsIssued", report.wallet.issued, "coins"],
              ["demoAnalyticsClosing", report.wallet.closing, "coins"],
              ["demoWorkspaceAvailable", report.wallet.available, "coins"],
              ["demoWorkspaceReserved", report.wallet.reserved, "coins"],
              ["demoAnalyticsTransfers", report.wallet.transfers, "coins"],
              ["demoAnalyticsLessonCoins", report.wallet.lessonCoins, "coins"],
              [
                "demoAnalyticsCompensation",
                report.wallet.compensationCoins,
                "coins",
              ],
              ["demoAnalyticsSpendEarn", report.wallet.spendToEarn, "ratio"],
            ])}
            {section("demoAnalyticsGrowth", [
              ["demoAnalyticsTopupStarted", report.growth.topupStarted],
              ["demoAnalyticsTopupSucceeded", report.growth.topupSucceeded],
              [
                "demoAnalyticsTopupConversion",
                report.growth.topupConversion,
                "ratio",
              ],
              ["demoAnalyticsSimulatedKzt", report.growth.simulatedKzt, "kzt"],
              ["demoRewardInvited", report.growth.invited],
              ["demoRewardQualified", report.growth.qualified],
              [
                "demoAnalyticsReferralRate",
                report.growth.referralRate,
                "ratio",
              ],
              ["demoAnalyticsRewards", report.growth.rewardsCoins, "coins"],
            ])}
            <section className={workspace.panel}>
              <h2>{t("demoAnalyticsRetention")}</h2>
              <p>{t("demoAnalyticsRetentionDefinition")}</p>
              {report.retention.map(({ cohort, size, d7, w1 }) => (
                <dl key={cohort} className={styles.metrics}>
                  <div>
                    <dt>
                      {t(
                        cohort === "signup"
                          ? "demoAnalyticsSignup"
                          : "demoAnalyticsFirstLesson",
                      )}
                    </dt>
                    <dd>{format(size)}</dd>
                  </div>
                  <div>
                    <dt>D7</dt>
                    <dd>{format(d7, "ratio")}</dd>
                  </div>
                  <div>
                    <dt>W1</dt>
                    <dd>{format(w1, "ratio")}</dd>
                  </div>
                </dl>
              ))}
            </section>
          </div>
          <section className={workspace.panel}>
            <h2>{t("demoAnalyticsScenario")}</h2>
            <p>{t("demoAnalyticsScenarioText")}</p>
            <div className={styles.filters}>
              <label className={fields.field}>
                {t("demoAnalyticsScenarioConversion")}
                <select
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
              </label>
              <label className={fields.field}>
                {t("demoAnalyticsScenarioOrder")}
                <select
                  value={order}
                  onChange={(event) => setOrder(Number(event.target.value))}
                >
                  {[500, 1500, 3000].map((value) => (
                    <option value={value} key={value}>
                      {format(value, "kzt")}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              <strong>
                {format(((200 * conversion) / 100) * order, "kzt")}
              </strong>{" "}
              · {t("demoAnalyticsScenarioGross")}
            </p>
            <ul>
              <li>{t("demoAnalyticsHypothesisMatch")}</li>
              <li>{t("demoAnalyticsHypothesisTrust")}</li>
            </ul>
          </section>
          <section className={workspace.panel}>
            <h2>{t("demoAnalyticsEvents")}</h2>
            <p>
              {stamp.format(new Date(report.since))} ·{" "}
              {stamp.format(new Date(report.until))} · UTC+5
            </p>
            <label className={fields.field}>
              {t("demoAnalyticsFindEvent")}
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            {matched?.length ? (
              <ul className={styles.events}>
                {matched.slice(0, 30).map((event) => (
                  <li key={event.id}>
                    <strong>{event.name}</strong>
                    <time dateTime={event.occurredAt}>
                      {stamp.format(new Date(event.occurredAt))}
                    </time>
                    {(event.agreementId || event.sessionId) && (
                      <code>{event.agreementId ?? event.sessionId}</code>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status">{t("demoAnalyticsNoEvents")}</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
