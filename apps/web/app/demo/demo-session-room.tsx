"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import { useLanguage } from "@/src/i18n/provider";
import { DemoRoomWorkspace } from "./demo-room-workspace";
import room from "./demo-room-workspace.module.css";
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
  livePlan,
  liveBoard,
  liveNext,
  exchangeId,
  lessonId,
}: {
  liveAi: boolean;
  livePlan: boolean;
  liveBoard: boolean;
  liveNext: boolean;
  exchangeId: string;
  lessonId: string;
}) {
  return (
    <SessionRoom
      key={`${exchangeId}/${lessonId}`}
      liveAi={liveAi}
      livePlan={livePlan}
      liveBoard={liveBoard}
      liveNext={liveNext}
      exchangeId={exchangeId}
      lessonId={lessonId}
    />
  );
}

function SessionRoom({
  liveAi,
  livePlan,
  liveBoard,
  liveNext,
  exchangeId,
  lessonId,
}: {
  liveAi: boolean;
  livePlan: boolean;
  liveBoard: boolean;
  liveNext: boolean;
  exchangeId: string;
  lessonId: string;
}) {
  const { translate: t } = useLanguage();
  const [result, setResult] = useState<LoadResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<
    "delivered" | "confirmed" | "disputed" | null
  >(null);
  const [error, setError] = useState<"changed" | "unavailable" | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  const mutationEpoch = useRef(0);
  const endpoint = `/api/demo/exchanges/${encodeURIComponent(exchangeId)}`;
  const exchange = result && "exchange" in result ? result.exchange : null;
  const lesson = exchange?.lessons.find(
    (candidate) => candidate.id === lessonId,
  );
  const canReport =
    exchange?.status === "scheduled" || exchange?.status === "in_progress";

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function load(background = false) {
      if (loading || inFlight.current) return;
      loading = true;
      const epoch = mutationEpoch.current;
      const relevant = () =>
        !controller.signal.aborted && mutationEpoch.current === epoch;
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (
            relevant() &&
            (!background || response.status === 403 || response.status === 404)
          ) {
            setResult({
              error:
                response.status === 403 || response.status === 404
                  ? "forbidden"
                  : "unavailable",
            });
          }
          return;
        }
        const loaded = (await response.json()) as { exchange: DemoExchange };
        if (relevant()) setResult(loaded);
      } catch {
        if (relevant() && !background) setResult({ error: "unavailable" });
      } finally {
        loading = false;
      }
    }
    void load();
    function syncVisibleRoom() {
      if (!document.hidden) void load(true);
    }
    const timer = window.setInterval(syncVisibleRoom, 1200);
    document.addEventListener("visibilitychange", syncVisibleRoom);
    window.addEventListener("focus", syncVisibleRoom);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", syncVisibleRoom);
      window.removeEventListener("focus", syncVisibleRoom);
    };
  }, [attempt, endpoint]);

  useEffect(() => () => inFlight.current?.abort(), []);

  function refresh() {
    if (!exchange) setResult(null);
    setNotice(null);
    setError(null);
    setAttempt((current) => current + 1);
  }

  async function send(action: RoomAction) {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    mutationEpoch.current += 1;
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
  if (!exchange || !lesson) {
    const unavailable =
      result && ("exchange" in result || result.error === "forbidden");
    return (
      <div className={room.layout}>
        <Link href="/demo?view=sessions" className={room.textLink}>
          {t("demoSessionBackList")}
        </Link>
        <section
          className={workspace.lead}
          aria-labelledby="demo-session-room-title"
        >
          <h1 id="demo-session-room-title">{t("demoSessionRoomTitle")}</h1>
          {result === null ? (
            <p role="status">{t("demoSessionRoomLoading")}</p>
          ) : (
            <p role="alert">
              {t(
                unavailable
                  ? "demoSessionRoomUnavailable"
                  : "demoSessionConnection",
              )}
            </p>
          )}
          {result !== null && !unavailable && (
            <button
              type="button"
              className={workspace.secondary}
              onClick={refresh}
            >
              {t("prototypeRetry")}
            </button>
          )}
        </section>
      </div>
    );
  }

  return (
    <DemoRoomWorkspace
      exchange={exchange}
      lesson={lesson}
      liveAi={liveAi}
      livePlan={livePlan}
      liveBoard={liveBoard}
      liveNext={liveNext}
      onRefresh={refresh}
      primary={
        lessonAction ? (
          <button
            className={workspace.primary}
            type="button"
            disabled={sending}
            onClick={() => void send({ action: lessonAction, lessonId })}
          >
            {t(actionLabels[lessonAction])}
          </button>
        ) : undefined
      }
      feedback={
        <div className={room.feedback}>
          {exchange.status === "disputed" && (
            <p role="status">{t("demoSessionGuaranteeHeld")}</p>
          )}
          {canReport &&
            lesson.role === "learn" &&
            lesson.status === "scheduled" && (
              <p>{t("demoSessionWaitingTeacher")}</p>
            )}
          {canReport &&
            lesson.role === "teach" &&
            lesson.status === "awaiting" && (
              <p>{t("demoSessionWaitingLearner")}</p>
            )}
          {sending && <p role="status">{t("demoSessionSaving")}</p>}
          {notice && (
            <p
              role="status"
              data-confirmed={notice === "confirmed" ? "" : undefined}
            >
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
            <p role="alert">
              {t(
                error === "changed"
                  ? "demoSessionActionChanged"
                  : "demoSessionActionError",
              )}
            </p>
          )}
        </div>
      }
      report={
        canReport && (
          <details className={room.report}>
            <summary>{t("demoSessionReport")}</summary>
            <form onSubmit={report}>
              <p>{t("demoSessionReportEffect")}</p>
              <label htmlFor="demo-session-report-reason">
                {t("demoSessionReportReason")}
                <textarea
                  id="demo-session-report-reason"
                  value={reason}
                  rows={4}
                  maxLength={280}
                  onChange={(event) => setReason(event.currentTarget.value)}
                  disabled={sending}
                  required
                  minLength={5}
                />
              </label>
              <button
                className={workspace.secondary}
                type="submit"
                disabled={sending || reason.trim().length < 5}
              >
                {t("demoSessionSendReport")}
              </button>
            </form>
          </details>
        )
      }
    />
  );
}
