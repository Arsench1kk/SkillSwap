"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import { formatKazakhstanTime } from "@/src/domain/time";
import { useLanguage } from "@/src/i18n/provider";
import { demoSessionExchangeHref, demoSessionStatusKey } from "./demo-sessions";
import { DemoLearning } from "./demo-learning";
import styles from "./demo-sessions.module.css";
import workspace from "./demo-workspace.module.css";

type LessonAction = "start" | "teach_complete" | "confirm";
type RoomAction =
  | { action: LessonAction; lessonId: string }
  | { action: "dispute"; reason: string };
type LoadResult =
  { exchange: DemoExchange } | { error: "unavailable" | "forbidden" };

const actionLabels = {
  start: "demoSessionStart",
  teach_complete: "demoSessionMarkDelivered",
  confirm: "demoSessionConfirm",
} as const;

function nextLessonAction(
  exchange: DemoExchange,
  lesson: DemoExchange["lessons"][number],
): LessonAction | null {
  if (exchange.status !== "scheduled" && exchange.status !== "in_progress")
    return null;
  if (lesson.role === "teach" && lesson.status === "scheduled") return "start";
  if (lesson.role === "teach" && lesson.status === "started")
    return "teach_complete";
  if (lesson.role === "learn" && lesson.status === "awaiting") return "confirm";
  return null;
}

export function DemoSessionRoom({
  liveAi,
  exchangeId,
  lessonId,
}: {
  liveAi: boolean;
  exchangeId: string;
  lessonId: string;
}) {
  return (
    <SessionRoom
      key={`${exchangeId}/${lessonId}`}
      liveAi={liveAi}
      exchangeId={exchangeId}
      lessonId={lessonId}
    />
  );
}

function SessionRoom({
  liveAi,
  exchangeId,
  lessonId,
}: {
  liveAi: boolean;
  exchangeId: string;
  lessonId: string;
}) {
  const { language, translate: t } = useLanguage();
  const [result, setResult] = useState<LoadResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<
    "delivered" | "confirmed" | "disputed" | null
  >(null);
  const [error, setError] = useState<"changed" | "unavailable" | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  const endpoint = `/api/demo/exchanges/${encodeURIComponent(exchangeId)}`;
  const exchange = result && "exchange" in result ? result.exchange : null;
  const lesson = exchange?.lessons.find(
    (candidate) => candidate.id === lessonId,
  );
  const canReport =
    exchange?.status === "scheduled" || exchange?.status === "in_progress";

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (!controller.signal.aborted) {
            setResult({
              error:
                response.status === 403 || response.status === 404
                  ? "forbidden"
                  : "unavailable",
            });
          }
          return;
        }
        const loaded: { exchange: DemoExchange } = await response.json();
        if (!controller.signal.aborted) setResult(loaded);
      } catch {
        if (!controller.signal.aborted) setResult({ error: "unavailable" });
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt, endpoint]);

  useEffect(() => () => inFlight.current?.abort(), []);

  function refresh() {
    setResult(null);
    setNotice(null);
    setError(null);
    setAttempt((current) => current + 1);
  }

  async function send(action: RoomAction) {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setSending(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      if (!response.ok) {
        if (!controller.signal.aborted) {
          setError(
            response.status === 409 || response.status === 403
              ? "changed"
              : "unavailable",
          );
        }
        return;
      }
      const updated: { exchange: DemoExchange } = await response.json();
      if (!controller.signal.aborted) {
        setResult(updated);
        if (action.action === "teach_complete") setNotice("delivered");
        if (action.action === "confirm") setNotice("confirmed");
        if (action.action === "dispute") {
          setReason("");
          setNotice("disputed");
        }
      }
    } catch {
      if (!controller.signal.aborted) setError("unavailable");
    } finally {
      inFlight.current = null;
      if (!controller.signal.aborted) setSending(false);
    }
  }

  function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim() && canReport) {
      void send({ action: "dispute", reason: reason.trim() });
    }
  }

  const lessonAction =
    exchange && lesson ? nextLessonAction(exchange, lesson) : null;
  const disputed = exchange?.status === "disputed";

  return (
    <div className={styles.flow}>
      <section
        className={`${workspace.lead} ${styles.roomLead}`}
        aria-labelledby="demo-session-room-title"
      >
        <div className={styles.actions}>
          <Link className={styles.link} href="/demo?view=sessions">
            {t("demoSessionBackList")}
          </Link>
          {exchange && (
            <Link
              className={styles.link}
              href={demoSessionExchangeHref(exchange.id)}
            >
              {t("demoSessionOpenExchange")}
            </Link>
          )}
          {exchange && (
            <Link
              className={styles.link}
              href={`/demo?${new URLSearchParams({ view: "messages", exchange: exchange.id })}`}
            >
              {t("demoMessageTitle")}
            </Link>
          )}
        </div>
        <p className={styles.mode}>{t("demoSessionSimulation")}</p>
        <h1 id="demo-session-room-title">
          {lesson?.skill ?? t("demoSessionRoomTitle")}
        </h1>
        <p>{t("demoSessionRoomIntro")}</p>
      </section>

      {result === null && (
        <div className={workspace.panel} role="status">
          {t("demoSessionRoomLoading")}
        </div>
      )}

      {result && "error" in result && (
        <section className={workspace.panel}>
          <p role="alert">
            {t(
              result.error === "forbidden"
                ? "demoSessionRoomUnavailable"
                : "demoSessionConnection",
            )}
          </p>
          {result.error === "unavailable" && (
            <button
              type="button"
              className={workspace.secondary}
              onClick={refresh}
            >
              {t("prototypeRetry")}
            </button>
          )}
        </section>
      )}

      {exchange && !lesson && (
        <section className={workspace.panel}>
          <p role="alert">{t("demoSessionRoomUnavailable")}</p>
        </section>
      )}

      {exchange && lesson?.status === "confirmed" && (
        <div className={styles.actions}>
          <Link
            className={workspace.secondary}
            href={`/demo?view=feedback&exchange=${exchange.id}&lesson=${lesson.id}`}
          >
            {t("demoRoomFeedback")}
          </Link>
          <Link
            className={workspace.secondary}
            href="/demo?view=wallet#demo-wallet-activity"
          >
            {t("demoLearningWallet")}
          </Link>
        </div>
      )}

      {exchange && lesson && (
        <>
          <section
            className={workspace.panel}
            aria-labelledby="demo-session-details"
          >
            <div className={styles.row}>
              <h2 id="demo-session-details">{t("demoSessionDetails")}</h2>
              <span
                className={styles.status}
                data-tone={
                  disputed
                    ? "warning"
                    : lesson.status === "confirmed"
                      ? "success"
                      : "neutral"
                }
              >
                {t(demoSessionStatusKey(exchange, lesson))}
              </span>
            </div>
            <dl className={styles.facts}>
              <div>
                <dt>{t("demoSessionYourRole")}</dt>
                <dd>
                  {t(
                    lesson.role === "teach"
                      ? "demoSessionYouTeach"
                      : "demoSessionYouLearn",
                  )}
                </dd>
              </div>
              <div>
                <dt>{t("demoSessionPartner")}</dt>
                <dd>{exchange.partner}</dd>
              </div>
              <div>
                <dt>{t("demoSessionStartsAt")}</dt>
                <dd>
                  <time dateTime={lesson.startsAt}>
                    {formatKazakhstanTime(new Date(lesson.startsAt), language)}
                  </time>
                </dd>
              </div>
            </dl>

            <div className={styles.lessonGoal}>
              <h3>{t("demoLearningOutcome")}</h3>
              <p>{exchange.goal}</p>
            </div>
            <p className={styles.meta}>{t("demoSessionDuration")}</p>

            {disputed && (
              <p role="status" className={styles.hold}>
                {t("demoSessionGuaranteeHeld")}
              </p>
            )}

            {canReport &&
              lesson.role === "learn" &&
              lesson.status === "scheduled" && (
                <p className={styles.meta}>{t("demoSessionWaitingTeacher")}</p>
              )}
            {canReport &&
              lesson.role === "teach" &&
              lesson.status === "awaiting" && (
                <p className={styles.meta}>{t("demoSessionWaitingLearner")}</p>
              )}

            <div className={styles.actions}>
              {lessonAction && (
                <button
                  className={`${workspace.primary} ${styles.action}`}
                  type="button"
                  disabled={sending}
                  onClick={() => void send({ action: lessonAction, lessonId })}
                >
                  {t(actionLabels[lessonAction])}
                </button>
              )}
              {canReport && !lessonAction && (
                <button
                  className={workspace.secondary}
                  type="button"
                  disabled={sending}
                  onClick={refresh}
                >
                  {t("demoSessionRefresh")}
                </button>
              )}
            </div>

            {sending && <p role="status">{t("demoSessionSaving")}</p>}
            {notice && (
              <p role="status">
                {t(
                  notice === "delivered"
                    ? "demoSessionDeliverySaved"
                    : notice === "confirmed"
                      ? "demoSessionConfirmationSaved"
                      : "demoSessionReportSaved",
                )}
              </p>
            )}
            {error && (
              <>
                <p role="alert" className={styles.error}>
                  {t(
                    error === "changed"
                      ? "demoSessionActionChanged"
                      : "demoSessionActionError",
                  )}
                </p>
                <button
                  className={workspace.secondary}
                  type="button"
                  onClick={refresh}
                >
                  {t("demoSessionRefresh")}
                </button>
              </>
            )}
          </section>

          {lesson.role === "learn" && lesson.status === "confirmed" && (
            <DemoLearning
              key="next"
              configured={liveAi}
              context={{ kind: "next", exchange: exchangeId, lesson: lessonId }}
            />
          )}
          {(lesson.status === "confirmed" ||
            (canReport &&
              ["scheduled", "started", "awaiting"].includes(
                lesson.status,
              ))) && (
            <DemoLearning
              key="plan"
              configured={liveAi}
              readOnly={lesson.status === "confirmed"}
              context={{
                kind: "plan",
                exchange: exchangeId,
                lesson: lessonId,
              }}
            />
          )}

          {canReport && (
            <details className={`${workspace.panel} ${styles.report}`}>
              <summary>{t("demoSessionReport")}</summary>
              <form className={styles.flow} onSubmit={report}>
                <p>{t("demoSessionReportEffect")}</p>
                <label
                  className={styles.field}
                  htmlFor="demo-session-report-reason"
                >
                  {t("demoSessionReportReason")}
                  <textarea
                    id="demo-session-report-reason"
                    value={reason}
                    onChange={(event) => setReason(event.currentTarget.value)}
                    disabled={sending}
                    required
                  />
                </label>
                <button
                  className={workspace.secondary}
                  type="submit"
                  disabled={sending || reason.trim().length === 0}
                >
                  {t("demoSessionSendReport")}
                </button>
              </form>
            </details>
          )}
        </>
      )}
    </div>
  );
}
