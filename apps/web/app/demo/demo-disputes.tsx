"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  demoDisputeDecisions,
  type DemoDisputeDecision,
  type DemoDecisionPreview,
} from "@/src/contracts/demo-exchanges";
import { formatKazakhstanTime } from "@/src/domain/time";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import { PearlBadge, PearlButton } from "@/components/pearl/primitives";
import { ArtPortrait, SkillIcon, TrustCircle } from "./demo-art";
import { demoSessionStatusLabel } from "./demo-sessions";
import { useExchangeCopy } from "./demo-exchange-copy";
import { presentedLessonTitle } from "./demo-lesson-title";
import { trustCopy } from "./trust-center-copy";
import {
  TrustBack,
  TrustFilter,
  TrustHeading,
  TrustLoadState,
  TrustQueueItem,
  TrustState,
  TrustTime,
  trustHref,
  useTrustData,
  type TrustDispute,
  type TrustLedger,
} from "./trust-center-ui";
import css from "./trust-center.module.css";

type DisputeDetail = { dispute: TrustDispute; preview?: DemoDecisionPreview };

const decisionLabels = {
  initiator_fulfilled: "demoDisputePartyFulfilled",
  partner_fulfilled: "demoDisputePartyFulfilled",
  refund_all: "demoDisputeRefundAll",
  fulfill: "demoDisputeFulfill",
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
  session_scheduled: "demoExchangeLessonScheduled",
  coins_reserved: "demoWalletCoinsReserved",
  coins_released: "demoWalletCoinsReleased",
  coins_transferred: "demoWalletLessonTransfer",
} as const;

export function disputeTitle(item: TrustDispute) {
  return item.parties.join(" · ");
}

export function useDecisionLabel(item: TrustDispute) {
  const t = useExchangeCopy();
  return (decision: DemoDisputeDecision) => {
    const label = t(decisionLabels[decision]);
    if (decision === "initiator_fulfilled" || decision === "partner_fulfilled")
      return label.replace(
        "{participant}",
        item.parties[decision === "initiator_fulfilled" ? 0 : 1],
      );
    return decision === "fulfill" && item.kind === "LESSON"
      ? t("demoDisputeFulfillLesson")
      : label;
  };
}

function disputePeople(item: TrustDispute) {
  return (
    item.people ??
    item.parties.map((name) => ({
      name,
      avatar: undefined,
      synthetic: undefined,
      held: undefined,
    }))
  );
}

export function DemoDisputes() {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const id = useSearchParams().get("case");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "disputed" | "resolved">("all");
  const queue = useTrustData<{ disputes: TrustDispute[] }>(
    "/api/demo/disputes",
  );
  const needle = query.trim().toLocaleLowerCase(intlLocale[language]);
  const visible = queue.data?.disputes.filter(
    (item) =>
      (status === "all" || item.status === status) &&
      (!needle ||
        [
          disputeTitle(item),
          item.dispute?.reason,
          item.id,
          ...item.lessons.map(({ skill }) => skill),
        ]
          .join(" ")
          .toLocaleLowerCase(intlLocale[language])
          .includes(needle)),
  );
  const selected = id
    ? queue.data?.disputes.find((item) => item.id === id)
    : undefined;

  return (
    <div className={css.page}>
      <TrustHeading title={copy.disputes} description={copy.disputesHelp} />
      <div className={css.split} data-case={Boolean(id)}>
        <TrustBack href={trustHref("disputes")} />
        <section className={css.queue} aria-label={copy.disputes}>
          {queue.data ? (
            <div className={css.surface}>
              <TrustFilter
                query={query}
                onQuery={setQuery}
                status={status}
                onStatus={setStatus}
                options={[
                  { value: "all", label: copy.all },
                  { value: "disputed", label: copy.pending },
                  { value: "resolved", label: copy.resolved },
                ]}
              />
              {queue.error && (
                <TrustLoadState error={queue.error} refresh={queue.refresh} />
              )}
              {visible?.length ? (
                <ul className={css.queueList}>
                  {visible.map((item) => (
                    <TrustQueueItem
                      key={item.id}
                      href={trustHref("disputes", item.id)}
                      selected={item.id === id}
                      title={disputeTitle(item)}
                      detail={[
                        ...new Set(
                          item.lessons.map(({ skill }) =>
                            presentedLessonTitle(skill),
                          ),
                        ),
                      ].join(" · ")}
                      excerpt={item.dispute?.reason}
                      date={item.openedAt}
                      mark={
                        <>
                          {disputePeople(item).map(
                            ({ name, avatar, synthetic }, index) => (
                              <ArtPortrait
                                key={index}
                                name={name}
                                image={avatar}
                                synthetic={synthetic}
                                size="sm"
                              />
                            ),
                          )}
                        </>
                      }
                      status={
                        item.status === "resolved"
                          ? copy.resolved
                          : copy.pending
                      }
                      tone={item.status === "resolved" ? "success" : "warning"}
                    />
                  ))}
                </ul>
              ) : (
                <TrustState
                  state="empty"
                  title={
                    queue.data.disputes.length
                      ? copy.searchEmpty
                      : copy.caughtUp
                  }
                  description={
                    queue.data.disputes.length ? undefined : copy.caughtUpHelp
                  }
                />
              )}
            </div>
          ) : (
            <TrustLoadState error={queue.error} refresh={queue.refresh} />
          )}
        </section>
        <div className={css.detail}>
          {id ? (
            <CaseDetail
              key={id}
              id={id}
              selected={selected}
              onUpdate={queue.refresh}
            />
          ) : (
            <TrustState
              state="empty"
              title={copy.selectCase}
              description={copy.selectHint}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function CaseDetail({
  id,
  selected,
  onUpdate,
}: {
  id: string;
  selected?: TrustDispute;
  onUpdate: () => void;
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const t = useExchangeCopy();
  const endpoint = `/api/demo/disputes/${encodeURIComponent(id)}`;
  const detail = useTrustData<DisputeDetail>(endpoint);
  const [saved, setSaved] = useState<TrustDispute>();
  const item = saved ?? detail.data?.dispute ?? selected;
  if (!item || detail.error === "denied" || detail.error === "missing")
    return <TrustLoadState error={detail.error} refresh={detail.refresh} />;

  const people = disputePeople(item);
  const history = item.history
    ?.filter(({ event }) => Object.hasOwn(historyLabels, event))
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const confirmed = item.lessons.filter(
    ({ status }) => status === "confirmed",
  ).length;

  return (
    <>
      <article className={`${css.surface} ${css.detailHead}`}>
        <div className={css.detailHeadingRow}>
          <PearlBadge tone={item.status === "resolved" ? "success" : "warning"}>
            {item.status === "resolved" ? copy.resolved : copy.pending}
          </PearlBadge>
          <span className={css.small}>
            {item.kind === "SWAP" ? copy.swp : copy.lesson}
            {item.openedAt && (
              <>
                {" "}
                · <TrustTime value={item.openedAt} />
              </>
            )}
          </span>
        </div>
        <h2 className={css.detailTitle}>{disputeTitle(item)}</h2>
        <div className={css.people} aria-label={copy.participants}>
          {people.map((person, index) => {
            const role =
              item.kind === "SWAP"
                ? index === 0
                  ? copy.initiator
                  : copy.partner
                : index === 0
                  ? copy.learner
                  : copy.teacher;
            const lesson = item.lessons.find(
              ({ teacher }) => teacher === person.name,
            );
            return (
              <div className={css.person} key={index}>
                <div className={css.personHeader}>
                  <ArtPortrait
                    name={person.name}
                    image={person.avatar}
                    synthetic={person.synthetic}
                  />
                  <div className={css.personTitle}>
                    <strong>{person.name}</strong>
                    <span className={css.small}>{role}</span>
                  </div>
                </div>
                <div className={css.personsMeta}>
                  {lesson && (
                    <span className={css.skill}>
                      <SkillIcon skill={lesson.skill} />{" "}
                      {presentedLessonTitle(lesson.skill)}
                    </span>
                  )}
                  {person.held !== undefined && (
                    <span className={css.small}>
                      {copy.reserved}{" "}
                      <strong className={css.money}>{person.held} SC</strong>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </article>

      {detail.error && (
        <TrustLoadState error={detail.error} refresh={detail.refresh} />
      )}

      <section className={`${css.surface} ${css.detailSection}`}>
        <header className={css.sectionHead}>
          <div>
            <h2>{copy.serverFacts}</h2>
            <p className={css.small}>
              {copy.completedLessons} · {confirmed}/{item.lessons.length}
            </p>
          </div>
          {item.kind === "SWAP" && (
            <div className={css.trustMark}>
              <TrustCircle
                confirmed={confirmed}
                total={item.lessons.length}
                showCount={false}
                label={t("demoDisputeSwap")}
              />
            </div>
          )}
        </header>
        <ul className={css.entries}>
          {item.lessons.map((lesson) => (
            <li className={css.entry} key={lesson.id}>
              <div>
                <strong className={css.skill}>
                  <SkillIcon skill={lesson.skill} />{" "}
                  {presentedLessonTitle(lesson.skill)}
                </strong>
                <p className={css.small}>
                  {lesson.teacher} ·{" "}
                  <time dateTime={lesson.startsAt}>
                    {formatKazakhstanTime(new Date(lesson.startsAt), language)}
                  </time>
                </p>
              </div>
              <PearlBadge
                tone={
                  lesson.status === "confirmed"
                    ? "success"
                    : lesson.status === "awaiting"
                      ? "warning"
                      : "neutral"
                }
              >
                {t(demoSessionStatusLabel[lesson.status])}
              </PearlBadge>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${css.surface} ${css.detailSection}`}>
        <h2>{copy.evidence}</h2>
        {item.dispute?.reason && (
          <div className={css.evidenceBlock}>
            <h3>{copy.statement}</h3>
            <blockquote>{item.dispute.reason}</blockquote>
          </div>
        )}
        <div className={css.evidenceBlock}>
          <h3>{copy.attached}</h3>
          <p className={css.small}>{copy.noAttachments}</p>
        </div>
      </section>

      <section className={`${css.surface} ${css.detailSection}`}>
        <h2>{copy.timeline}</h2>
        {history?.length ? (
          <ol className={css.timeline}>
            {history.map(({ id: eventId, event, occurredAt }) => (
              <li key={eventId}>
                <div>
                  <strong>
                    {t(historyLabels[event as keyof typeof historyLabels])}
                  </strong>{" "}
                  <TrustTime value={occurredAt} />
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className={css.small}>{copy.noTimeline}</p>
        )}
      </section>

      {item.status === "resolved" ? (
        <RecordedDecision item={item} />
      ) : detail.data && !detail.error ? (
        <DecisionPanel
          key={item.id}
          item={item}
          endpoint={endpoint}
          onSaved={(updated) => {
            setSaved(updated);
            detail.refresh();
            onUpdate();
          }}
          onChanged={() => {
            detail.refresh();
            onUpdate();
          }}
        />
      ) : null}
    </>
  );
}

function Ledger({
  rows,
  parties,
}: {
  rows: TrustLedger[];
  parties: TrustDispute["parties"];
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const numbers = new Intl.NumberFormat(intlLocale[language]);
  return (
    <div className={css.ledger}>
      {rows.map((row) => (
        <section className={css.ledgerPerson} key={row.side}>
          <h3>{parties[row.side === "initiator" ? 0 : 1]}</h3>
          <dl className={css.ledgerRows}>
            <div>
              <dt>{copy.reserved}</dt>
              <dd>{numbers.format(row.reserved)} SC</dd>
            </div>
            <div>
              <dt>{copy.returned}</dt>
              <dd>{numbers.format(row.returned)} SC</dd>
            </div>
            {row.transfer !== 0 && (
              <div>
                <dt>{row.transfer > 0 ? copy.amountIn : copy.amountOut}</dt>
                <dd>{numbers.format(Math.abs(row.transfer))} SC</dd>
              </div>
            )}
            {row.bonus > 0 && (
              <div>
                <dt>{copy.bonus}</dt>
                <dd>{numbers.format(row.bonus)} SC</dd>
              </div>
            )}
          </dl>
        </section>
      ))}
    </div>
  );
}

function RecordedDecision({ item }: { item: TrustDispute }) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const label = useDecisionLabel(item);
  return (
    <section className={`${css.detailSection} ${css.surface} ${css.outcome}`}>
      <h2>{copy.decisionSaved}</h2>
      <div className={css.entry}>
        {item.dispute?.decision && (
          <strong>{label(item.dispute.decision)}</strong>
        )}
        <span className={css.small}>
          <TrustTime value={item.resolvedAt} />
          {item.resolvedAt && " · "}
          {item.reviewer ?? copy.noReviewer}
        </span>
      </div>
      {item.dispute?.note && (
        <p className={css.reviewNote}>{item.dispute.note}</p>
      )}
      <h2>{copy.financial}</h2>
      {item.financialResult?.length ? (
        <Ledger parties={item.parties} rows={item.financialResult} />
      ) : (
        <p className={css.small}>{copy.emptyFinancial}</p>
      )}
    </section>
  );
}

function DecisionPanel({
  item,
  endpoint,
  onSaved,
  onChanged,
}: {
  item: TrustDispute;
  endpoint: string;
  onSaved: (item: TrustDispute) => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const t = useExchangeCopy();
  const label = useDecisionLabel(item);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const [decision, setDecision] = useState<DemoDisputeDecision>();
  const [noShowLessonId, setNoShowLessonId] = useState("");
  const [preview, setPreview] = useState<DemoDecisionPreview>();
  const [note, setNote] = useState("");
  const [error, setError] = useState<"stale" | "unavailable">();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const choices =
    item.kind === "SWAP"
      ? demoDisputeDecisions
      : (["refund_all", "fulfill"] as const);
  const noShowOptions = item.lessons.filter(
    ({ canVerifyNoShow }) => canVerifyNoShow,
  );
  const verifiedNoShow =
    decision && decision !== "fulfill"
      ? noShowLessonId || undefined
      : undefined;

  async function loadPreview() {
    if (!decision || busy.current) return;
    busy.current = true;
    setLoading(true);
    setPreview(undefined);
    setError(undefined);
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    const query = new URLSearchParams({ decision });
    if (verifiedNoShow) query.set("noShowLessonId", verifiedNoShow);
    try {
      const response = await fetch(`${endpoint}?${query}`, {
        cache: "no-store",
      });
      if (response.status === 409) {
        setError("stale");
        onChanged();
      } else if (!response.ok) {
        setError("unavailable");
      } else {
        const result: DisputeDetail = await response.json();
        setPreview(result.preview);
        if (result.preview?.reason === "changed") onChanged();
      }
    } catch {
      setError("unavailable");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !decision ||
      !preview?.allowed ||
      !preview.token ||
      note.trim().length < 5 ||
      busy.current
    )
      return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          note: note.trim(),
          noShowLessonId: verifiedNoShow,
          previewToken: preview.token,
        }),
      });
      if (response.status === 409 || response.status === 403) {
        setPreview(undefined);
        setError("stale");
        onChanged();
      } else if (!response.ok) {
        setError("unavailable");
      } else {
        const result: DisputeDetail = await response.json();
        dialog.current?.close();
        onSaved(result.dispute);
      }
    } catch {
      setError("unavailable");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const reason =
    error === "stale" || preview?.reason === "changed"
      ? copy.previewStale
      : error === "unavailable"
        ? copy.previewUnavailable
        : preview?.allowed === false
          ? copy.decisionUnavailable
          : undefined;

  return (
    <section className={`${css.surface} ${css.detailSection}`}>
      <h2>{copy.decision}</h2>
      <p className={css.help}>{copy.decisionHelp}</p>
      <div className={css.caseForm}>
        <fieldset className={css.options}>
          <legend>{copy.chooseDecision}</legend>
          {choices.map((value) => {
            const unavailable = item.availableDecisions?.[value] === false;
            return (
              <label className={css.option} key={value}>
                <input
                  type="radio"
                  name={`trust-decision-${item.id}`}
                  value={value}
                  disabled={unavailable}
                  checked={decision === value}
                  onChange={() => {
                    setDecision(value);
                    setPreview(undefined);
                  }}
                />
                <span>
                  {label(value)}
                  {unavailable && <small>{copy.decisionUnavailable}</small>}
                </span>
              </label>
            );
          })}
        </fieldset>
        {decision && decision !== "fulfill" && noShowOptions.length > 0 && (
          <label className={css.field}>
            {t("demoExchangeRecordNoShow")}
            <select
              value={noShowLessonId}
              onChange={(event) => setNoShowLessonId(event.currentTarget.value)}
            >
              <option value="">{t("demoExchangeNoVerifiedNoShow")}</option>
              {noShowOptions.map(({ id, skill, teacher }) => (
                <option key={id} value={id}>
                  {presentedLessonTitle(skill)} · {teacher}
                </option>
              ))}
            </select>
          </label>
        )}
        <PearlButton
          variant="primary"
          onClick={() => void loadPreview()}
          disabled={
            !decision ||
            loading ||
            item.availableDecisions?.[decision] === false
          }
        >
          {copy.preview} <ArrowRight size={18} aria-hidden />
        </PearlButton>
      </div>
      <dialog
        ref={dialog}
        className={css.previewDialog}
        aria-labelledby="trust-preview-title"
        onCancel={(event) => {
          if (saving) event.preventDefault();
        }}
      >
        <header className={css.previewHead}>
          <div>
            <h2 id="trust-preview-title" className={css.previewTitle}>
              {copy.preview}
            </h2>
            {decision && <p className={css.previewHelp}>{label(decision)}</p>}
          </div>
          <PearlButton
            variant="quiet"
            disabled={saving}
            aria-label={copy.close}
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden size={21} />
          </PearlButton>
        </header>
        <form
          className={css.previewForm}
          onSubmit={(event) => void resolve(event)}
        >
          {loading && (
            <p role="status" className={css.notice}>
              {copy.previewPending}
            </p>
          )}
          {reason && (
            <p role="alert" className={`${css.notice} ${css.error}`}>
              {reason}
            </p>
          )}
          {preview?.allowed && preview.token && (
            <>
              <p className={css.previewHelp}>{copy.previewHelp}</p>
              {preview.parties?.length ? (
                <Ledger parties={item.parties} rows={preview.parties} />
              ) : null}
              <div className={css.entry}>
                <span>{copy.availableAfter}</span>
                <PearlBadge tone="success">{copy.resolved}</PearlBadge>
              </div>
              <p className={css.previewFoot}>{copy.notification}</p>
              <label className={css.field}>
                {copy.reason}
                <textarea
                  required
                  minLength={5}
                  maxLength={280}
                  value={note}
                  disabled={saving}
                  onChange={(event) => setNote(event.currentTarget.value)}
                />
              </label>
            </>
          )}
          <div className={css.actionBar}>
            <PearlButton
              variant="secondary"
              disabled={saving}
              onClick={() => dialog.current?.close()}
            >
              {copy.cancel}
            </PearlButton>
            {preview?.allowed && preview.token ? (
              <PearlButton
                type="submit"
                variant="primary"
                busy={saving}
                disabled={note.trim().length < 5}
              >
                {saving ? t("demoDisputeSaving") : copy.confirm}
              </PearlButton>
            ) : reason ? (
              <PearlButton variant="primary" onClick={() => void loadPreview()}>
                {copy.retry}
              </PearlButton>
            ) : null}
          </div>
        </form>
      </dialog>
    </section>
  );
}
