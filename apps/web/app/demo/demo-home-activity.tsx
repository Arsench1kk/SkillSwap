"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import { useLanguage } from "@/src/i18n/provider";
import { formatKazakhstanTime } from "@/src/domain/time";
import { demoSessionRoomHref } from "./demo-sessions";
import styles from "./demo-workspace.module.css";

export function DemoHomeActivity() {
  const { language, translate: t } = useLanguage();
  const [state, setState] = useState<DemoExchange[] | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/demo/exchanges", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const result: { exchanges: DemoExchange[] } = await response.json();
        if (!controller.signal.aborted) setState(result.exchanges);
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  if (state === null) return <p role="status">{t("demoSessionListLoading")}</p>;
  if (state === "error") {
    return (
      <section className={styles.panel}>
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

  const confirmed = state.flatMap((exchange) =>
    exchange.lessons.filter(({ status }) => status === "confirmed"),
  );
  const active = state.filter(({ status }) =>
    ["scheduled", "in_progress", "proposed", "disputed"].includes(status),
  );
  const next = state
    .filter(({ status }) => status === "scheduled" || status === "in_progress")
    .flatMap((exchange) =>
      exchange.lessons
        .filter(({ status }) => status !== "confirmed")
        .map((lesson) => ({ exchange, lesson })),
    )
    .sort((a, b) => a.lesson.startsAt.localeCompare(b.lesson.startsAt))[0];
  const learned = [
    ...new Set(
      confirmed
        .filter(({ role }) => role === "learn")
        .map(({ skill }) => skill),
    ),
  ];

  return (
    <div className={styles.homeGrid}>
      <section className={styles.panel} aria-labelledby="demo-home-next">
        <h2 id="demo-home-next">{t("demoHomeNextSession")}</h2>
        {next ? (
          <>
            <p>
              <strong>{next.lesson.skill}</strong> · {next.exchange.partner}
            </p>
            <time dateTime={next.lesson.startsAt}>
              {formatKazakhstanTime(new Date(next.lesson.startsAt), language)}
            </time>
            <Link
              className={styles.secondary}
              href={demoSessionRoomHref(next.exchange.id, next.lesson.id)}
            >
              {t("demoSessionRoomTitle")}
            </Link>
          </>
        ) : (
          <p>{t("demoHomeNoSession")}</p>
        )}
        {active.length > 0 && (
          <Link className={styles.secondary} href="/demo?view=exchanges">
            {t("demoHomeActive")} · {active.length}
          </Link>
        )}
      </section>
      <section className={styles.panel} aria-labelledby="demo-home-progress">
        <h2 id="demo-home-progress">{t("demoHomeProgress")}</h2>
        {confirmed.length ? (
          <>
            <dl className={styles.commitments}>
              <div>
                <dt>{t("demoHomeLearned")}</dt>
                <dd>
                  {confirmed.filter(({ role }) => role === "learn").length}
                </dd>
              </div>
              <div>
                <dt>{t("demoHomeTaught")}</dt>
                <dd>
                  {confirmed.filter(({ role }) => role === "teach").length}
                </dd>
              </div>
            </dl>
            {learned.length > 0 && <p>{learned.join(" · ")}</p>}
            <Link
              className={styles.secondary}
              href="/demo?view=sessions&scope=past"
            >
              {t("demoSessionPast")}
            </Link>
          </>
        ) : (
          <p>{t("demoHomeNoProgress")}</p>
        )}
      </section>
    </div>
  );
}
