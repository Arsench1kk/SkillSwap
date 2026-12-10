"use client";

import { Avatar, PearlButton } from "@/components/pearl/primitives";
import { ArrowLeft, Clock3 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import { formatKazakhstanTime } from "@/src/domain/time";
import { useLanguage } from "@/src/i18n/provider";
import {
  demoSessionExchangeHref,
  demoSessionScopeQuery,
  demoSessionStatusKey,
} from "./demo-sessions";
import { DemoLearning } from "./demo-learning";
import styles from "./demo-session-room.module.css";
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
  const index = language === "ru" ? 1 : language === "kk" ? 2 : 0;
  const params = useSearchParams();
  const scope = params.get("scope");
  const returnHref =
    "/demo?view=sessions" +
    (scope === "past" ? "&scope=past" : "") +
    (scope === "past" || scope === "upcoming"
      ? "&focusLesson=" + encodeURIComponent(lessonId)
      : "");
  const [feedback, setFeedback] = useState<
    { canReview: boolean; feedback: unknown } | "error"
  >();
  const [feedbackAttempt, retryFeedback] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const step = useRef<HTMLElement>(null);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reason, setReason] = useState("");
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

    void load().finally(() => {
      if (!controller.signal.aborted) setRefreshing(false);
    });
    return () => controller.abort();
  }, [attempt, endpoint]);

  useEffect(() => () => inFlight.current?.abort(), []);

  useEffect(() => {
    if (lesson?.status !== "confirmed") return;
    const controller = new AbortController();
    const query = new URLSearchParams({
      exchange: exchangeId,
      lesson: lessonId,
    });
    void fetch("/api/demo/feedback?" + query, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = (await response.json()) as {
          canReview: boolean;
          feedback: unknown;
        };
        if (!controller.signal.aborted) setFeedback(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeedback("error");
      });
    return () => controller.abort();
  }, [exchangeId, lessonId, lesson?.status, feedbackAttempt, attempt]);

  function refresh() {
    setRefreshing(true);
    setError(null);
    setAttempt((current) => current + 1);
  }

  async function send(action: RoomAction) {
    if (inFlight.current || refreshing || error) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setSending(true);
    setError(null);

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
        if (action.action === "dispute") setReason("");
        requestAnimationFrame(() =>
          step.current?.focus({ preventScroll: true }),
        );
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
  const unavailable = result && "error" in result ? result.error : null;
  const disputed = exchange?.status === "disputed";
  const missed = exchange?.dispute?.noShowLessonId === lessonId;
  const waiting = canReport && lesson && !lessonAction;
  const complete = lesson?.status === "confirmed";
  const showPlan = Boolean(
    complete ||
    (canReport &&
      lesson &&
      ["scheduled", "started", "awaiting"].includes(lesson.status)),
  );
  const distinctGoal = Boolean(
    exchange?.goal.trim() &&
    lesson &&
    exchange.goal.trim().toLocaleLowerCase(language) !==
      lesson.skill.trim().toLocaleLowerCase(language),
  );
  const secondPending =
    complete &&
    canReport &&
    exchange?.kind === "SWAP" &&
    exchange.lessons.some((item) => item.status !== "confirmed");
  let money: string | undefined;
  if (lessonAction === "confirm" && exchange) {
    if (exchange.kind === "LESSON" && exchange.held === exchange.cost)
      money = [
        "Confirming pays your teacher " + exchange.cost + " reserved SC.",
        "После подтверждения преподаватель получит " +
          exchange.cost +
          " SC из резерва.",
        "Растаған соң оқытушы резервтен " + exchange.cost + " SC алады.",
      ][index];
    if (exchange.kind === "SWAP" && exchange.held > 0) {
      money =
        exchange.lessons.every(
          (item) => item.id === lessonId || item.status === "confirmed",
        ) && exchange.partnerHeld === exchange.held
          ? [
              "Confirming returns " +
                exchange.held +
                " SC to each participant.",
              "После подтверждения каждому вернётся гарантия " +
                exchange.held +
                " SC.",
              "Растаған соң әр қатысушыға " +
                exchange.held +
                " SC қайтарылады.",
            ][index]
          : exchange.lessons.some(
                (item) => item.id !== lessonId && item.status !== "confirmed",
              )
            ? [
                "Both guarantees stay reserved until the other lesson is confirmed.",
                "Гарантии останутся в резерве до подтверждения второго занятия.",
                "Екінші сабақ расталғанша кепілдіктер резервте қалады.",
              ][index]
            : undefined;
    }
  }
  const feedbackHref =
    "/demo?view=feedback&" +
    new URLSearchParams({ exchange: exchangeId, lesson: lessonId }) +
    demoSessionScopeQuery(scope);
  const feedbackAvailable =
    feedback &&
    feedback !== "error" &&
    (feedback.canReview || Boolean(feedback.feedback));
  return (
    <article className={styles.room} aria-labelledby="demo-session-room-title">
      <nav className={styles.nav}>
        <Link href={returnHref}>
          <ArrowLeft size={17} aria-hidden="true" />
          {t("demoSessionBackList")}
        </Link>
        {exchange && lesson && (
          <Link href={demoSessionExchangeHref(exchange.id)}>
            {t("demoSessionOpenExchange")}
          </Link>
        )}
      </nav>
      {(!exchange || !lesson) && (
        <h1 id="demo-session-room-title">{t("demoSessionRoomTitle")}</h1>
      )}
      {!result && <p role="status">{t("demoSessionRoomLoading")}</p>}
      {(unavailable === "forbidden" || (exchange && !lesson)) && (
        <p role="alert">{t("demoSessionRoomUnavailable")}</p>
      )}
      {unavailable === "unavailable" && (
        <div role="alert">
          <p>{t("demoSessionConnection")}</p>
          <button
            type="button"
            className={workspace.secondary}
            onClick={refresh}
            disabled={refreshing}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {exchange && lesson && (
        <>
          <header className={styles.title}>
            <div>
              <p className={styles.phase}>
                {missed
                  ? [
                      "No-show verified",
                      "Неявка подтверждена",
                      "Келмегені расталды",
                    ][index]
                  : t(demoSessionStatusKey(exchange, lesson))}
              </p>
              <h1 id="demo-session-room-title">{lesson.skill}</h1>
              <div className={styles.person}>
                <Avatar name={exchange.partner} />
                <div>
                  <strong>{exchange.partner}</strong>
                  <small>
                    {t(
                      lesson.role === "teach"
                        ? "demoSessionYouTeach"
                        : "demoSessionYouLearn",
                    )}
                  </small>
                </div>
              </div>
            </div>
            <div className={styles.time}>
              <Clock3 size={20} aria-hidden="true" />
              <div>
                <time dateTime={lesson.startsAt}>
                  {formatKazakhstanTime(new Date(lesson.startsAt), language)}
                </time>
                {!showPlan && <small>{t("demoSessionDuration")}</small>}
              </div>
            </div>
          </header>
          <div className={styles.columns}>
            <div className={styles.lessonContent}>
              {distinctGoal && (
                <section className={styles.goal}>
                  <h2>{t("demoMatchGoal")}</h2>
                  <p>{exchange.goal}</p>
                </section>
              )}
              <div className={styles.learning}>
                {showPlan && (
                  <DemoLearning
                    key="plan"
                    configured={liveAi}
                    readOnly={complete}
                    rememberRoomPlanFor={lesson.role}
                    context={{
                      kind: "plan",
                      exchange: exchangeId,
                      lesson: lessonId,
                    }}
                  />
                )}
                {complete && lesson.role === "learn" && (
                  <DemoLearning
                    key="next"
                    configured={liveAi}
                    context={{
                      kind: "next",
                      exchange: exchangeId,
                      lesson: lessonId,
                    }}
                  />
                )}
              </div>
            </div>
            <section
              ref={step}
              tabIndex={-1}
              className={styles.step}
              aria-label={t("demoSessionDetails")}
              aria-busy={sending || refreshing}
            >
              {money && <p className={styles.effect}>{money}</p>}
              {lessonAction && !error && (
                <PearlButton
                  busy={sending || refreshing}
                  onClick={() => void send({ action: lessonAction, lessonId })}
                >
                  {t(actionLabels[lessonAction])}
                </PearlButton>
              )}
              {waiting && (
                <p>
                  {lesson.status === "scheduled"
                    ? t("demoSessionWaitingTeacher")
                    : lesson.status === "awaiting"
                      ? t("demoSessionWaitingLearner")
                      : [
                          "Your teacher will mark the lesson as delivered.",
                          "Преподаватель отметит, что занятие прошло.",
                          "Оқытушы сабақтың өткенін белгілейді.",
                        ][index]}
                </p>
              )}
              {(waiting || error) && (
                <PearlButton
                  variant={error ? "secondary" : "quiet"}
                  disabled={refreshing || sending}
                  onClick={refresh}
                >
                  {t("demoSessionRefresh")}
                </PearlButton>
              )}
              {(sending || refreshing) && (
                <p role="status">
                  {t(sending ? "demoSessionSaving" : "demoSessionRoomLoading")}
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
              {secondPending && (
                <p>
                  {
                    [
                      "The other lesson still needs confirmation.",
                      "Второе занятие обмена ещё предстоит подтвердить.",
                      "Екінші сабақты әлі растау керек.",
                    ][index]
                  }
                </p>
              )}
              {disputed && (
                <p>
                  {
                    [
                      "A reviewer is looking at this agreement.",
                      "Договорённость рассматривает проверяющий.",
                      "Келісімді тексеруші қарап жатыр.",
                    ][index]
                  }
                </p>
              )}
              {feedbackAvailable && (
                <Link className={workspace.primary} href={feedbackHref}>
                  {feedback.canReview
                    ? t("demoRoomFeedback")
                    : [
                        "View your feedback",
                        "Посмотреть свой отзыв",
                        "Пікіріңізді қарау",
                      ][index]}
                </Link>
              )}
              {complete && feedback === "error" && (
                <div role="status">
                  {
                    [
                      "Could not check feedback availability.",
                      "Не удалось проверить доступность отзыва.",
                      "Пікірдің қолжетімділігін тексеру мүмкін болмады.",
                    ][index]
                  }{" "}
                  <button
                    type="button"
                    className={workspace.secondary}
                    onClick={() => {
                      setFeedback(undefined);
                      retryFeedback((n) => n + 1);
                    }}
                  >
                    {t("prototypeRetry")}
                  </button>
                </div>
              )}
            </section>
          </div>
          {canReport && (
            <details className={styles.report}>
              <summary>{t("demoSessionReport")}</summary>
              <form onSubmit={report}>
                <p>{t("demoSessionReportEffect")}</p>
                <label>
                  {t("demoSessionReportReason")}
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.currentTarget.value)}
                    required
                    minLength={5}
                    maxLength={280}
                    rows={2}
                    disabled={sending || refreshing}
                  />
                </label>
                <button
                  className={workspace.secondary}
                  type="submit"
                  disabled={
                    sending ||
                    refreshing ||
                    Boolean(error) ||
                    reason.trim().length < 5
                  }
                >
                  {t("demoSessionSendReport")}
                </button>
              </form>
            </details>
          )}
        </>
      )}
    </article>
  );
}
