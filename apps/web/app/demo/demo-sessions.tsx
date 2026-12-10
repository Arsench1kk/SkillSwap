"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import { formatKazakhstanTime } from "@/src/domain/time";
import { useLanguage } from "@/src/i18n/provider";
import styles from "./demo-sessions.module.css";
import workspace from "./demo-workspace.module.css";

type DemoLesson = DemoExchange["lessons"][number];
type SessionResult = { exchanges: DemoExchange[] } | { failed: true };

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

export function demoSessionRoomHref(exchangeId: string, lessonId: string) {
  return `/demo?view=room&exchange=${encodeURIComponent(exchangeId)}&lesson=${encodeURIComponent(lessonId)}`;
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

export function DemoSessions({
  initialScope,
}: {
  initialScope: "upcoming" | "past";
}) {
  const { language, translate: t } = useLanguage();
  const [scope, setScope] = useState<"upcoming" | "past">(initialScope);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SessionResult | null>(null);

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
        if (!controller.signal.aborted) setResult(resolved);
      } catch {
        if (!controller.signal.aborted) setResult({ failed: true });
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt]);

  const sessions =
    result && "exchanges" in result
      ? result.exchanges
          .filter((exchange) =>
            [
              "scheduled",
              "in_progress",
              "disputed",
              "completed",
              "cancelled",
              "resolved",
            ].includes(exchange.status),
          )
          .flatMap((exchange) =>
            exchange.lessons.map((lesson) => ({ exchange, lesson })),
          )
          .filter(
            ({ exchange, lesson }) =>
              isPast(exchange, lesson) === (scope === "past"),
          )
          .sort((a, b) =>
            scope === "upcoming"
              ? a.lesson.startsAt.localeCompare(b.lesson.startsAt)
              : b.lesson.startsAt.localeCompare(a.lesson.startsAt),
          )
      : [];

  const dayLabel = new Intl.DateTimeFormat(language, {
    timeZone: "Asia/Almaty",
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className={styles.flow}>
      <section
        className={workspace.lead}
        aria-labelledby="demo-session-list-title"
      >
        <h1 id="demo-session-list-title">{t("demoSessionListTitle")}</h1>
        <p>{t("demoSessionListIntro")}</p>
      </section>

      <section
        className={workspace.panel}
        aria-labelledby="demo-session-list-heading"
      >
        <div className={styles.row}>
          <h2 id="demo-session-list-heading">{t("demoSessionListHeading")}</h2>
          <div
            className={styles.actions}
            role="group"
            aria-label={t("demoSessionListFilter")}
          >
            <button
              className={workspace.secondary}
              type="button"
              aria-pressed={scope === "upcoming"}
              onClick={() => setScope("upcoming")}
            >
              {t("demoSessionUpcoming")}
            </button>
            <button
              className={workspace.secondary}
              type="button"
              aria-pressed={scope === "past"}
              onClick={() => setScope("past")}
            >
              {t("demoSessionPast")}
            </button>
          </div>
        </div>

        {result === null && <p role="status">{t("demoSessionListLoading")}</p>}

        {result && "failed" in result && (
          <>
            <p role="alert">{t("demoSessionListUnavailable")}</p>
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
          </>
        )}

        {result && "exchanges" in result && sessions.length === 0 && (
          <p role="status" className={styles.meta}>
            {t(
              scope === "upcoming"
                ? "demoSessionEmptyUpcoming"
                : "demoSessionEmptyPast",
            )}
          </p>
        )}

        {sessions.length > 0 && (
          <ul className={styles.list}>
            {sessions.map(({ exchange, lesson }, index) => {
              const statusLabel = demoSessionStatusKey(exchange, lesson);
              const day = dayLabel.format(new Date(lesson.startsAt));
              const previous = sessions[index - 1];
              return (
                <li key={lesson.id}>
                  {(!previous ||
                    dayLabel.format(new Date(previous.lesson.startsAt)) !==
                      day) && <h3 className={styles.agendaDay}>{day}</h3>}
                  <div className={styles.session}>
                    <div className={styles.compact}>
                      <h4>{lesson.skill}</h4>
                      <p>
                        {t(
                          lesson.role === "teach"
                            ? "demoSessionYouTeach"
                            : "demoSessionYouLearn",
                        )}
                        {" · "}
                        {exchange.partner}
                      </p>
                      <time className={styles.meta} dateTime={lesson.startsAt}>
                        {formatKazakhstanTime(
                          new Date(lesson.startsAt),
                          language,
                        )}
                      </time>
                    </div>
                    <div className={styles.sessionActions}>
                      <span
                        className={styles.status}
                        data-tone={
                          statusLabel === "demoSessionOnHold"
                            ? "warning"
                            : lesson.status === "confirmed"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {t(statusLabel)}
                      </span>
                      <Link
                        className={workspace.secondary}
                        href={demoSessionRoomHref(exchange.id, lesson.id)}
                        aria-label={`${t(scope === "upcoming" ? "demoSessionOpenRoom" : "demoSessionViewSession")} · ${lesson.skill}`}
                      >
                        {t(
                          scope === "upcoming"
                            ? "demoSessionOpenRoom"
                            : "demoSessionViewSession",
                        )}
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
