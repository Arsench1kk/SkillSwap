"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  Ellipsis,
  MessageCircle,
  RefreshCcw,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  type DemoExchange,
  type DemoExchangeAction,
} from "@/src/contracts/demo-exchanges";
import { useExchangeCopy, type ExchangeMessageKey } from "./demo-exchange-copy";
import { toKazakhstanDateTimeInput } from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { presentedLessonTitle } from "./demo-lesson-title";
import { formatOfferTime } from "./demo-offer-calendar";
import { SkillIcon } from "./demo-art";
import { ExchangeSpread } from "./demo-exchange-spread";
import {
  ExchangeSlots,
  exchangeError,
  exchangeHref,
  exchangeLessonLabels,
  exchangeStatusLabels,
  parseExchangeSlots,
  roomHref,
} from "./demo-exchange-fields";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-exchange.module.css";
import offerStyles from "./demo-offer.module.css";

const listHref = "/demo?view=exchanges";
const filters = [
  ["all", "demoExchangeAll"],
  ["incoming", "demoExchangeIncoming"],
  ["outgoing", "demoExchangeOutgoing"],
  ["active", "demoExchangeActive"],
  ["history", "demoExchangeHistory"],
] as const;
type ListFilter = (typeof filters)[number][0];
type ExchangeResult = {
  endpoint: string;
  attempt: number;
  exchanges: DemoExchange[] | null;
};

function isActive(exchange: DemoExchange) {
  return exchange.status === "scheduled" || exchange.status === "in_progress";
}

function byScheduledTime(lessons: DemoExchange["lessons"]) {
  return [...lessons].sort((left, right) =>
    left.startsAt.localeCompare(right.startsAt),
  );
}

function filterExchanges(exchanges: DemoExchange[], filter: ListFilter) {
  return exchanges.filter((exchange) => {
    switch (filter) {
      case "incoming":
        return exchange.status === "proposed" && exchange.needsDecision;
      case "outgoing":
        return exchange.status === "proposed" && !exchange.needsDecision;
      case "active":
        return (
          isActive(exchange) ||
          exchange.status === "disputed" ||
          (exchange.status === "proposed" && Boolean(exchange.deadlineAt))
        );
      case "history":
        return (
          exchange.status !== "proposed" &&
          !isActive(exchange) &&
          exchange.status !== "disputed"
        );
      default:
        return true;
    }
  });
}

export function DemoExchanges({ id }: { id?: string }) {
  const t = useTranslations();
  const copy = useExchangeCopy();
  const sent = useSearchParams().get("sent") === "1";
  const endpoint = id
    ? `/api/demo/exchanges/${encodeURIComponent(id)}`
    : "/api/demo/exchanges";
  const [attempt, setAttempt] = useState(0);
  const mutationEpoch = useRef(0);
  const [result, setResult] = useState<ExchangeResult>();
  const [filter, setFilter] = useState<ListFilter>("all");
  const current =
    result?.endpoint === endpoint && result.attempt === attempt
      ? result.exchanges
      : undefined;

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function load(background = false) {
      if (loading) return;
      loading = true;
      const epoch = mutationEpoch.current;
      const relevant = () =>
        !controller.signal.aborted && epoch === mutationEpoch.current;
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data = (await response.json()) as {
          exchange?: DemoExchange;
          exchanges?: DemoExchange[];
        };
        if (relevant())
          setResult({
            endpoint,
            attempt,
            exchanges:
              data.exchanges ?? (data.exchange ? [data.exchange] : null),
          });
      } catch {
        if (!background && relevant())
          setResult({ endpoint, attempt, exchanges: null });
      } finally {
        loading = false;
      }
    }
    function syncVisibleAgreement() {
      if (id && !document.hidden) void load(true);
    }
    void load();
    const timer = id
      ? window.setInterval(syncVisibleAgreement, 1600)
      : undefined;
    document.addEventListener("visibilitychange", syncVisibleAgreement);
    window.addEventListener("focus", syncVisibleAgreement);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", syncVisibleAgreement);
      window.removeEventListener("focus", syncVisibleAgreement);
    };
  }, [id, endpoint, attempt]);

  function refresh() {
    setAttempt((previous) => previous + 1);
  }

  const opened = current?.[0];
  const sentOffer =
    sent &&
    Boolean(id) &&
    opened?.status === "proposed" &&
    opened.isInitiator &&
    !opened.needsDecision &&
    opened.revision === 1;

  return (
    <section className={fields.screen} aria-labelledby="demo-exchanges-title">
      <header className={id ? styles.detailHeader : workspace.lead}>
        {id && (
          <Link
            className={styles.iconControl}
            href={listHref}
            aria-label={t("demoExchangeBack")}
            title={t("demoExchangeBack")}
          >
            <ArrowLeft size={20} aria-hidden />
          </Link>
        )}
        <div className={styles.headingText}>
          <h1 id="demo-exchanges-title">
            {t(id ? "demoExchangeDetail" : "demoExchangeList")}
          </h1>
          {!id && <p>{t("demoExchangeListIntro")}</p>}
        </div>
        <div className={fields.actions}>
          {id && current?.[0] && (
            <Link
              className={styles.iconControl}
              href={`/demo?view=messages&exchange=${encodeURIComponent(id)}`}
              aria-label={t("demoMessageTitle")}
              title={t("demoMessageTitle")}
            >
              <MessageCircle size={20} aria-hidden />
            </Link>
          )}
          {current && (
            <button
              className={styles.iconControl}
              type="button"
              onClick={refresh}
              aria-label={t("demoExchangeRefresh")}
              title={t("demoExchangeRefresh")}
            >
              <RefreshCcw size={17} aria-hidden />
            </button>
          )}
        </div>
      </header>
      {sentOffer && (
        <div className={offerStyles.receipt} role="status">
          <span className={offerStyles.receiptIcon}>
            <Check size={17} aria-hidden />
          </span>
          <div>
            <strong>{copy("demoExchangeSent")}</strong>
            <p>{t("demoExchangeWaiting")}</p>
          </div>
        </div>
      )}

      {current === undefined && (
        <div className={workspace.panel}>
          <p role="status">{t("loading")}</p>
        </div>
      )}
      {current === null && (
        <div className={workspace.panel}>
          <p role="alert">
            {t(
              id ? "demoExchangeDetailLoadError" : "demoExchangeListLoadError",
            )}
          </p>
          <button
            className={workspace.secondary}
            type="button"
            onClick={refresh}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {id && current?.[0] && (
        <ExchangeDetail
          key={id}
          exchange={current[0]}
          onUpdated={(exchange) => {
            mutationEpoch.current += 1;
            setResult((previous) =>
              previous?.endpoint === endpoint && previous.attempt === attempt
                ? { endpoint, attempt, exchanges: [exchange] }
                : previous,
            );
          }}
        />
      )}
      {!id && current && (
        <ExchangeList
          exchanges={current}
          filter={filter}
          onFilter={setFilter}
        />
      )}
    </section>
  );
}

function ExchangeState({ exchange }: { exchange: DemoExchange }) {
  const t = useTranslations();
  return (
    <p className={styles.status} data-status={exchange.status}>
      {t(exchangeStatusLabels[exchange.status])}
    </p>
  );
}

function ExchangeList({
  exchanges,
  filter,
  onFilter,
}: {
  exchanges: DemoExchange[];
  filter: ListFilter;
  onFilter: (filter: ListFilter) => void;
}) {
  const { language } = useLanguage();
  const t = useTranslations();
  const visible = filterExchanges(exchanges, filter);

  return (
    <>
      {exchanges.length > 0 && (
        <div
          className={`${fields.actions} ${styles.filters}`}
          role="group"
          aria-label={t("demoExchangeFilter")}
        >
          {filters.map(([value, label]) => (
            <button
              key={value}
              className={workspace.secondary}
              type="button"
              aria-pressed={value === filter}
              onClick={() => onFilter(value)}
            >
              {t(label)}
            </button>
          ))}
        </div>
      )}
      {visible.length === 0 && (
        <div className={workspace.panel} role="status">
          <p>
            {t(
              exchanges.length
                ? "demoExchangeFilteredEmpty"
                : "demoExchangeListEmpty",
            )}
          </p>
          {!exchanges.length && (
            <Link className={workspace.primary} href="/demo?view=match">
              {t("demoMatchTitle")}
            </Link>
          )}
        </div>
      )}
      {visible.length > 0 && (
        <ul className={fields.profileList}>
          {visible.map((exchange) => {
            const nextLesson = byScheduledTime(exchange.lessons).find(
              (lesson) =>
                lesson.status === "scheduled" ||
                lesson.status === "started" ||
                lesson.status === "awaiting",
            );
            return (
              <li className={styles.listRow} key={exchange.id}>
                <div className={styles.summaryRow}>
                  <h2>{exchange.partner}</h2>
                  <ExchangeState exchange={exchange} />
                </div>
                <p>
                  {t(
                    exchange.kind === "SWAP"
                      ? "demoMatchSwap"
                      : "demoMatchLesson",
                  )}{" "}
                  ·{" "}
                  {exchange.lessons
                    .map(({ skill }) => presentedLessonTitle(skill))
                    .join(" / ")}
                </p>
                {exchange.needsDecision && exchange.status === "proposed" && (
                  <p className={fields.hint}>{t("demoExchangeYourDecision")}</p>
                )}
                {isActive(exchange) && nextLesson && (
                  <time dateTime={nextLesson.startsAt} className={fields.hint}>
                    {formatOfferTime(new Date(nextLesson.startsAt), language)}
                  </time>
                )}
                {exchange.held > 0 && (
                  <p className={fields.hint}>
                    {t("demoExchangeYourReserve")} ·{" "}
                    <strong>{exchange.held} SC</strong>
                  </p>
                )}
                <Link
                  href={exchangeHref(exchange.id)}
                  className={workspace.secondary}
                >
                  {t("demoExchangeView")}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

type ExchangeAction = Extract<
  DemoExchangeAction,
  {
    action:
      "accept" | "decline" | "counter" | "reschedule" | "cancel" | "dispute";
  }
>;

type DetailForm = "counter" | "reschedule" | "dispute";
const resolutionLabels = {
  initiator_fulfilled: "demoExchangeResolutionInitiator",
  partner_fulfilled: "demoExchangeResolutionPartner",
  refund_all: "demoExchangeResolutionRefund",
  fulfill: "demoExchangeResolutionFulfill",
} as const;

const historyLabels = {
  offer_sent: "demoExchangeSent",
  offer_revised: "demoExchangeRevised",
  offer_accepted: "demoExchangeAccepted",
  offer_declined: "demoExchangeStatusDeclined",
  offer_expired: "demoExchangeStatusExpired",
  session_started: "demoExchangeLessonStarted",
  session_confirmed: "demoExchangeLessonConfirmed",
  session_no_show_verified: "demoExchangeVerifiedNoShow",
  exchange_completed: "demoExchangeStatusCompleted",
  exchange_cancelled: "demoExchangeStatusCancelled",
  dispute_opened: "demoExchangeStatusDisputed",
  dispute_resolved: "demoExchangeStatusResolved",
} as const satisfies Record<
  NonNullable<DemoExchange["history"]>[number]["event"],
  ExchangeMessageKey
>;

function ExchangeDetail({
  exchange,
  onUpdated,
}: {
  exchange: DemoExchange;
  onUpdated: (exchange: DemoExchange) => void;
}) {
  const t = useExchangeCopy();
  const { language } = useLanguage();
  const [form, setForm] = useState<DetailForm | null>(null);
  const [pending, setPending] = useState(false);
  const [exceptionRevision, setExceptionRevision] = useState(0);
  const [error, setError] = useState<ExchangeMessageKey>();
  const inFlight = useRef(false);
  const active = isActive(exchange);
  const proposed = exchange.status === "proposed";
  const delivered = exchange.lessons.some(
    ({ status }) => status === "awaiting" || status === "confirmed",
  );
  const cancelRequested = exchange.cancellation !== "none";
  const canChangeTimes = active && !delivered && !cancelRequested;
  const renegotiating = proposed && exchange.deadlineAt !== null;
  const canCancelProposal =
    proposed && !renegotiating && !exchange.needsDecision;
  const canCancel =
    canCancelProposal ||
    ((active || renegotiating) &&
      !delivered &&
      exchange.cancellation !== "requested_by_you");
  const canDispute = active || renegotiating;
  const canDecide = proposed && exchange.needsDecision;
  const proposedException = exchange.lessons.some(
    ({ outsideAvailability }) => outsideAvailability,
  );
  const consent = exceptionRevision === exchange.revision;
  const nextLesson = byScheduledTime(exchange.lessons).find(
    ({ status }) => status !== "confirmed" && status !== "cancelled",
  );
  const canOpenMenu = canDispute || canCancel;
  const confirmedLearning = exchange.lessons.find(
    ({ role, status }) => role === "learn" && status === "confirmed",
  );
  const resolution =
    exchange.resolution && Object.hasOwn(resolutionLabels, exchange.resolution)
      ? resolutionLabels[exchange.resolution as keyof typeof resolutionLabels]
      : undefined;

  async function act(body: ExchangeAction) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch(
        `/api/demo/exchanges/${encodeURIComponent(exchange.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) {
        setError(await exchangeError(response));
        return;
      }
      const { exchange: updated } = (await response.json()) as {
        exchange: DemoExchange;
      };
      onUpdated(updated);
      setForm(null);
    } catch {
      setError("demoExchangeSaveError");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function open(next: DetailForm | null) {
    setForm(next);
    setError(undefined);
  }

  return (
    <>
      <ExchangeSpread exchange={exchange} />
      {cancelRequested && (active || proposed) && (
        <p className={styles.notice} role="status">
          {t(
            exchange.cancellation === "requested_by_you"
              ? "demoExchangeCancelWaiting"
              : "demoExchangeCancelIncoming",
          )}
        </p>
      )}
      <section
        className={styles.lessonSection}
        aria-labelledby="demo-exchange-lessons"
      >
        <header className={styles.sectionHeading}>
          <h2 id="demo-exchange-lessons">{t("demoExchangeLessons")}</h2>
          {exchange.deadlineAt &&
            (active || proposed || exchange.status === "disputed") && (
              <p className={fields.hint}>
                {t("demoExchangeDeadline")} ·{" "}
                <time dateTime={exchange.deadlineAt}>
                  {formatOfferTime(new Date(exchange.deadlineAt), language)}
                </time>
              </p>
            )}
        </header>
        <ol className={styles.lessonList}>
          {byScheduledTime(exchange.lessons).map((lesson) => {
            const proposalStatus =
              proposed ||
              exchange.status === "declined" ||
              exchange.status === "expired" ||
              exchange.status === "cancelled";
            const isNext = active && nextLesson?.id === lesson.id;
            const title = presentedLessonTitle(lesson.skill);
            const room = roomHref(exchange.id, lesson.id);
            return (
              <li
                className={styles.lessonEntry}
                key={lesson.id}
                data-next={isNext || undefined}
              >
                <span className={styles.lessonIcon} aria-hidden>
                  <SkillIcon skill={title} />
                </span>
                <div className={styles.lessonName}>
                  {isNext && (
                    <span className={styles.nextLabel}>
                      {t("demoExchangeNext")}
                    </span>
                  )}
                  <h3>{title}</h3>
                  <p>
                    {t(
                      lesson.role === "teach"
                        ? "demoWorkspaceYouTeach"
                        : "demoWorkspaceYouLearn",
                    )}
                    {" · "}
                    {exchange.partner}
                  </p>
                </div>
                <div className={styles.lessonTime}>
                  <time dateTime={lesson.startsAt}>
                    {formatOfferTime(new Date(lesson.startsAt), language)}
                  </time>
                  <p>{t("demoSessionDuration")}</p>
                  {lesson.outsideAvailability && (
                    <span className={styles.outsideTime}>
                      {t("demoScheduleExceptionBadge")}
                    </span>
                  )}
                </div>
                <p
                  className={styles.status}
                  data-status={proposalStatus ? exchange.status : lesson.status}
                >
                  {t(
                    proposalStatus
                      ? exchangeStatusLabels[exchange.status]
                      : exchangeLessonLabels[lesson.status],
                  )}
                </p>
                {(active || lesson.status === "confirmed") &&
                  lesson.status !== "cancelled" && (
                    <div className={styles.lessonTools}>
                      <Link
                        className={styles.iconControl}
                        href={`${room}&tab=plan`}
                        aria-label={`${t("demoExchangeReadPlan")} · ${title}`}
                        title={t("demoExchangeReadPlan")}
                      >
                        <BookOpen size={18} aria-hidden />
                      </Link>
                      <Link
                        className={
                          isNext ? workspace.primary : styles.iconControl
                        }
                        href={room}
                        aria-label={t("demoExchangeOpenRoom")}
                        title={isNext ? undefined : t("demoExchangeOpenRoom")}
                      >
                        {isNext && t("demoExchangeOpenRoom")}{" "}
                        <ArrowRight size={18} aria-hidden />
                      </Link>
                    </div>
                  )}
              </li>
            );
          })}
        </ol>
        {exchange.status === "completed" && (
          <div className={fields.actions}>
            {confirmedLearning && (
              <Link
                className={workspace.primary}
                href={`/demo?${new URLSearchParams({
                  view: "feedback",
                  exchange: exchange.id,
                  lesson: confirmedLearning.id,
                })}`}
              >
                {t("demoExchangeLeaveFeedback")}
              </Link>
            )}
            <Link className={workspace.secondary} href="/demo?view=explore">
              {t("demoExchangeFindNext")}
            </Link>
          </div>
        )}
      </section>
      {proposed && (
        <p className={styles.detailHint}>
          {t(
            exchange.needsDecision
              ? "demoExchangeYourDecision"
              : "demoExchangeWaiting",
          )}
          {proposed && !renegotiating && (
            <>
              {" · "}
              {t("demoExchangeOfferExpires")}{" "}
              <time dateTime={exchange.expiresAt}>
                {formatOfferTime(new Date(exchange.expiresAt), language)}
              </time>
            </>
          )}
        </p>
      )}

      {(canDecide || canChangeTimes || canOpenMenu) && (
        <section
          className={styles.actionSection}
          aria-labelledby="demo-exchange-actions"
          aria-busy={pending}
        >
          <h2 id="demo-exchange-actions">{t("demoExchangeActions")}</h2>
          {canDecide && !renegotiating && (
            <p className={fields.hint}>{t("demoExchangeSendTerms")}</p>
          )}
          {canDecide && proposedException && (
            <label className={styles.exception}>
              <input
                type="checkbox"
                checked={consent}
                disabled={pending}
                onChange={(event) =>
                  setExceptionRevision(
                    event.target.checked ? exchange.revision : 0,
                  )
                }
              />
              <strong>{t("demoScheduleAcceptException")}</strong>
            </label>
          )}
          <div className={fields.actions}>
            {canDecide && (
              <>
                <button
                  className={workspace.primary}
                  type="button"
                  disabled={pending || (proposedException && !consent)}
                  onClick={() =>
                    void act({
                      action: "accept",
                      revision: exchange.revision,
                      acknowledgeOutsideAvailability: consent || undefined,
                    })
                  }
                >
                  {t("demoExchangeAccept")}
                </button>
                <button
                  className={workspace.secondary}
                  type="button"
                  disabled={pending}
                  aria-expanded={form === "counter"}
                  onClick={() => open(form === "counter" ? null : "counter")}
                >
                  {t("demoExchangeCounter")}
                </button>
                <button
                  className={workspace.secondary}
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    void act({ action: "decline", revision: exchange.revision })
                  }
                >
                  {t("demoExchangeDecline")}
                </button>
              </>
            )}
            {canChangeTimes && (
              <button
                className={styles.iconControl}
                type="button"
                disabled={pending}
                aria-expanded={form === "reschedule"}
                aria-label={t("demoExchangeReschedule")}
                title={t("demoExchangeReschedule")}
                onClick={() =>
                  open(form === "reschedule" ? null : "reschedule")
                }
              >
                <CalendarClock size={19} aria-hidden />
              </button>
            )}
            {canOpenMenu && (
              <details className={styles.more}>
                <summary
                  className={styles.iconControl}
                  aria-label={t("demoExchangeMore")}
                  title={t("demoExchangeMore")}
                >
                  <Ellipsis size={20} aria-hidden />
                </summary>
                <div className={styles.moreActions}>
                  {canCancel && (
                    <button
                      className={workspace.secondary}
                      type="button"
                      disabled={pending}
                      onClick={(event) => {
                        const disclosure =
                          event.currentTarget.closest("details");
                        if (disclosure) {
                          disclosure.open = false;
                          disclosure.querySelector("summary")?.focus();
                        }
                        void act({ action: "cancel" });
                      }}
                    >
                      {t(
                        canCancelProposal
                          ? "demoExchangeCancelProposal"
                          : exchange.cancellation === "requested_by_partner"
                            ? "demoExchangeCancelConfirm"
                            : "demoExchangeCancelAsk",
                      )}
                    </button>
                  )}
                  {canDispute && (
                    <button
                      className={workspace.secondary}
                      type="button"
                      disabled={pending}
                      aria-expanded={form === "dispute"}
                      onClick={(event) => {
                        const disclosure =
                          event.currentTarget.closest("details");
                        if (disclosure) {
                          disclosure.open = false;
                          disclosure.querySelector("summary")?.focus();
                        }
                        open(form === "dispute" ? null : "dispute");
                      }}
                    >
                      {t("demoExchangeReport")}
                    </button>
                  )}
                </div>
              </details>
            )}
          </div>
          {form && (
            <ActionForm
              key={`${form}/${exchange.revision}`}
              exchange={exchange}
              form={form}
              pending={pending}
              onSubmit={(body) => void act(body)}
              onInvalid={setError}
            />
          )}
          {error && (
            <p className={fields.error} role="alert">
              {t(error)}
            </p>
          )}
          {pending && <p role="status">{t("demoProfileSaving")}</p>}
        </section>
      )}

      {!!exchange.history?.length && (
        <details className={styles.agreementRules}>
          <summary>{t("demoExchangeActivity")}</summary>
          <ol className={styles.activity}>
            {exchange.history.map(({ id, event, occurredAt, sessionId }) => {
              const lesson = exchange.lessons.find(
                ({ id }) => id === sessionId,
              );
              return (
                <li key={id}>
                  <div>
                    <strong>{t(historyLabels[event])}</strong>
                    {lesson && (
                      <span> · {presentedLessonTitle(lesson.skill)}</span>
                    )}
                  </div>
                  <time dateTime={occurredAt} className={fields.hint}>
                    {formatOfferTime(new Date(occurredAt), language)}
                  </time>
                </li>
              );
            })}
          </ol>
        </details>
      )}

      <details className={styles.agreementRules}>
        <summary>{t("demoWorkspaceGuarantee")}</summary>
        <p>
          {t(
            exchange.kind === "SWAP"
              ? "demoExchangeSwapTerms"
              : "demoExchangeLessonTerms",
          )}
        </p>
        <p>{t("demoExchangeAfterReport")}</p>
      </details>

      {exchange.dispute && (
        <section
          className={workspace.panel}
          aria-labelledby="demo-exchange-dispute"
        >
          <h2 id="demo-exchange-dispute">{t("demoExchangeDispute")}</h2>
          {exchange.status === "disputed" && (
            <p>{t("demoExchangeDisputeHeld")}</p>
          )}
          <h3 className={styles.factHeading}>{t("demoExchangeReason")}</h3>
          <p>{exchange.dispute.reason || t("demoExchangeDeadlinePassed")}</p>
          {resolution && (
            <>
              <h3 className={styles.factHeading}>
                {t("demoExchangeDecision")}
              </h3>
              <p>{t(resolution)}</p>
            </>
          )}
          {exchange.dispute.note && <p>{exchange.dispute.note}</p>}
        </section>
      )}
    </>
  );
}

function ActionForm({
  exchange,
  form,
  pending,
  onSubmit,
  onInvalid,
}: {
  exchange: DemoExchange;
  form: DetailForm;
  pending: boolean;
  onSubmit: (body: ExchangeAction) => void;
  onInvalid: (key: ExchangeMessageKey) => void;
}) {
  const t = useTranslations();
  const [slots, setSlots] = useState(() =>
    exchange.lessons.map(({ startsAt }) =>
      toKazakhstanDateTimeInput(new Date(startsAt)),
    ),
  );
  const [reason, setReason] = useState("");
  const [exception, setException] = useState(false);
  const reporting = form === "dispute";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reporting) {
      if (reason.trim().length < 5) {
        onInvalid("demoExchangeReasonRequired");
        return;
      }
      onSubmit({ action: "dispute", reason: reason.trim() });
      return;
    }
    const times = parseExchangeSlots(slots);
    if ("error" in times) {
      onInvalid(times.error);
      return;
    }
    onSubmit({
      action: form,
      revision: exchange.revision,
      slots: times.slots,
      allowOutsideAvailability: exception || undefined,
    });
  }

  return (
    <form className={styles.actionForm} onSubmit={submit}>
      <fieldset className={fields.fields} disabled={pending}>
        {reporting ? (
          <>
            <label className={fields.field}>
              {t("demoExchangeReason")}
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={280}
                value={reason}
                onChange={(event) => setReason(event.currentTarget.value)}
              />
            </label>
            <p className={fields.hint}>{t("demoExchangeDisputeHeld")}</p>
          </>
        ) : (
          <ExchangeSlots
            lessons={exchange.lessons}
            values={slots}
            suggestedSlots={exchange.suggestedSlots}
            allowOutsideAvailability={exception}
            disabled={pending}
            onException={setException}
            onChange={(index, value) => {
              setException(false);
              setSlots((current) =>
                current.map((slot, slotIndex) =>
                  slotIndex === index ? value : slot,
                ),
              );
            }}
          />
        )}
        <div className={fields.actions}>
          <button className={workspace.primary} type="submit">
            {t(reporting ? "demoExchangeSendReport" : "demoExchangeSendTimes")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
