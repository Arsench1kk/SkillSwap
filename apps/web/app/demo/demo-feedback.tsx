"use client";

import { Avatar, PearlButton } from "@/components/pearl/primitives";
import { ArrowLeft, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import { demoSessionRoomHref } from "./demo-sessions";
import { DemoLearning } from "./demo-learning";
import styles from "./demo-feedback.module.css";
import workspace from "./demo-workspace.module.css";

type Feedback = {
  useful: number;
  trust: number;
  outcome: string;
  publicReview: boolean;
};

type FeedbackPage = {
  feedback: Feedback | null;
  canReview: boolean;
  learner: boolean;
  partner: string;
  skill: string;
};

type LoadResult = FeedbackPage | { error: "unavailable" | "forbidden" };

const copy = {
  title: ["How did it go?", "Как прошло занятие?", "Сабақ қалай өтті?"],
  confirmed: ["Lesson confirmed", "Занятие подтверждено", "Сабақ расталды"],
  add: ["Add a comment", "Добавить комментарий", "Пікір қосу"],
  saved: [
    "Thank you for sharing your feedback.",
    "Спасибо, что поделились впечатлением.",
    "Пікіріңізбен бөліскеніңізге рақмет.",
  ],
  details: ["Your feedback", "Ваш отзыв", "Сіздің пікіріңіз"],
} as const;
const scores = [1, 2, 3, 4, 5] as const;

export function DemoFeedback({
  liveAi,
  exchangeId,
  lessonId,
}: {
  liveAi: boolean;
  exchangeId: string;
  lessonId: string;
}) {
  return (
    <FeedbackPageContent
      key={`${exchangeId}/${lessonId}`}
      liveAi={liveAi}
      exchangeId={exchangeId}
      lessonId={lessonId}
    />
  );
}

function FeedbackPageContent({
  liveAi,
  exchangeId,
  lessonId,
}: {
  liveAi: boolean;
  exchangeId: string;
  lessonId: string;
}) {
  const scope = useSearchParams().get("scope");
  const { language, translate: t } = useLanguage();
  const [result, setResult] = useState<LoadResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [useful, setUseful] = useState<number | null>(null);
  const [trust, setTrust] = useState<number | null>(null);
  const [outcome, setOutcome] = useState("");
  const [publicReview, setPublicReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const savedHeading = useRef<HTMLHeadingElement>(null);
  const endpoint = `/api/demo/feedback?${new URLSearchParams({ exchange: exchangeId, lesson: lessonId })}`;
  const page = result && "feedback" in result ? result : null;
  const saved = page?.feedback ?? null;
  const numbers = new Intl.NumberFormat(intlLocale[language]);
  const locale = language === "ru" ? 1 : language === "kk" ? 2 : 0;

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(endpoint, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          if (!controller.signal.aborted) {
            setResult({
              error: [401, 403, 404].includes(response.status)
                ? "forbidden"
                : "unavailable",
            });
          }
          return;
        }
        const loaded: FeedbackPage = await response.json();
        if (!controller.signal.aborted) setResult(loaded);
      } catch {
        if (!controller.signal.aborted) setResult({ error: "unavailable" });
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt, endpoint]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    if (saved) savedHeading.current?.focus();
  }, [saved]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      activeRequest.current ||
      useful === null ||
      trust === null ||
      !page?.canReview ||
      saved
    )
      return;

    const controller = new AbortController();
    activeRequest.current = controller;
    setSaving(true);
    setFailed(false);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          useful,
          trust,
          outcome: outcome.trim(),
          publicReview,
        }),
      });
      if (!response.ok) throw new Error();
      const updated: FeedbackPage = await response.json();
      if (!updated.feedback) throw new Error();
      if (!controller.signal.aborted) setResult(updated);
    } catch {
      if (controller.signal.aborted) return;
      try {
        const status = await fetch(endpoint, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes(status.status)) {
          setResult({ error: "forbidden" });
          return;
        }
        if (status.ok) {
          const updated: FeedbackPage = await status.json();
          if (controller.signal.aborted) return;
          if (updated.feedback || !updated.canReview) {
            setResult(updated);
            return;
          }
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      setFailed(true);
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <div className={styles.feedback}>
      <section className={styles.header} aria-labelledby="demo-feedback-title">
        <Link
          className={styles.roomLink}
          href={demoSessionRoomHref(exchangeId, lessonId, scope)}
        >
          <ArrowLeft size={17} aria-hidden="true" />
          {t("demoFeedbackBackRoom")}
        </Link>
        <h1 id="demo-feedback-title">
          {page?.canReview && !saved
            ? copy.title[locale]
            : t("demoFeedbackTitle")}
        </h1>
        {page && (
          <div className={styles.partner}>
            <Avatar name={page.partner} />
            <div>
              <strong>{page.partner}</strong>
              <p className={styles.skill}>{page.skill}</p>
              {(page.canReview || saved) && (
                <p className={styles.confirmed}>
                  <Check size={16} aria-hidden="true" />
                  {copy.confirmed[locale]}
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {result === null && (
        <section className={workspace.panel} role="status">
          <p>{t("demoFeedbackLoading")}</p>
        </section>
      )}

      {result && "error" in result && (
        <section className={workspace.panel}>
          <p role="alert">
            {t(
              result.error === "forbidden"
                ? "demoFeedbackUnavailable"
                : "demoFeedbackLoadError",
            )}
          </p>
          {result.error === "unavailable" && (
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
          )}
        </section>
      )}

      {page && !page.canReview && !saved && (
        <section
          className={workspace.panel}
          aria-labelledby="demo-feedback-closed"
        >
          <h2 id="demo-feedback-closed">{t("demoFeedbackClosed")}</h2>
          <p>{t("demoFeedbackRequiresConfirmation")}</p>
        </section>
      )}

      {page?.canReview && !saved && (
        <section aria-label={t("demoFeedbackRatingTitle")}>
          <form className={styles.flow} onSubmit={submit}>
            <div className={styles.ratings}>
              <RatingField
                name="useful"
                legend={t("demoFeedbackUsefulQuestion")}
                low={t("demoFeedbackLowUseful")}
                high={t("demoFeedbackHigh")}
                rating={useful}
                onChange={setUseful}
                display={(score) => numbers.format(score)}
                disabled={saving}
              />
              <RatingField
                name="trust"
                legend={t("demoFeedbackTrustQuestion")}
                low={t("demoFeedbackLowTrust")}
                high={t("demoFeedbackHigh")}
                rating={trust}
                onChange={setTrust}
                display={(score) => numbers.format(score)}
                disabled={saving}
              />
            </div>
            <details className={styles.comment}>
              <summary>
                {copy.add[locale]}
                <ChevronDown
                  className={styles.chevron}
                  size={16}
                  aria-hidden="true"
                />
              </summary>
              <div className={styles.field}>
                <label htmlFor="demo-feedback-outcome">
                  {t("demoFeedbackOutcome")}
                </label>
                <p id="demo-feedback-outcome-hint" className={styles.meta}>
                  {t("demoFeedbackOutcomeHint")}
                </p>
                <textarea
                  id="demo-feedback-outcome"
                  aria-describedby="demo-feedback-outcome-hint"
                  rows={3}
                  maxLength={280}
                  value={outcome}
                  disabled={saving}
                  onChange={(event) => setOutcome(event.currentTarget.value)}
                />
                {outcome.length >= 250 && (
                  <small className={styles.meta}>
                    {numbers.format(outcome.length)} / {numbers.format(280)}
                  </small>
                )}
              </div>
            </details>
            <div className={styles.privacy}>
              <label className={styles.sharing} htmlFor="demo-feedback-share">
                <input
                  id="demo-feedback-share"
                  type="checkbox"
                  aria-labelledby="demo-feedback-share-label"
                  aria-describedby="demo-feedback-sharing-hint"
                  checked={publicReview}
                  disabled={saving}
                  onChange={(event) =>
                    setPublicReview(event.currentTarget.checked)
                  }
                />
                <span id="demo-feedback-share-label">
                  {t("demoFeedbackShare")}
                </span>
              </label>
              <p id="demo-feedback-sharing-hint" className={styles.meta}>
                {t("demoFeedbackShareHint")}
              </p>
            </div>

            {failed && (
              <p className={styles.error} role="alert">
                {t("demoFeedbackSubmitError")}
              </p>
            )}
            <PearlButton
              variant="primary"
              type="submit"
              className={styles.action}
              busy={saving}
            >
              {t(saving ? "demoFeedbackSending" : "demoFeedbackSend")}
            </PearlButton>
          </form>
        </section>
      )}

      {saved && (
        <section className={styles.saved} aria-labelledby="demo-feedback-saved">
          <div className={styles.thanks}>
            <span className={styles.savedMark}>
              <Check size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id="demo-feedback-saved" tabIndex={-1} ref={savedHeading}>
                {t("demoFeedbackSaved")}
              </h2>
              <p>{copy.saved[locale]}</p>
            </div>
          </div>
          <details className={styles.savedDetails}>
            <summary>
              {copy.details[locale]}
              <ChevronDown
                className={styles.chevron}
                size={16}
                aria-hidden="true"
              />
            </summary>
            <div className={styles.savedContent}>
              <dl className={styles.scores}>
                <div>
                  <dt>{t("demoFeedbackUseful")}</dt>
                  <dd>{numbers.format(saved.useful)} / 5</dd>
                </div>
                <div>
                  <dt>{t("demoFeedbackTrust")}</dt>
                  <dd>{numbers.format(saved.trust)} / 5</dd>
                </div>
              </dl>
              {saved.outcome && (
                <div className={styles.savedOutcome}>
                  <h3>{t("demoFeedbackYourOutcome")}</h3>
                  <p>{saved.outcome}</p>
                </div>
              )}
              <p className={styles.meta}>
                {t(
                  saved.publicReview
                    ? "demoFeedbackSharedSummary"
                    : "demoFeedbackPrivateSummary",
                )}
              </p>
            </div>
          </details>
        </section>
      )}
      {saved && page?.learner && (
        <DemoLearning
          configured={liveAi}
          context={{ kind: "next", exchange: exchangeId, lesson: lessonId }}
        />
      )}
    </div>
  );
}

function RatingField({
  name,
  legend,
  low,
  high,
  rating,
  onChange,
  display,
  disabled,
}: {
  name: "useful" | "trust";
  legend: string;
  low: string;
  high: string;
  rating: number | null;
  onChange: (rating: number) => void;
  display: (rating: number) => string;
  disabled: boolean;
}) {
  const guideId = `demo-feedback-${name}-guide`;

  return (
    <fieldset
      className={styles.scale}
      disabled={disabled}
      aria-describedby={guideId}
    >
      <legend>{legend}</legend>
      <div className={styles.options}>
        {scores.map((score) => (
          <label key={score} className={styles.option}>
            <input
              type="radio"
              name={name}
              value={score}
              checked={score === rating}
              onChange={() => onChange(score)}
              required
            />
            <span>{display(score)}</span>
            {score === rating && (
              <Check
                className={styles.scoreMark}
                size={14}
                aria-hidden="true"
              />
            )}
          </label>
        ))}
      </div>
      <p id={guideId} className={styles.ends}>
        <span>{low}</span>
        <span>{high}</span>
      </p>
    </fieldset>
  );
}
