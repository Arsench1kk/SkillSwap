"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronRight,
  ClipboardCheck,
  History,
  MessageCircle,
  ShieldAlert,
  X,
} from "lucide-react";
import { PearlBadge, PearlButton } from "@/components/pearl/primitives";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import { useTranslations } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";
import styles from "./demo-workspace.module.css";
import { ArtPortrait, SkillIcon } from "./demo-art";
import { disputeTitle, useDecisionLabel } from "./demo-disputes";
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
  type TrustReview,
} from "./trust-center-ui";
import css from "./trust-center.module.css";

const reasons = {
  misleading: "demoTrustMisleading",
  inappropriate: "demoTrustInappropriate",
  other: "demoTrustOther",
} as const;

type Review = {
  id: string;
  kind: "skill" | "report";
  subject: string;
  state: "pending" | "approved" | "dismissed";
  profileName: string;
};

export function DemoTrustForm({
  profileId,
  skills,
}: {
  profileId?: string;
  skills?: string[];
}) {
  const t = useTranslations();
  const [state, setState] = useState<"idle" | "pending" | "success" | "error">(
    "idle",
  );
  const [reviews, setReviews] = useState<Review[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (profileId) return;
    const controller = new AbortController();
    void fetch("/api/demo/trust", { signal: controller.signal })
      .then(async (response) => {
        if (response.ok && !controller.signal.aborted)
          setReviews((await response.json()).reviews);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [profileId, version]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "pending") return;
    const subject = new FormData(event.currentTarget).get("subject");
    setState("pending");
    try {
      const response = await fetch("/api/demo/trust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          profileId
            ? { kind: "report", profileId, reason: subject }
            : { kind: "skill", skill: subject },
        ),
      });
      if (!response.ok) throw new Error();
      setState("success");
      setVersion((value) => value + 1);
    } catch {
      setState("error");
    }
  }

  return (
    <details className={styles.profileDetails}>
      <summary>{t(profileId ? "demoTrustReport" : "demoTrustRequest")}</summary>
      {!profileId && <p className={styles.subtle}>{t("demoTrustDemoHint")}</p>}
      <form onSubmit={(event) => void submit(event)}>
        <label className={fields.field}>
          {t(profileId ? "demoTrustReason" : "demoTrustSkill")}
          <select name="subject" required disabled={state === "pending"}>
            {profileId
              ? Object.entries(reasons).map(([code, key]) => (
                  <option key={code} value={code}>
                    {t(key)}
                  </option>
                ))
              : skills?.map((skill) => (
                  <option key={skill} value={skill}>
                    {skill}
                  </option>
                ))}
          </select>
        </label>
        <button
          type="submit"
          className={styles.secondary}
          disabled={state === "pending"}
        >
          {t(profileId ? "demoTrustReport" : "demoTrustRequest")}
        </button>
        {state === "success" && <p role="status">{t("demoTrustSent")}</p>}
        {state === "error" && <p role="alert">{t("demoTrustError")}</p>}
      </form>
      {!profileId && reviews.some(({ kind }) => kind === "skill") && (
        <ul className={styles.skillList}>
          {reviews
            .filter(({ kind }) => kind === "skill")
            .map((review) => (
              <li key={review.id}>
                {review.subject} ·{" "}
                {t(
                  review.state === "pending"
                    ? "demoTrustPending"
                    : review.state === "approved"
                      ? "demoTrustVerified"
                      : "demoTrustDeclined",
                )}
              </li>
            ))}
        </ul>
      )}
    </details>
  );
}

type ReviewData = {
  reviews: TrustReview[];
};

type DisputeData = {
  disputes: TrustDispute[];
};

type Task =
  | { type: "dispute"; item: TrustDispute }
  | { type: "review"; item: TrustReview };

const reviewEndpoint = "/api/demo/trust?queue=1&history=1";
const disputeEndpoint = "/api/demo/disputes";

function sortRecent(items: Task[], resolved: boolean) {
  function date(task: Task) {
    if (resolved) return task.item.resolvedAt;
    return task.type === "dispute"
      ? (task.item.openedAt ?? task.item.createdAt)
      : task.item.createdAt;
  }
  return items
    .slice()
    .sort((a, b) => (date(b) ?? "").localeCompare(date(a) ?? ""));
}

export function DemoTrustQueue() {
  const scope = useSearchParams().get("section");
  if (scope === "profiles") return <ReviewQueue kind="skill" />;
  if (scope === "reports") return <ReviewQueue kind="report" />;
  if (scope === "history") return <DecisionHistory />;
  return <TrustOverview />;
}

function TrustOverview() {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const reviews = useTrustData<ReviewData>(reviewEndpoint);
  const disputes = useTrustData<DisputeData>(disputeEndpoint);
  const available =
    reviews.data && disputes.data && !reviews.error && !disputes.error;
  const openDisputes =
    disputes.data?.disputes.filter(({ status }) => status === "disputed") ?? [];
  const openReviews =
    reviews.data?.reviews.filter(({ state }) => state === "pending") ?? [];
  const metrics = available
    ? ([
        {
          label: copy.openDisputes,
          count: openDisputes.length,
          to: "disputes",
          icon: ShieldAlert,
        },
        {
          label: copy.pendingReviews,
          count: openReviews.filter(({ kind }) => kind === "skill").length,
          to: "profiles",
          icon: ClipboardCheck,
        },
        {
          label: copy.pendingReports,
          count: openReviews.filter(({ kind }) => kind === "report").length,
          to: "reports",
          icon: MessageCircle,
        },
        {
          label: copy.resolved,
          count:
            reviews.data!.reviews.filter(({ state }) => state !== "pending")
              .length +
            disputes.data!.disputes.filter(
              ({ status }) => status === "resolved",
            ).length,
          to: "history",
          icon: History,
        },
      ] as const)
    : [];
  const tasks = sortRecent(
    [
      ...openDisputes.map((item) => ({ type: "dispute" as const, item })),
      ...openReviews.map((item) => ({ type: "review" as const, item })),
    ],
    false,
  ).slice(0, 8);

  return (
    <div className={css.page}>
      <TrustHeading title={copy.name} description={copy.overviewHelp} />
      {available ? (
        <>
          <ul className={css.metrics}>
            {metrics.map(({ count, label, to, icon: Icon }) => (
              <li key={to}>
                <Link href={trustHref(to)} className={css.metric}>
                  <Icon size={20} aria-hidden />
                  <strong>
                    {new Intl.NumberFormat(intlLocale[language]).format(count)}
                  </strong>
                  <span>{label}</span>
                </Link>
              </li>
            ))}
          </ul>
          {tasks.length ? (
            <section
              className={css.surface}
              aria-labelledby="trust-recent-title"
            >
              <header className={`${css.sectionHead} ${css.overviewHeader}`}>
                <h2 id="trust-recent-title">{copy.recent}</h2>
              </header>
              <ul className={css.overviewList}>
                {tasks.map((task) => (
                  <li key={task.item.id}>
                    {task.type === "dispute" ? (
                      <QuickRow
                        title={disputeTitle(task.item)}
                        label={copy.disputeCategory}
                        date={task.item.openedAt}
                        href={trustHref("disputes", task.item.id)}
                      />
                    ) : (
                      <QuickRow
                        title={task.item.profileName}
                        label={
                          task.item.kind === "skill"
                            ? copy.skillCategory
                            : copy.reportCategory
                        }
                        date={task.item.createdAt}
                        href={trustHref(
                          task.item.kind === "skill" ? "profiles" : "reports",
                          task.item.id,
                        )}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <TrustState
              state="empty"
              title={copy.caughtUp}
              description={copy.caughtUpHelp}
            />
          )}
        </>
      ) : (
        <TrustLoadState
          error={reviews.error ?? disputes.error}
          refresh={() => {
            reviews.refresh();
            disputes.refresh();
          }}
        />
      )}
    </div>
  );
}

function QuickRow({
  title,
  label,
  date,
  href,
}: {
  title: string;
  label: string;
  date?: string;
  href: string;
}) {
  return (
    <Link href={href} className={css.quickListRow} prefetch={false}>
      <strong className={css.quickTitle}>{title}</strong>
      <span className={css.small}>{label}</span>
      <TrustTime value={date} />
      <ChevronRight size={17} aria-hidden className={css.rowArrow} />
    </Link>
  );
}

function useReviewSubject(review: TrustReview) {
  const { language, translate: t } = useLanguage();
  const copy = trustCopy[language];
  if (review.kind === "skill") return review.subject;
  if (review.source === "message") return copy.sourceMessage;
  return t(reasons[review.subject as keyof typeof reasons] ?? "demoTrustOther");
}

function ReviewQueue({ kind }: { kind: "skill" | "report" }) {
  const id = useSearchParams().get("case");
  const section = kind === "skill" ? "profiles" : "reports";
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const reviews = useTrustData<ReviewData>(reviewEndpoint);
  const available = reviews.data?.reviews.filter((item) => item.kind === kind);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<
    "pending" | "all" | "approved" | "dismissed"
  >("all");
  const needle = query.trim().toLocaleLowerCase(intlLocale[language]);
  const visible = available?.filter(
    (review) =>
      (status === "all" || review.state === status) &&
      (!needle ||
        [
          review.id,
          review.profileName,
          review.kind === "skill" && review.subject,
        ]
          .join(" ")
          .toLocaleLowerCase(intlLocale[language])
          .includes(needle)),
  );
  const selected = available?.find((item) => item.id === id);
  const title = section === "profiles" ? copy.profiles : copy.reports;
  const description =
    section === "profiles" ? copy.profilesHelp : copy.reportsHelp;

  return (
    <div className={css.page}>
      <TrustHeading title={title} description={description} />
      <div className={css.split} data-case={Boolean(id)}>
        <TrustBack href={trustHref(section)} />
        <section className={css.queue} aria-label={title}>
          {reviews.data ? (
            <div className={css.surface}>
              <TrustFilter
                query={query}
                onQuery={setQuery}
                status={status}
                onStatus={setStatus}
                options={[
                  { value: "all", label: copy.all },
                  { value: "pending", label: copy.pending },
                  { value: "approved", label: copy.approved },
                  { value: "dismissed", label: copy.dismissed },
                ]}
              />
              {reviews.error && (
                <TrustLoadState
                  error={reviews.error}
                  refresh={reviews.refresh}
                />
              )}
              {visible?.length ? (
                <ul className={css.queueList}>
                  {visible.map((review) => (
                    <ReviewQueueItem
                      key={review.id}
                      href={trustHref(section, review.id)}
                      selected={review.id === id}
                      review={review}
                    />
                  ))}
                </ul>
              ) : (
                <TrustState
                  state="empty"
                  title={available?.length ? copy.searchEmpty : copy.caughtUp}
                  description={
                    available?.length ? undefined : copy.caughtUpHelp
                  }
                />
              )}
            </div>
          ) : (
            <TrustLoadState error={reviews.error} refresh={reviews.refresh} />
          )}
        </section>
        <div className={css.detail}>
          {selected ? (
            <ReviewDetail
              key={selected.id}
              review={selected}
              onUpdate={reviews.refresh}
            />
          ) : id ? (
            <TrustLoadState
              error={reviews.error ?? (reviews.data ? "missing" : undefined)}
              refresh={reviews.refresh}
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

function ReviewQueueItem({
  review,
  href,
  selected,
}: {
  review: TrustReview;
  href: string;
  selected: boolean;
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const subject = useReviewSubject(review);
  return (
    <TrustQueueItem
      href={href}
      selected={selected}
      title={review.profileName}
      detail={subject}
      date={review.createdAt}
      status={copy[review.state]}
      tone={
        review.state === "approved"
          ? "success"
          : review.state === "pending"
            ? "warning"
            : "neutral"
      }
      mark={
        <ArtPortrait
          name={review.profileName}
          image={review.profileAvatarUrl}
          synthetic={review.synthetic}
          size="sm"
        />
      }
    />
  );
}

function ReviewDetail({
  review,
  onUpdate,
}: {
  review: TrustReview;
  onUpdate: () => void;
}) {
  const { language, translate: t } = useLanguage();
  const copy = trustCopy[language];
  const subject = useReviewSubject(review);
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [note, setNote] = useState("");
  const [intent, setIntent] = useState<"approved" | "dismissed" | null>(null);
  const [error, setError] = useState<"changed" | "unavailable">();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const title =
    review.kind === "skill"
      ? subject
      : review.source === "message"
        ? copy.sourceMessage
        : copy.sourceProfile;
  const confirmLabel =
    review.kind === "skill" ? copy.approve : copy.acknowledgeReport;
  const dismissLabel =
    review.kind === "skill" ? copy.dismiss : copy.dismissReport;
  const portfolio = review.portfolio?.filter(({ url }) => {
    try {
      return ["https:", "http:"].includes(new URL(url).protocol);
    } catch {
      return false;
    }
  });

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !intent ||
      review.state !== "pending" ||
      review.canReview === false ||
      inFlight.current
    )
      return;
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch("/api/demo/trust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "review",
          id: review.id,
          decision: intent,
          note: note.trim() || undefined,
        }),
      });
      if (!response.ok) {
        setError(response.status === 409 ? "changed" : "unavailable");
        if (response.status === 409) onUpdate();
        return;
      }
      setSaved(true);
      dialog.current?.close();
      onUpdate();
    } catch {
      setError("unavailable");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function choose(next: "approved" | "dismissed") {
    setError(undefined);
    setIntent(next);
    dialog.current?.showModal();
  }

  return (
    <>
      <article className={`${css.surface} ${css.detailHead}`}>
        <div className={css.detailHeadingRow}>
          <PearlBadge
            tone={
              review.state === "pending"
                ? "warning"
                : review.state === "approved"
                  ? "success"
                  : "neutral"
            }
          >
            {copy[review.state]}
          </PearlBadge>
          <span className={css.small}>
            <TrustTime value={review.createdAt} />
          </span>
        </div>
        <div className={css.reviewTitle}>
          <ArtPortrait
            name={review.profileName}
            image={review.profileAvatarUrl}
            synthetic={review.synthetic}
          />
          <div>
            <h2 className={css.detailTitle}>{review.profileName}</h2>
            <div className={css.skill}>
              {review.kind === "skill" && <SkillIcon skill={review.subject} />}
              {title}
            </div>
          </div>
        </div>
      </article>
      <section className={`${css.surface} ${css.detailSection}`}>
        <h2>{copy.evidence}</h2>
        {review.kind === "skill" ? (
          <>
            {review.skillLevel && (
              <p className={css.small}>
                {t(
                  {
                    beginner: "demoProfileBeginner",
                    intermediate: "demoProfileIntermediate",
                    advanced: "demoProfileAdvanced",
                  }[review.skillLevel] as
                    | "demoProfileBeginner"
                    | "demoProfileIntermediate"
                    | "demoProfileAdvanced",
                )}
              </p>
            )}
            <div className={css.evidenceBlock}>
              <h3>{copy.profileEvidence}</h3>
              {portfolio?.length ? (
                <ul className={css.materials}>
                  {portfolio.map(({ url, title: name, description }, index) => (
                    <li key={index}>
                      <a href={url} target="_blank" rel="noreferrer">
                        {name}
                      </a>
                      {description && (
                        <p className={css.small}>{description}</p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={css.small}>{copy.noPortfolio}</p>
              )}
            </div>
          </>
        ) : (
          <div className={css.evidenceBlock}>
            <h3>{copy.statements}</h3>
            <blockquote>
              {review.source === "message" ? review.subject : subject}
            </blockquote>
            {review.source === "message" && (
              <p className={css.small}>{copy.messageScope}</p>
            )}
          </div>
        )}
      </section>
      <section className={`${css.surface} ${css.detailSection}`}>
        <h2>{copy.decision}</h2>
        {review.state === "pending" && !saved ? (
          review.canReview === false ? (
            <p className={css.small}>{copy.reviewConflict}</p>
          ) : (
            <div className={css.actionBar}>
              <PearlButton
                variant="secondary"
                onClick={() => choose("dismissed")}
              >
                {dismissLabel}
              </PearlButton>
              <PearlButton variant="primary" onClick={() => choose("approved")}>
                {confirmLabel}
              </PearlButton>
            </div>
          )
        ) : (
          <>
            <p role={saved ? "status" : undefined}>{copy.decisionSaved}</p>
            <p className={css.small}>
              <TrustTime value={review.resolvedAt} />
              {review.resolvedAt && " · "}
              {review.reviewer ?? copy.noReviewer}
            </p>
            {review.note && (
              <blockquote className={css.reviewNote}>{review.note}</blockquote>
            )}
          </>
        )}
      </section>
      <dialog
        ref={dialog}
        className={css.previewDialog}
        aria-labelledby="trust-review-confirm-title"
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <header className={css.previewHead}>
          <div>
            <h2 id="trust-review-confirm-title" className={css.previewTitle}>
              {intent === "dismissed" ? dismissLabel : confirmLabel}
            </h2>
            <p className={css.previewHelp}>
              {review.profileName} · {title}
            </p>
          </div>
          <PearlButton
            variant="quiet"
            aria-label={copy.close}
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            <X size={21} aria-hidden />
          </PearlButton>
        </header>
        <form
          className={css.previewForm}
          onSubmit={(event) => void resolve(event)}
        >
          <label className={css.field}>
            {copy.reviewReason}
            <textarea
              minLength={5}
              maxLength={280}
              value={note}
              disabled={pending}
              onChange={(event) => setNote(event.currentTarget.value)}
            />
          </label>
          {error && (
            <p role="alert" className={`${css.notice} ${css.error}`}>
              {error === "changed"
                ? copy.previewStale
                : copy.previewUnavailable}
            </p>
          )}
          <div className={css.actionBar}>
            <PearlButton
              variant="secondary"
              disabled={pending}
              onClick={() => dialog.current?.close()}
            >
              {copy.cancel}
            </PearlButton>
            <PearlButton
              type="submit"
              variant="primary"
              busy={pending}
              disabled={
                review.state !== "pending" ||
                (note.trim().length > 0 && note.trim().length < 5)
              }
            >
              {copy.confirm}
            </PearlButton>
          </div>
        </form>
      </dialog>
    </>
  );
}

function DecisionHistory() {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const reviews = useTrustData<ReviewData>(reviewEndpoint);
  const disputes = useTrustData<DisputeData>(disputeEndpoint);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "dispute" | "skill" | "report">(
    "all",
  );
  const needle = query.trim().toLocaleLowerCase(intlLocale[language]);
  const items = sortRecent(
    [
      ...(
        disputes.data?.disputes.filter(
          ({ status: state }) => state === "resolved",
        ) ?? []
      ).map((item) => ({ type: "dispute" as const, item })),
      ...(
        reviews.data?.reviews.filter(({ state }) => state !== "pending") ?? []
      ).map((item) => ({ type: "review" as const, item })),
    ],
    true,
  );
  const visible = items.filter((task) => {
    const kind = task.type === "dispute" ? task.type : task.item.kind;
    const title =
      task.type === "dispute" ? disputeTitle(task.item) : task.item.profileName;
    return (
      (status === "all" || kind === status) &&
      (!needle ||
        [title, task.item.id]
          .join(" ")
          .toLocaleLowerCase(intlLocale[language])
          .includes(needle))
    );
  });

  return (
    <div className={css.page}>
      <TrustHeading title={copy.history} description={copy.historyHelp} />
      {!reviews.data || !disputes.data || reviews.error || disputes.error ? (
        <TrustLoadState
          error={reviews.error ?? disputes.error}
          refresh={() => {
            reviews.refresh();
            disputes.refresh();
          }}
        />
      ) : (
        <section className={css.surface} aria-label={copy.history}>
          <TrustFilter
            query={query}
            onQuery={setQuery}
            status={status}
            onStatus={setStatus}
            options={[
              { value: "all", label: copy.all },
              { value: "dispute", label: copy.disputeCategory },
              { value: "skill", label: copy.skillCategory },
              { value: "report", label: copy.reportCategory },
            ]}
          />
          {visible.length ? (
            <ul className={css.queueList}>
              {visible.map((task) => (
                <li key={task.item.id} className={css.historyItem}>
                  {task.type === "dispute" ? (
                    <DisputeHistoryRow item={task.item} />
                  ) : (
                    <HistoryRow
                      href={trustHref(
                        task.item.kind === "skill" ? "profiles" : "reports",
                        task.item.id,
                      )}
                      title={task.item.profileName}
                      label={
                        task.item.kind === "skill"
                          ? copy.skillCategory
                          : copy.reportCategory
                      }
                      reviewer={task.item.reviewer}
                      status={copy[task.item.state]}
                      note={task.item.note}
                      resolvedAt={task.item.resolvedAt}
                    />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <TrustState
              state="empty"
              title={items.length ? copy.searchEmpty : copy.caughtUp}
            />
          )}
        </section>
      )}
    </div>
  );
}

function DisputeHistoryRow({ item }: { item: TrustDispute }) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  const decision = useDecisionLabel(item);
  return (
    <HistoryRow
      href={trustHref("disputes", item.id)}
      title={disputeTitle(item)}
      label={copy.disputeCategory}
      status={
        item.dispute?.decision ? decision(item.dispute.decision) : copy.resolved
      }
      note={item.dispute?.note ?? undefined}
      reviewer={item.reviewer}
      resolvedAt={item.resolvedAt}
    />
  );
}

function HistoryRow({
  href,
  title,
  label,
  status,
  note,
  reviewer,
  resolvedAt,
}: {
  href: string;
  title: string;
  label: string;
  status: string;
  note?: string;
  reviewer?: string;
  resolvedAt?: string;
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  return (
    <>
      <QuickRow href={href} title={title} label={label} date={resolvedAt} />
      <strong>{status}</strong>
      <span className={css.small}>
        {reviewer ?? copy.noReviewer}
        {!resolvedAt ? ` · ${copy.noTime}` : ""}
      </span>
      <p className={css.reviewNote}>{note ?? copy.noReason}</p>
    </>
  );
}
