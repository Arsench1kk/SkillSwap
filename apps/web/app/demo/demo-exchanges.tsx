"use client";

import { Avatar, PearlButton } from "@/components/pearl/primitives";
import { ArrowLeft, ArrowRight, MessageCircle, RefreshCw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  agreementDecision,
  agreementQueue,
} from "./demo-exchange-presentation";
import Link from "next/link";
import { DemoScheduleEditor } from "./demo-offer-schedule";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  DemoExchange,
  DemoExchangeAction,
} from "@/src/contracts/demo-exchanges";
import { useExchangeCopy, type ExchangeMessageKey } from "./demo-exchange-copy";
import {
  formatKazakhstanTime,
  toKazakhstanDateTimeInput,
} from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import {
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

const listHref = "/demo?view=exchanges";
const filters = [
  ["all", "inboxAll"],
  ["needsReply", "inboxReply"],
  ["awaitingPartner", "inboxWait"],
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
  return exchanges
    .filter((e) => filter === "all" || agreementQueue(e)[filter])
    .sort((a, b) => agreementQueue(a).priority - agreementQueue(b).priority);
}

export function DemoExchanges({ id }: { id?: string }) {
  const t = useTranslations();
  const endpoint = id
    ? `/api/demo/exchanges/${encodeURIComponent(id)}`
    : "/api/demo/exchanges";
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ExchangeResult>();
  const params = useSearchParams();
  const filter =
    filters.find(([value]) => value === params.get("filter"))?.[0] ?? "all";
  const returnTo = filter === "all" ? listHref : listHref + "&filter=" + filter;
  function setFilter(value: ListFilter) {
    const url = new URL(location.href);
    if (value === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", value);
    window.history.replaceState(null, "", url);
  }
  const current =
    result?.endpoint === endpoint && result.attempt === attempt
      ? result.exchanges
      : undefined;

  const previousDetail = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (id) previousDetail.current = id;
    else if (current && previousDetail.current) {
      const row = document.getElementById(
        "exchange-row-" + previousDetail.current,
      );
      (row ?? document.getElementById("demo-exchanges-title"))?.focus();
      previousDetail.current = undefined;
    }
  }, [current, id]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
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
        if (!controller.signal.aborted)
          setResult({
            endpoint,
            attempt,
            exchanges:
              data.exchanges ?? (data.exchange ? [data.exchange] : null),
          });
      } catch {
        if (!controller.signal.aborted)
          setResult({ endpoint, attempt, exchanges: null });
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, attempt]);

  function refresh() {
    setAttempt((previous) => previous + 1);
  }

  return (
    <section className={fields.screen} aria-labelledby="demo-exchanges-title">
      <header className={id ? styles.offerHeader : styles.screenHeader}>
        {id && (
          <Link className={styles.backLink} href={returnTo}>
            <ArrowLeft size={17} aria-hidden="true" />
            {t("demoExchangeBack")}
          </Link>
        )}
        {(!id || !current?.[0]) && (
          <h1
            className={styles.pageTitle}
            id="demo-exchanges-title"
            tabIndex={-1}
          >
            {t(id ? "demoExchangeDetail" : "demoExchangeList")}
          </h1>
        )}
        {!id && current && (
          <PearlButton
            variant="quiet"
            className={styles.listRefresh}
            onClick={refresh}
            aria-label={t("demoExchangeRefresh")}
            title={t("demoExchangeRefresh")}
          >
            <RefreshCw size={18} aria-hidden="true" />
          </PearlButton>
        )}
      </header>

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
          onRefresh={refresh}
          onUpdated={(exchange) =>
            setResult((previous) =>
              previous?.endpoint === endpoint && previous.attempt === attempt
                ? { endpoint, attempt, exchanges: [exchange] }
                : previous,
            )
          }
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
  const t = useExchangeCopy();
  const q = agreementQueue(exchange);
  const label = q.needsReply
    ? exchange.cancellation === "requested_by_partner"
      ? "inboxCancel"
      : "inboxMine"
    : q.awaitingPartner
      ? exchange.cancellation === "requested_by_you"
        ? "inboxCancelWait"
        : "inboxPartner"
      : exchangeStatusLabels[exchange.status];
  return (
    <span className={styles.queueState} data-reply={q.needsReply}>
      {t(label)}
    </span>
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
  const t = useExchangeCopy();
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
              type="button"
              aria-pressed={value === filter}
              onFocus={(e) =>
                e.currentTarget.scrollIntoView({
                  block: "nearest",
                  inline: "nearest",
                })
              }
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                const next =
                  (filters.findIndex(([v]) => v === value) +
                    (e.key === "ArrowLeft" ? -1 : 1) +
                    filters.length) %
                  filters.length;
                (
                  e.currentTarget.parentElement?.children[
                    next
                  ] as HTMLButtonElement
                )?.focus();
                onFilter(filters[next][0]);
              }}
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
        <ul className={styles.inbox}>
          {visible.map((exchange) => (
            <li key={exchange.id}>
              <Link
                id={"exchange-row-" + exchange.id}
                className={styles.inboxRow}
                data-reply={agreementQueue(exchange).needsReply}
                href={
                  exchangeHref(exchange.id) +
                  (filter === "all" ? "" : "&filter=" + filter)
                }
              >
                <Avatar name={exchange.partner} />
                <span>
                  <strong>{exchange.partner}</strong>
                  <small>
                    {exchange.lessons.map((l) => l.skill).join(" ⇄ ")}
                  </small>
                </span>
                <ExchangeState exchange={exchange} />
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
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
  onRefresh,
  onUpdated,
}: {
  exchange: DemoExchange;
  onRefresh: () => void;
  onUpdated: (exchange: DemoExchange) => void;
}) {
  const t = useExchangeCopy();
  const { language } = useLanguage();
  const [form, setForm] = useState<DetailForm | null>(null);
  const [pending, setPending] = useState(false);
  const [exceptionRevision, setExceptionRevision] = useState(0);
  const [error, setError] = useState<ExchangeMessageKey>();
  const inFlight = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const editorTrigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (form)
      panel.current
        ?.querySelector<HTMLElement>("form :is(textarea, input, button)")
        ?.focus();
  }, [form]);
  const active = isActive(exchange);
  const proposed = exchange.status === "proposed";
  const delivered = exchange.lessons.some(
    ({ status }) => status === "awaiting" || status === "confirmed",
  );
  const cancelRequested = exchange.cancellation !== "none";
  const canChangeTimes = active && !delivered && !cancelRequested;
  const decision = agreementDecision(exchange);
  const renegotiating = decision.previouslyFunded;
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
  const result = exchange.financialResult;

  const resolution =
    exchange.resolution && Object.hasOwn(resolutionLabels, exchange.resolution)
      ? resolutionLabels[exchange.resolution as keyof typeof resolutionLabels]
      : undefined;

  const financialDecision =
    proposed ||
    cancelRequested ||
    exchange.status === "disputed" ||
    form === "dispute" ||
    form === "reschedule";
  const fullyHeld =
    exchange.kind === "SWAP"
      ? exchange.held === exchange.cost &&
        exchange.partnerHeld === exchange.cost
      : exchange.held === exchange.cost ||
        exchange.partnerHeld === exchange.cost;
  const showReserveFacts = exchange.held > 0 || exchange.partnerHeld !== 0;
  const scheduleEditorOpen = form === "counter" || form === "reschedule";
  const showInlineReserves =
    showReserveFacts &&
    ((!fullyHeld && (renegotiating || form === "reschedule")) ||
      cancelRequested ||
      exchange.status === "disputed" ||
      form === "dispute");
  const initialLessonTerms =
    exchange.kind === "SWAP" ? "swapAcceptance" : "lessonAcceptance";

  async function act(body: ExchangeAction) {
    if (inFlight.current || error === "demoExchangeChangedError") return;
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
        const message = await exchangeError(response);
        setError(message);
        if (message === "demoExchangeChangedError") setExceptionRevision(0);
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
    if (error === "demoExchangeChangedError") return;
    if (next && document.activeElement instanceof HTMLButtonElement)
      editorTrigger.current = document.activeElement;
    if (!next) requestAnimationFrame(() => editorTrigger.current?.focus());
    setForm(next);
    setError(undefined);
  }

  return (
    <>
      <article className={styles.agreement}>
        <header className={styles.identity}>
          <Avatar name={exchange.partner} />
          <div>
            <h1 className={styles.pageTitle} id="demo-exchanges-title">
              {exchange.partner}
            </h1>
            <ExchangeState exchange={exchange} />
            <small className={styles.agreementKind}>
              {t(
                exchange.kind === "SWAP" ? "demoMatchSwap" : "demoMatchLesson",
              )}
            </small>
          </div>
          <Link
            className={styles.message}
            aria-label={t("agreeMessage")}
            href={
              "/demo?view=messages&exchange=" + encodeURIComponent(exchange.id)
            }
          >
            <MessageCircle size={20} aria-hidden="true" />
          </Link>
        </header>
        <div className={styles.columns}>
          <section>
            {!scheduleEditorOpen && (
              <h2 className={styles.scheduleTitle}>
                {t(
                  decision.revised
                    ? "agreeSchedule"
                    : "demoExchangeLessonTimes",
                )}
              </h2>
            )}
            <ol className={styles.agreementPages} hidden={scheduleEditorOpen}>
              {byScheduledTime(exchange.lessons).map((lesson) => (
                <li key={lesson.id}>
                  <div>
                    <small>
                      {t(
                        lesson.role === "teach"
                          ? "demoWorkspaceYouTeach"
                          : "demoWorkspaceYouLearn",
                      )}
                    </small>
                    <strong>{lesson.skill}</strong>
                  </div>
                  <div>
                    <time dateTime={lesson.startsAt}>
                      {formatKazakhstanTime(
                        new Date(lesson.startsAt),
                        language,
                      )}
                    </time>
                    {lesson.outsideAvailability && (
                      <small>{t("demoScheduleExceptionBadge")}</small>
                    )}
                    {(active || lesson.status === "confirmed") &&
                      lesson.status !== "cancelled" && (
                        <>
                          <small>
                            {t(exchangeLessonLabels[lesson.status])}
                          </small>
                          <Link href={roomHref(exchange.id, lesson.id)}>
                            {t("demoExchangeOpenRoom")}
                          </Link>
                        </>
                      )}
                  </div>
                </li>
              ))}
            </ol>
            {!scheduleEditorOpen && <small>{t("demoSessionDuration")}</small>}
            <p className={styles.agreementGoal}>
              <strong>{t("demoMatchGoal")}</strong> · {exchange.goal}
            </p>
          </section>
          <section
            ref={panel}
            aria-busy={pending}
            className={styles.decision}
            hidden={!financialDecision && !form && !canChangeTimes && !error}
          >
            <h2 className={styles.sr}>{t("demoExchangeActions")}</h2>
            {renegotiating || form === "reschedule" ? (
              <p className={styles.commitment}>
                {t(
                  fullyHeld
                    ? exchange.kind === "SWAP"
                      ? "heldSwapReschedule"
                      : "heldLessonReschedule"
                    : "agreeHeld",
                ).replace("{amount}", String(exchange.cost))}
              </p>
            ) : (
              proposed && (
                <p className={styles.commitment}>
                  {t(
                    canDecide ? initialLessonTerms : "waitingForOfferReply",
                  ).replace("{amount}", String(exchange.cost))}
                </p>
              )
            )}
            {showInlineReserves && <ReserveFacts exchange={exchange} />}
            {proposed && (
              <small className={styles.agreementKind}>
                {t("demoExchangeOfferExpires")} ·{" "}
                <time dateTime={exchange.expiresAt}>
                  {formatKazakhstanTime(new Date(exchange.expiresAt), language)}
                </time>
              </small>
            )}
            {exchange.status === "disputed" && (
              <p>{t("demoExchangeDisputeHeld")}</p>
            )}
            {exchange.cancellation === "requested_by_partner" && (
              <p>{t("agreeCancelEffect")}</p>
            )}
            {canDecide && !form && proposedException && (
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
                  {!form && (
                    <PearlButton
                      variant={
                        exchange.cancellation === "requested_by_partner"
                          ? "secondary"
                          : "primary"
                      }
                      disabled={
                        pending ||
                        error === "demoExchangeChangedError" ||
                        (proposedException && !consent)
                      }
                      onClick={() =>
                        void act({
                          action: "accept",
                          revision: exchange.revision,
                          acknowledgeOutsideAvailability: consent || undefined,
                        })
                      }
                    >
                      {t(decision.revised ? "agreeNew" : "demoExchangeAccept")}
                    </PearlButton>
                  )}
                  <button
                    className={workspace.secondary}
                    type="button"
                    disabled={pending}
                    aria-expanded={form === "counter"}
                    onClick={() => open(form === "counter" ? null : "counter")}
                  >
                    {t("demoExchangeCounter")}
                  </button>
                </>
              )}
              {canChangeTimes && (
                <button
                  className={
                    form || cancelRequested
                      ? workspace.secondary
                      : workspace.primary
                  }
                  type="button"
                  disabled={pending}
                  aria-expanded={form === "reschedule"}
                  onClick={() =>
                    open(form === "reschedule" ? null : "reschedule")
                  }
                >
                  {t("demoExchangeReschedule")}
                </button>
              )}
            </div>
            {canCancel &&
              exchange.cancellation === "requested_by_partner" &&
              !form && (
                <button
                  className={workspace.primary}
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm(t("demoExchangeCancelConfirm") + "?"))
                      void act({ action: "cancel" });
                  }}
                >
                  {t("demoExchangeCancelConfirm")}
                </button>
              )}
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
            {(error || form) && (
              <button
                type="button"
                className={workspace.secondary}
                disabled={pending}
                onClick={error ? onRefresh : () => open(null)}
              >
                {t(error ? "demoExchangeRefresh" : "prototypeCancel")}
              </button>
            )}
          </section>
        </div>
        <details>
          <summary>{t("agreeTerms")}</summary>
          {proposed && !canDecide && !renegotiating && (
            <p>
              {t(initialLessonTerms).replace("{amount}", String(exchange.cost))}
            </p>
          )}
          {showReserveFacts && !showInlineReserves && (
            <ReserveFacts exchange={exchange} />
          )}
          {result &&
            (result.returned || result.bonus || result.transfer) !== 0 && (
              <section
                className={styles.result}
                aria-labelledby="demo-exchange-financial-result"
              >
                <h3 id="demo-exchange-financial-result">
                  {t("demoExchangeResult")}
                </h3>
                <dl>
                  {result.returned > 0 && (
                    <div>
                      <dt>{t("demoExchangeReturned")}</dt>
                      <dd>+{result.returned} SC</dd>
                    </div>
                  )}
                  {result.bonus > 0 && (
                    <div>
                      <dt>{t("demoExchangeBonus")}</dt>
                      <dd>+{result.bonus} SC</dd>
                    </div>
                  )}
                  {result.transfer !== 0 && (
                    <div>
                      <dt>
                        {t(
                          result.transfer > 0
                            ? "demoExchangeTransferIn"
                            : "demoExchangeTransferOut",
                        )}
                      </dt>
                      <dd>
                        {result.transfer > 0 ? "+" : "−"}
                        {Math.abs(result.transfer)} SC
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

          <p>
            {t(
              exchange.isInitiator
                ? "demoExchangeOutgoing"
                : "demoExchangeIncoming",
            )}{" "}
          </p>
          {exchange.deadlineAt && (
            <p>
              {t("demoExchangeDeadline")} ·{" "}
              {formatKazakhstanTime(new Date(exchange.deadlineAt), language)}
            </p>
          )}
          <Link href="/demo?view=wallet">{t("demoWalletTitle")}</Link>
        </details>
        <details>
          <summary>{t("agreeHistory")}</summary>
          {!exchange.history?.length && <p>{t("agreeEmpty")}</p>}{" "}
          <ol className={styles.activity}>
            {exchange.history?.map(
              ({ id, event, occurredAt, revision, sessionId }) => {
                const lesson = exchange.lessons.find(
                  ({ id }) => id === sessionId,
                );
                return (
                  <li key={id}>
                    <div>
                      <strong>{t(historyLabels[event])}</strong>
                      {lesson && <span> · {lesson.skill}</span>}
                      {revision && <span> · {revision}</span>}
                    </div>
                    <time dateTime={occurredAt} className={fields.hint}>
                      {formatKazakhstanTime(new Date(occurredAt), language)}
                    </time>
                  </li>
                );
              },
            )}
          </ol>
        </details>
        {(canDecide || canCancel || canDispute) && (
          <details>
            <summary>{t("agreeOther")}</summary>
            <div className={fields.actions}>
              {canDecide && (
                <button
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm(t("demoExchangeDecline") + "?"))
                      void act({
                        action: "decline",
                        revision: exchange.revision,
                      });
                  }}
                >
                  {t("demoExchangeDecline")}
                </button>
              )}
              {canCancel &&
                exchange.cancellation !== "requested_by_partner" && (
                  <button
                    disabled={pending}
                    onClick={() => {
                      if (
                        window.confirm(
                          t(
                            canCancelProposal
                              ? "demoExchangeCancelProposal"
                              : "demoExchangeCancelAsk",
                          ) + "?",
                        )
                      )
                        void act({ action: "cancel" });
                    }}
                  >
                    {t(
                      canCancelProposal
                        ? "demoExchangeCancelProposal"
                        : "demoExchangeCancelAsk",
                    )}
                  </button>
                )}
              {canDispute && (
                <button disabled={pending} onClick={() => open("dispute")}>
                  {t("demoExchangeReport")}
                </button>
              )}
            </div>
          </details>
        )}
        {exchange.dispute && (
          <section
            className={workspace.panel}
            aria-labelledby="demo-exchange-dispute"
          >
            <h2 id="demo-exchange-dispute">{t("demoExchangeDispute")}</h2>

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
      </article>
    </>
  );
}

function ReserveFacts({ exchange }: { exchange: DemoExchange }) {
  const t = useExchangeCopy();
  return (
    <ul className={styles.reserveFacts}>
      {exchange.held > 0 && (
        <li>
          {t("demoExchangeYourReserve")} · {exchange.held} SC
        </li>
      )}
      {exchange.partnerHeld !== 0 && (
        <li>
          {exchange.partner} ·{" "}
          {exchange.partnerHeld === undefined
            ? t("agreeMissing")
            : exchange.partnerHeld + " SC"}
        </li>
      )}
    </ul>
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
          <DemoScheduleEditor
            lessons={exchange.lessons}
            values={slots}
            disabled={pending}
            suggestedSlots={exchange.suggestedSlots}
            allowOutsideAvailability={exception}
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
