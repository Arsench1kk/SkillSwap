"use client";

import { ArrowRight, CalendarDays } from "lucide-react";
import { Avatar } from "@/components/pearl/primitives";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import { toKazakhstanDateTimeInput } from "@/src/domain/time";
import { useLanguage } from "@/src/i18n/provider";
import styles from "./demo-sessions.module.css";
import workspace from "./demo-workspace.module.css";

type DemoLesson = DemoExchange["lessons"][number];
type SessionResult =
  { exchanges: DemoExchange[]; loadedAt: number } | { failed: true };

export const demoSessionStatusLabel = {
  scheduled: "demoSessionScheduled",
  started: "demoSessionStarted",
  awaiting: "demoSessionAwaiting",
  confirmed: "demoSessionConfirmed",
  cancelled: "demoSessionCancelled",
} as const;

export function demoSessionStatusKey(
  exchange: DemoExchange,
  lesson: DemoLesson,
) {
  if (lesson.status === "confirmed" || lesson.status === "cancelled") {
    return demoSessionStatusLabel[lesson.status];
  }
  if (exchange.status === "disputed") return "demoSessionOnHold";
  if (isPast(exchange, lesson)) return "demoSessionClosed";
  return demoSessionStatusLabel[lesson.status];
}

export function demoSessionExchangeHref(exchangeId: string) {
  return `/demo?view=exchanges&id=${encodeURIComponent(exchangeId)}`;
}

export function demoSessionScopeQuery(scope?: string | null) {
  return scope === "past" || scope === "upcoming" ? "&scope=" + scope : "";
}

export function demoSessionRoomHref(
  exchangeId: string,
  lessonId: string,
  scope?: string | null,
) {
  return `/demo?view=room&exchange=${encodeURIComponent(exchangeId)}&lesson=${encodeURIComponent(lessonId)}${demoSessionScopeQuery(scope)}`;
}

function isPast(exchange: DemoExchange, lesson: DemoLesson) {
  return (
    lesson.status === "confirmed" ||
    lesson.status === "cancelled" ||
    exchange.status === "resolved" ||
    exchange.status === "completed" ||
    exchange.status === "cancelled"
  );
}

const labels = {
  next: ["Next lesson", "Ближайшее занятие", "Келесі сабақ"],
  pending: [
    "Confirm this lesson",
    "Нужно подтвердить занятие",
    "Сабақты растау қажет",
  ],
  today: ["Today", "Сегодня", "Бүгін"],
  tomorrow: ["Tomorrow", "Завтра", "Ертең"],
  moved: ["Review new times", "Посмотреть новое время", "Жаңа уақытты қарау"],
  missed: ["No-show verified", "Неявка подтверждена", "Келмегені расталды"],
  later: ["Other lessons", "Другие занятия", "Басқа сабақтар"],
} as const;

function sessionDate(
  value: string,
  language: string,
  relative: boolean,
  now: number,
) {
  const date = new Date(value);
  const local = toKazakhstanDateTimeInput(date);
  const day = local.slice(0, 10);
  const today = toKazakhstanDateTimeInput(new Date(now)).slice(0, 10);
  const tomorrow = toKazakhstanDateTimeInput(new Date(now + 86_400_000)).slice(
    0,
    10,
  );
  const index = language === "ru" ? 1 : language === "kk" ? 2 : 0;
  const calendar = new Intl.DateTimeFormat(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Almaty",
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  }).format(date);
  const name =
    relative && day === today
      ? labels.today[index]
      : relative && day === tomorrow
        ? labels.tomorrow[index]
        : calendar;
  return { day: name, clock: local.slice(11, 16) };
}

export function DemoSessions({
  initialScope: scope,
}: {
  initialScope: "upcoming" | "past";
}) {
  const { language, translate: t } = useLanguage();
  const params = useSearchParams();
  const returnLesson = params.get("focusLesson");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SessionResult | null>(null);
  const index = language === "ru" ? 1 : language === "kk" ? 2 : 0;
  const past = scope === "past";
  const listHref = "/demo?view=sessions";

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/demo/exchanges", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const resolved: { exchanges: DemoExchange[] } = await response.json();
        if (!controller.signal.aborted)
          setResult({ ...resolved, loadedAt: Date.now() });
      } catch {
        if (!controller.signal.aborted) setResult({ failed: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!result || !returnLesson) return;
    const target =
      document.getElementById("session-" + returnLesson) ??
      document.getElementById(past ? "sessions-past" : "sessions-upcoming");
    target?.focus();
  }, [result, returnLesson, past]);

  const now = result && "exchanges" in result ? result.loadedAt : 0;
  const exchanges = result && "exchanges" in result ? result.exchanges : [];
  const renegotiations = past
    ? []
    : exchanges.filter((e) => e.status === "proposed" && e.deadlineAt !== null);
  const sessions = exchanges
    .filter((e) =>
      [
        "scheduled",
        "in_progress",
        "disputed",
        "completed",
        "cancelled",
        "resolved",
      ].includes(e.status),
    )
    .flatMap((exchange) =>
      exchange.lessons.map((lesson) => ({ exchange, lesson })),
    )
    .filter(({ exchange, lesson }) => isPast(exchange, lesson) === past)
    .sort((a, b) =>
      past
        ? b.lesson.startsAt.localeCompare(a.lesson.startsAt)
        : a.lesson.startsAt.localeCompare(b.lesson.startsAt),
    );
  function needsConfirmation({ exchange, lesson }: (typeof sessions)[number]) {
    return (
      ["scheduled", "in_progress"].includes(exchange.status) &&
      lesson.role === "learn" &&
      lesson.status === "awaiting" &&
      (!exchange.deadlineAt || Date.parse(exchange.deadlineAt) > now)
    );
  }
  const upcoming = past
    ? sessions
    : [...sessions].sort(
        (a, b) => Number(needsConfirmation(b)) - Number(needsConfirmation(a)),
      );
  const featured = past
    ? undefined
    : (upcoming.find(needsConfirmation) ??
      upcoming.find(
        ({ exchange, lesson }) =>
          ["scheduled", "in_progress"].includes(exchange.status) &&
          lesson.status === "scheduled" &&
          Date.parse(lesson.startsAt) >= now,
      ) ??
      upcoming[0]);
  const others = upcoming.filter((item) => item !== featured);
  const featuredDate = featured
    ? sessionDate(featured.lesson.startsAt, language, true, now)
    : null;

  const roomUrl = ({ exchange, lesson }: (typeof sessions)[number]) =>
    demoSessionRoomHref(exchange.id, lesson.id, scope);
  const roleName = (lesson: DemoLesson) =>
    t(lesson.role === "teach" ? "demoSessionYouTeach" : "demoSessionYouLearn");
  const status = (item: (typeof sessions)[number]) =>
    item.exchange.dispute?.noShowLessonId === item.lesson.id
      ? labels.missed[index]
      : needsConfirmation(item)
        ? labels.pending[index]
        : t(demoSessionStatusKey(item.exchange, item.lesson));

  return (
    <section
      className={styles.schedule}
      aria-labelledby="demo-session-list-title"
    >
      <header className={styles.diaryHeader}>
        <h1 id="demo-session-list-title">{t("demoSessionListTitle")}</h1>
        <nav className={styles.switch} aria-label={t("demoSessionListFilter")}>
          <Link
            href={listHref}
            id="sessions-upcoming"
            aria-current={!past ? "page" : undefined}
          >
            {t("demoSessionUpcoming")}
          </Link>
          <Link
            href={listHref + "&scope=past"}
            id="sessions-past"
            aria-current={past ? "page" : undefined}
          >
            {t("demoSessionPast")}
          </Link>
        </nav>
      </header>
      {sessions.length > 0 && (
        <small className={styles.zone}>{t("demoProfileTimeZone")}</small>
      )}
      {!result && <p role="status">{t("demoSessionListLoading")}</p>}
      {result && "failed" in result && (
        <div role="alert">
          <p>{t("demoSessionListUnavailable")}</p>
          <button
            className={workspace.secondary}
            type="button"
            onClick={() => {
              setResult(null);
              setAttempt((current) => current + 1);
            }}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {result &&
        "exchanges" in result &&
        !sessions.length &&
        !renegotiations.length && (
          <p role="status" className={styles.emptyDiary}>
            {t(past ? "demoSessionEmptyPast" : "demoSessionEmptyUpcoming")}
          </p>
        )}
      {featured && featuredDate && (
        <article
          className={styles.featuredLesson}
          data-confirm={needsConfirmation(featured)}
        >
          <time
            className={styles.featuredTime}
            dateTime={featured.lesson.startsAt}
          >
            <CalendarDays size={18} aria-hidden="true" />
            <span>{featuredDate.day}</span>
            <strong>{featuredDate.clock}</strong>
          </time>
          <div>
            <p className={styles.eyebrow}>
              {needsConfirmation(featured)
                ? labels.pending[index]
                : featured.lesson.status === "scheduled" &&
                    featured.exchange.status !== "disputed"
                  ? labels.next[index]
                  : status(featured)}
            </p>
            <h2>{featured.lesson.skill}</h2>
            <div className={styles.lessonPerson}>
              <Avatar name={featured.exchange.partner} />
              <div>
                <strong>{featured.exchange.partner}</strong>
                <small>{roleName(featured.lesson)}</small>
              </div>
            </div>
          </div>
          <Link
            className={workspace.primary}
            id={"session-" + featured.lesson.id}
            href={roomUrl(featured)}
          >
            {t("demoSessionOpenRoom")}{" "}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </article>
      )}
      {others.length > 0 && (
        <section aria-label={labels.later[index]}>
          {featured && (
            <h2 className={styles.sectionHeading}>{labels.later[index]}</h2>
          )}
          <ul className={styles.lessonRows}>
            {others.map((item) => {
              const date = sessionDate(
                item.lesson.startsAt,
                language,
                !past,
                now,
              );
              return (
                <li key={item.lesson.id}>
                  <Link id={"session-" + item.lesson.id} href={roomUrl(item)}>
                    <Avatar name={item.exchange.partner} />
                    <span>
                      <strong>{item.lesson.skill}</strong>
                      <small>
                        {item.exchange.partner} · {roleName(item.lesson)}
                      </small>
                    </span>
                    <span>
                      <time
                        className={styles.rowTime}
                        dateTime={item.lesson.startsAt}
                      >
                        <span>{date.day}</span> <strong>{date.clock}</strong>
                      </time>
                      {(item.lesson.status !== "scheduled" ||
                        item.exchange.status === "disputed") && (
                        <small>{status(item)}</small>
                      )}
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {renegotiations.length > 0 && (
        <ul className={styles.lessonRows}>
          {renegotiations.map((exchange) => (
            <li key={exchange.id}>
              <Link href={demoSessionExchangeHref(exchange.id)}>
                <Avatar name={exchange.partner} />
                <span>
                  <strong>{exchange.partner}</strong>
                  <small>
                    {exchange.lessons.map((lesson) => lesson.skill).join(" · ")}
                  </small>
                </span>
                <span>{labels.moved[index]}</span>
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
