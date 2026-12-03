"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "@/app/prototype/prototype.module.css";
import { formatKazakhstanTime } from "@/domain/time";
import type { MessageKey } from "@/messages/en";
import { useLanguage } from "@/src/i18n/provider";
import accountStyles from "./account-sessions.module.css";
import sessionStyles from "./prototype-sessions.module.css";

type CompletionState =
  "scheduled" | "started" | "completed" | "cancelled" | "no_show";

type AccountSession = {
  id: string;
  task: string;
  startsAt: string | null;
  completionState: CompletionState;
};

const stateLabel = {
  scheduled: "prototypeStatusConfirmed",
  started: "accountSessionStarted",
  completed: "prototypeSessionCompleted",
  cancelled: "accountSessionCancelled",
  no_show: "accountSessionNoShow",
} as const satisfies Record<CompletionState, MessageKey>;

const isUpcoming = (session: AccountSession) =>
  session.completionState === "scheduled" ||
  session.completionState === "started";

type SessionsResult =
  | { status: "loading" | "error" }
  | { status: "ready"; sessions: AccountSession[] };

export function AccountSessions({ onExplore }: { onExplore?: () => void }) {
  const { language, translate: t } = useLanguage();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SessionsResult>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    async function loadSessions() {
      try {
        const response = await fetch("/api/account/sessions", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Could not load sessions");
        const { sessions } = (await response.json()) as {
          sessions: AccountSession[];
        };
        if (!controller.signal.aborted) {
          setResult({ status: "ready", sessions });
        }
      } catch {
        if (!controller.signal.aborted) setResult({ status: "error" });
      }
    }

    void loadSessions();
    function refreshWhenVisible() {
      if (document.visibilityState === "visible")
        setAttempt((current) => current + 1);
    }
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      controller.abort();
    };
  }, [attempt]);

  const sessions = result.status === "ready" ? result.sessions : [];
  const showUpcoming = tab === "upcoming";
  const visibleSessions = sessions.filter(
    (session) => isUpcoming(session) === showUpcoming,
  );

  return (
    <section className={styles.listScreen} aria-labelledby={headingId}>
      <div className={styles.screenHeading}>
        <div>
          <h1 id={headingId} ref={heading} tabIndex={-1}>
            {t("prototypeNavSessions")}
          </h1>
        </div>
      </div>

      {result.status === "loading" && (
        <p className={styles.emptyState} role="status">
          {t("loading")}
        </p>
      )}

      {result.status === "error" && (
        <div className={styles.emptyState}>
          <p role="alert">{t("accountSessionsLoadError")}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => {
              heading.current?.focus();
              setResult({ status: "loading" });
              setAttempt((current) => current + 1);
            }}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}

      {result.status === "ready" && (
        <>
          <div className={`${sessionStyles.sessionTabs} ${accountStyles.tabs}`}>
            <button
              className={showUpcoming ? sessionStyles.sessionTabActive : ""}
              type="button"
              aria-pressed={showUpcoming}
              onClick={() => setTab("upcoming")}
            >
              {t("prototypeUpcomingTab")}
            </button>
            <button
              className={!showUpcoming ? sessionStyles.sessionTabActive : ""}
              type="button"
              aria-pressed={!showUpcoming}
              onClick={() => setTab("past")}
            >
              {t("prototypePastTab")}
            </button>
          </div>
          {visibleSessions.length ? (
            <ul className={accountStyles.sessions} role="list">
              {visibleSessions.map((session) => (
                <li key={session.id} className={accountStyles.session}>
                  <h2>{session.task}</h2>
                  <p
                    className={accountStyles.state}
                    data-state={session.completionState}
                  >
                    {t(stateLabel[session.completionState])}
                  </p>
                  <p className={accountStyles.time}>
                    {session.startsAt ? (
                      <time dateTime={session.startsAt}>
                        {formatKazakhstanTime(
                          new Date(session.startsAt),
                          language,
                        )}
                      </time>
                    ) : (
                      t(
                        showUpcoming
                          ? "sessionTimePending"
                          : "accountSessionTimeUnavailable",
                      )
                    )}
                  </p>
                  {showUpcoming && (
                    <p className={accountStyles.advisory}>
                      {t("accountSessionLinkNote")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.emptyState}>
              <h2>
                {t(
                  showUpcoming
                    ? "accountSessionsNoUpcoming"
                    : "accountSessionsNoPast",
                )}
              </h2>
              {showUpcoming && sessions.length === 0 && (
                <>
                  <p>{t("prototypeNoSessionsText")}</p>
                  {onExplore && (
                    <button
                      type="button"
                      className={styles.primaryButton}
                      onClick={onExplore}
                    >
                      {t("prototypeNoSessionsAction")}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
