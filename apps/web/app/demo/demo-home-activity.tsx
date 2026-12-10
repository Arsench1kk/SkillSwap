"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronRight,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { SkillCoinMark } from "@/components/pearl/primitives";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { formatKazakhstanTime } from "@/src/domain/time";
import {
  demoSessionExchangeHref,
  demoSessionRoomHref,
  demoSessionStatusKey,
} from "./demo-sessions";
import styles from "./demo-workspace.module.css";

type Lesson = DemoExchange["lessons"][number];
type LessonContext = { exchange: DemoExchange; lesson: Lesson };
type HomeContext =
  | { kind: "idle" }
  | { kind: "upcoming"; next: LessonContext }
  | { kind: "active"; exchange: DemoExchange; next?: Lesson }
  | { kind: "completed"; exchange: DemoExchange };
type HomeData = {
  context: HomeContext;
  upcoming?: LessonContext;
  confirmed: Lesson[];
};

function homeData(exchanges: DemoExchange[], now: number): HomeData {
  const confirmed = exchanges.flatMap(({ lessons }) =>
    lessons.filter(({ status }) => status === "confirmed"),
  );
  const open = exchanges.filter(
    ({ status }) => status === "scheduled" || status === "in_progress",
  );
  const remaining = open
    .flatMap((exchange) =>
      exchange.lessons.map((lesson) => ({ exchange, lesson })),
    )
    .filter(
      ({ lesson }) =>
        lesson.status === "scheduled" ||
        lesson.status === "started" ||
        lesson.status === "awaiting",
    )
    .sort((first, second) =>
      first.lesson.startsAt.localeCompare(second.lesson.startsAt),
    );
  const upcoming = remaining.find(
    ({ lesson }) =>
      lesson.status === "scheduled" && Date.parse(lesson.startsAt) >= now,
  );
  const underway =
    remaining.find(
      ({ lesson }) => lesson.status === "awaiting" && lesson.role === "learn",
    ) ??
    remaining.find(({ lesson }) => lesson.status !== "scheduled") ??
    remaining.find(({ exchange }) => exchange.status === "in_progress");
  const decision = exchanges.find(
    ({ needsDecision, cancellation }) =>
      needsDecision || cancellation === "requested_by_partner",
  );
  const waiting =
    exchanges.find(
      ({ status }) => status === "disputed" || status === "proposed",
    ) ??
    open.find((exchange) =>
      remaining.some((item) => item.exchange.id === exchange.id),
    );
  // Compare the last recorded lesson of a completed exchange using its prepared times.
  const completed = exchanges
    .filter(({ status }) => status === "completed")
    .sort((first, second) =>
      latestLessonTime(second).localeCompare(latestLessonTime(first)),
    )[0];

  let context: HomeContext = { kind: "idle" };
  if (decision) context = { kind: "active", exchange: decision };
  else if (underway) {
    context = {
      kind: "active",
      exchange: underway.exchange,
      next: underway.lesson,
    };
  } else if (upcoming) context = { kind: "upcoming", next: upcoming };
  else if (waiting) context = { kind: "active", exchange: waiting };
  else if (completed) context = { kind: "completed", exchange: completed };
  return { context, upcoming, confirmed };
}

function latestLessonTime(exchange: DemoExchange): string {
  return exchange.lessons.reduce(
    (latest, { startsAt }) => (startsAt > latest ? startsAt : latest),
    exchange.createdAt,
  );
}

export function DemoHomeActivity({
  matchHref,
  recommendations,
}: {
  matchHref?: string;
  recommendations?: ReactNode;
} = {}) {
  const t = useTranslations();
  const [state, setState] = useState<HomeData | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isHome = Boolean(matchHref);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/demo/exchanges", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const { exchanges }: { exchanges: DemoExchange[] } =
          await response.json();
        const data = homeData(exchanges, Date.now());
        if (isHome && data.context.kind === "completed") {
          const summary = data.context.exchange;
          try {
            const detail = await fetch(
              `/api/demo/exchanges/${encodeURIComponent(summary.id)}`,
              {
                cache: "no-store",
                signal: controller.signal,
              },
            );
            if (detail.ok) {
              const { exchange }: { exchange: DemoExchange } =
                await detail.json();
              data.context = { kind: "completed", exchange };
            }
          } catch {
            // The completed summary and Wallet link are still available.
          }
        }
        if (!controller.signal.aborted) setState(data);
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt, isHome]);

  if (state === null) {
    return (
      <p className={styles.homeNotice} role="status">
        {t("demoSessionListLoading")}
      </p>
    );
  }

  if (state === "error") {
    return (
      <section className={styles.homeNotice}>
        <p role="alert">{t("demoSessionListUnavailable")}</p>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            setState(null);
            setAttempt((value) => value + 1);
          }}
        >
          {t("prototypeRetry")}
        </button>
      </section>
    );
  }

  if (!matchHref) {
    return (
      <div className={styles.homeGrid}>
        <section className={styles.panel} aria-labelledby="demo-home-next">
          <h2 id="demo-home-next">{t("demoHomeNextSession")}</h2>
          {state.upcoming ? (
            <Upcoming next={state.upcoming} />
          ) : (
            <p>{t("demoHomeNoSession")}</p>
          )}
        </section>
        <LearningProgress confirmed={state.confirmed} />
      </div>
    );
  }

  return (
    <>
      <HomeStage context={state.context} matchHref={matchHref} />
      {state.context.kind === "idle" && recommendations}
      {(state.confirmed.length > 0 || state.context.kind !== "idle") && (
        <LearningProgress confirmed={state.confirmed} />
      )}
    </>
  );
}

function HomeStage({
  context,
  matchHref,
}: {
  context: HomeContext;
  matchHref: string;
}) {
  const t = useTranslations();
  const { kind } = context;

  if (kind === "idle") {
    return (
      <section
        className={styles.homeStage}
        data-home-state={kind}
        aria-labelledby="demo-home-focus"
      >
        <div className={styles.homeStageCopy}>
          <h2 id="demo-home-focus">{t("demoHomeDiscoveryTitle")}</h2>
          <p>{t("demoHomeDiscoveryText")}</p>
        </div>
        <div className={styles.homeActions}>
          <Link className={styles.primary} href={matchHref}>
            {t("demoMatchTitle")} <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link className={styles.secondary} href="/demo?view=explore">
            {t("demoWorkspaceExplore")}
          </Link>
        </div>
      </section>
    );
  }
  if (kind === "upcoming") {
    const { exchange, lesson } = context.next;
    return (
      <section
        className={styles.homeStage}
        data-home-state={kind}
        aria-labelledby="demo-home-focus"
      >
        <div className={styles.homeStageCopy}>
          <p className={styles.eyebrow}>
            <CalendarDays size={18} aria-hidden="true" />{" "}
            {t("demoHomeNextSession")}
          </p>
          <h2 id="demo-home-focus">{lesson.skill}</h2>
          <Upcoming next={context.next} />
        </div>
        {exchange.kind === "SWAP" && <OpenPages exchange={exchange} />}
      </section>
    );
  }
  if (kind === "active") {
    return <ActiveExchange exchange={context.exchange} next={context.next} />;
  }
  return (
    <CompletedExchange exchange={context.exchange} matchHref={matchHref} />
  );
}

function Upcoming({ next: { exchange, lesson } }: { next: LessonContext }) {
  const { language, translate: t } = useLanguage();
  const startsAt = new Date(lesson.startsAt);
  return (
    <>
      <p className={styles.homeSessionMeta}>
        <time dateTime={lesson.startsAt}>
          {formatKazakhstanTime(startsAt, language)}
        </time>
        <span>{exchange.partner}</span>
      </p>
      <div className={styles.homeActions}>
        <Link
          className={styles.primary}
          href={demoSessionRoomHref(exchange.id, lesson.id)}
        >
          {t("demoHomePrepareLesson")}{" "}
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <Link className={styles.secondary} href="/demo?view=sessions">
          {t("demoSessionListTitle")}
        </Link>
      </div>
    </>
  );
}

function ActiveExchange({
  exchange,
  next,
}: {
  exchange: DemoExchange;
  next?: Lesson;
}) {
  const t = useTranslations();
  const title =
    exchange.status === "disputed"
      ? "demoExchangeStatusDisputed"
      : exchange.status === "proposed"
        ? exchange.needsDecision
          ? "demoHomeReviewProposal"
          : "demoExchangeStatusProposed"
        : "demoHomeActiveTitle";
  const progress = exchange.lessons.filter(
    ({ status }) => status === "confirmed",
  ).length;
  const status =
    exchange.status === "proposed"
      ? exchange.needsDecision
        ? "demoExchangeYourDecision"
        : "demoExchangeWaiting"
      : exchange.status === "disputed"
        ? "demoExchangeDisputeHeld"
        : undefined;
  const exchangeHref = demoSessionExchangeHref(exchange.id);
  const canOpenRoom = next && exchange.cancellation !== "requested_by_partner";

  return (
    <section
      className={styles.homeStage}
      data-home-state="active"
      aria-labelledby="demo-home-focus"
    >
      <div className={styles.homeStageCopy}>
        <p className={styles.eyebrow}>
          <ArrowLeftRight size={18} aria-hidden="true" />{" "}
          {t("demoExchangeList")}
        </p>
        <h2 id="demo-home-focus">{t(title)}</h2>
        <p>{exchange.partner}</p>
        {status && <p>{t(status)}</p>}
        {exchange.status !== "proposed" && (
          <p className={styles.homeProgressText}>
            <strong>
              {progress}/{exchange.lessons.length}
            </strong>{" "}
            {t("demoHomeConfirmedLessons")}
          </p>
        )}
        {exchange.held > 0 && (
          <p className={styles.homeCoinLine}>
            <SkillCoinMark size={16} /> {t("demoExchangeYourReserve")}{" "}
            <strong>{exchange.held} SC</strong>
          </p>
        )}
        <div className={styles.homeActions}>
          <Link
            className={styles.primary}
            href={
              canOpenRoom
                ? demoSessionRoomHref(exchange.id, next.id)
                : exchangeHref
            }
          >
            {t(
              canOpenRoom
                ? next.status === "awaiting" && next.role === "learn"
                  ? "demoHomeReviewLesson"
                  : "demoExchangeOpenRoom"
                : exchange.needsDecision
                  ? "demoHomeReviewProposal"
                  : "demoExchangeView",
            )}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          {canOpenRoom && (
            <Link className={styles.textAction} href={exchangeHref}>
              {t("demoExchangeView")}
            </Link>
          )}
        </div>
      </div>
      {exchange.kind === "SWAP" && <OpenPages exchange={exchange} />}
    </section>
  );
}

function OpenPages({ exchange }: { exchange: DemoExchange }) {
  const t = useTranslations();
  return (
    <ul className={styles.homePages} aria-label={t("demoExchangeLessons")}>
      {[...exchange.lessons]
        .sort((first, second) => first.role.localeCompare(second.role))
        .map((lesson) => (
          <li key={lesson.id} data-role={lesson.role}>
            <span>
              {t(
                lesson.role === "learn"
                  ? "demoWorkspaceYouLearn"
                  : "demoWorkspaceYouTeach",
              )}
            </span>
            <strong>{lesson.skill}</strong>
            {exchange.status !== "proposed" && (
              <p>
                {lesson.status === "confirmed" && (
                  <Check size={16} aria-hidden="true" />
                )}
                {t(demoSessionStatusKey(exchange, lesson))}
              </p>
            )}
          </li>
        ))}
    </ul>
  );
}

function CompletedExchange({
  exchange,
  matchHref,
}: {
  exchange: DemoExchange;
  matchHref: string;
}) {
  const t = useTranslations();
  const learning = exchange.lessons.find(
    ({ role, status }) => role === "learn" && status === "confirmed",
  );
  const result = exchange.financialResult;
  const coinRows = [
    ["demoWalletCoinsReleased", result?.returned],
    ["demoWalletSwapBonus", result?.bonus],
    ["demoWalletLessonTransfer", result?.transfer],
  ] as const;
  return (
    <section
      className={styles.homeStage}
      data-home-state="completed"
      aria-labelledby="demo-home-focus"
    >
      <div className={styles.homeStageCopy}>
        <p className={styles.eyebrow}>
          <Check size={18} aria-hidden="true" /> {t("demoHomeCompletedTitle")}
        </p>
        <h2 id="demo-home-focus">
          {learning?.skill ?? t("demoHomeCompletedTitle")}
        </h2>
        <p>{exchange.partner}</p>
        <div className={styles.homeActions}>
          {learning && (
            <Link
              className={styles.primary}
              href={`/demo?view=feedback&exchange=${encodeURIComponent(exchange.id)}&lesson=${encodeURIComponent(learning.id)}`}
            >
              {t("demoFeedbackTitle")}{" "}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          )}
          <Link
            className={learning ? styles.secondary : styles.primary}
            href={matchHref}
          >
            {t("demoHomeNextGoal")}
          </Link>
        </div>
      </div>
      <div className={styles.homeSettlement}>
        {coinRows.some(([, value]) => Boolean(value)) && (
          <dl className={styles.homeCoinStats}>
            {coinRows.map(([label, value]) =>
              value ? (
                <div key={label}>
                  <dt>{t(label)}</dt>
                  <dd>
                    {value > 0 ? "+" : ""}
                    {value} SC
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
        )}
        <Link className={styles.textAction} href="/demo?view=wallet">
          <SkillCoinMark size={16} /> {t("demoLearningWallet")}{" "}
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function LearningProgress({ confirmed }: { confirmed: Lesson[] }) {
  const t = useTranslations();
  const taken = confirmed.filter(({ role }) => role === "learn");
  const taught = confirmed.length - taken.length;
  const learned = [...new Set(taken.map(({ skill }) => skill))];
  return (
    <section
      className={styles.homeProgress}
      aria-labelledby="demo-home-progress"
    >
      <h2 id="demo-home-progress">{t("demoHomeProgress")}</h2>
      {confirmed.length ? (
        <>
          <dl className={styles.homeProgressStats}>
            <div>
              <dt>{t("demoHomeLearned")}</dt>
              <dd>{taken.length}</dd>
            </div>
            <div>
              <dt>{t("demoHomeTaught")}</dt>
              <dd>{taught}</dd>
            </div>
          </dl>
          {learned.length > 0 && <p>{learned.join(" · ")}</p>}
          <Link
            className={styles.textAction}
            href="/demo?view=sessions&scope=past"
          >
            {t("demoSessionPast")} <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </>
      ) : (
        <p>{t("demoHomeNoProgress")}</p>
      )}
    </section>
  );
}
