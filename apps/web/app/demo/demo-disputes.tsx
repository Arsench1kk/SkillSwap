"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoDispute } from "@/src/contracts/demo-exchanges";
import { formatKazakhstanTime } from "@/src/domain/time";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import { demoSessionStatusLabel } from "./demo-sessions";
import styles from "./demo-sessions.module.css";
import { useExchangeCopy } from "./demo-exchange-copy";
import workspace from "./demo-workspace.module.css";

type DisputeResult =
  { disputes: DemoDispute[] } | { error: "forbidden" | "unavailable" };
type Decision =
  "initiator_fulfilled" | "partner_fulfilled" | "refund_all" | "fulfill";

const decisionLabels = {
  initiator_fulfilled: "demoDisputePartyFulfilled",
  partner_fulfilled: "demoDisputePartyFulfilled",
  refund_all: "demoDisputeRefundAll",
  fulfill: "demoDisputeFulfill",
} as const;

function isDecision(value: string | null): value is Decision {
  return value !== null && Object.hasOwn(decisionLabels, value);
}

export function DemoDisputes() {
  const { translate: t } = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<DisputeResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch("/api/demo/disputes", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (!controller.signal.aborted) {
            setResult({
              error: response.status === 403 ? "forbidden" : "unavailable",
            });
          }
          return;
        }
        const loaded: { disputes: DemoDispute[] } = await response.json();
        if (!controller.signal.aborted) setResult(loaded);
      } catch {
        if (!controller.signal.aborted) setResult({ error: "unavailable" });
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt]);

  function refresh() {
    setResult(null);
    setAttempt((current) => current + 1);
  }

  function update(updated: DemoDispute) {
    setResult((current) =>
      current && "disputes" in current
        ? {
            disputes: current.disputes.map((dispute) =>
              dispute.id === updated.id ? updated : dispute,
            ),
          }
        : current,
    );
  }

  const disputes = result && "disputes" in result ? result.disputes : [];
  const pending = disputes.filter((item) => item.status === "disputed");
  const resolved = disputes.filter((item) => item.status === "resolved");

  return (
    <div className={styles.flow}>
      <section className={workspace.lead} aria-labelledby="demo-disputes-title">
        <p className={styles.mode}>{t("demoDisputeAdminMode")}</p>
        <h1 id="demo-disputes-title">{t("demoDisputeTitle")}</h1>
        <p>{t("demoDisputeIntro")}</p>
      </section>

      {result === null && (
        <div className={workspace.panel} role="status">
          {t("demoDisputeLoading")}
        </div>
      )}

      {result && "error" in result && (
        <section className={workspace.panel}>
          <p role="alert">
            {t(
              result.error === "forbidden"
                ? "demoDisputeForbidden"
                : "demoDisputeUnavailable",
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

      {result && "disputes" in result && (
        <>
          <section
            className={styles.flow}
            aria-labelledby="demo-disputes-pending"
          >
            <div className={styles.row}>
              <h2 className={styles.sectionHeading} id="demo-disputes-pending">
                {t("demoDisputePending")}
              </h2>
              <button
                type="button"
                className={workspace.secondary}
                onClick={refresh}
              >
                {t("demoDisputeRefresh")}
              </button>
            </div>
            {pending.length === 0 && (
              <p className={styles.meta} role="status">
                {t("demoDisputeEmpty")}
              </p>
            )}
            {pending.map((item) => (
              <DisputeCase
                key={item.id}
                item={item}
                onUpdate={update}
                onRefresh={refresh}
              />
            ))}
          </section>
          {resolved.length > 0 && (
            <section
              className={styles.flow}
              aria-labelledby="demo-disputes-resolved"
            >
              <h2 className={styles.sectionHeading} id="demo-disputes-resolved">
                {t("demoDisputeResolved")}
              </h2>
              {resolved.map((item) => (
                <DisputeCase
                  key={item.id}
                  item={item}
                  onUpdate={update}
                  onRefresh={refresh}
                />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function DisputeCase({
  item,
  onUpdate,
  onRefresh,
}: {
  item: DemoDispute;
  onUpdate: (item: DemoDispute) => void;
  onRefresh: () => void;
}) {
  const { language } = useLanguage();
  const t = useExchangeCopy();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState("");
  const [noShowLesson, setNoShowLesson] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<
    "changed" | "not_allowed" | "unavailable" | null
  >(null);
  const inFlight = useRef<AbortController | null>(null);
  const decisions: Decision[] =
    item.kind === "SWAP"
      ? ["initiator_fulfilled", "partner_fulfilled", "refund_all", "fulfill"]
      : ["refund_all", "fulfill"];
  const labelFor = (current: Decision) => {
    const label = t(decisionLabels[current]);
    if (current === "initiator_fulfilled")
      return label.replace("{participant}", item.parties[0]);
    if (current === "partner_fulfilled")
      return label.replace("{participant}", item.parties[1]);
    return current === "fulfill" && item.kind === "LESSON"
      ? t("demoDisputeFulfillLesson")
      : label;
  };

  useEffect(() => () => inFlight.current?.abort(), []);

  const noShowOptions = item.lessons.filter(
    ({ canVerifyNoShow }) => canVerifyNoShow,
  );
  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !decision ||
      !note.trim() ||
      inFlight.current ||
      item.status !== "disputed"
    )
      return;
    const controller = new AbortController();
    inFlight.current = controller;
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/demo/disputes/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            note: note.trim(),
            noShowLessonId:
              decision !== "fulfill" && noShowLesson ? noShowLesson : undefined,
          }),
        },
      );
      if (!response.ok) {
        const payload: { error?: string } | null = await response
          .json()
          .catch(() => null);
        if (!controller.signal.aborted) {
          setError(
            payload?.error === "not_allowed" || response.status === 400
              ? "not_allowed"
              : response.status === 409 || response.status === 403
                ? "changed"
                : "unavailable",
          );
        }
        return;
      }
      const updated: { dispute: DemoDispute } = await response.json();
      if (!controller.signal.aborted) onUpdate(updated.dispute);
    } catch {
      if (!controller.signal.aborted) setError("unavailable");
    } finally {
      inFlight.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <article className={workspace.panel}>
      <div className={styles.row}>
        <h3 className={styles.sectionHeading}>{item.parties.join(" · ")}</h3>
        <span
          className={styles.status}
          data-tone={item.status === "resolved" ? "success" : "warning"}
        >
          {t(
            item.status === "resolved"
              ? "demoDisputeResolved"
              : "demoDisputeOpen",
          )}
        </span>
      </div>
      <p className={styles.meta}>
        {t(item.kind === "SWAP" ? "demoDisputeSwap" : "demoDisputeLesson")}
        {" · "}
        {new Intl.NumberFormat(intlLocale[language]).format(item.cost)} SC
      </p>

      {item.dispute && (
        <div className={styles.reportText}>
          <h4>{t("demoDisputeReportedProblem")}</h4>
          <p>{item.dispute.reason}</p>
        </div>
      )}

      <ul className={styles.list}>
        {item.lessons.map((lesson) => (
          <li className={styles.session} key={lesson.id}>
            <div className={styles.compact}>
              <strong>
                {lesson.skill} · {lesson.teacher}
              </strong>
              <time className={styles.meta} dateTime={lesson.startsAt}>
                {formatKazakhstanTime(new Date(lesson.startsAt), language)}
              </time>
            </div>
            <span
              className={styles.status}
              data-tone={lesson.status === "confirmed" ? "success" : "neutral"}
            >
              {t(demoSessionStatusLabel[lesson.status])}
            </span>
          </li>
        ))}
      </ul>

      {item.status === "resolved" && item.dispute && (
        <div className={styles.reportText}>
          <h4>{t("demoDisputeSavedDecision")}</h4>
          {isDecision(item.dispute.decision) && (
            <strong>{labelFor(item.dispute.decision)}</strong>
          )}
          {item.dispute.note && <p>{item.dispute.note}</p>}
          {item.dispute.noShowLessonId && (
            <p>
              {t("demoExchangeVerifiedNoShow")} ·{" "}
              {
                item.lessons.find(
                  ({ id }) => id === item.dispute?.noShowLessonId,
                )?.skill
              }
            </p>
          )}
        </div>
      )}

      {item.status === "disputed" && (
        <form className={styles.flow} onSubmit={resolve}>
          <fieldset className={styles.choices} disabled={saving}>
            <legend>{t("demoDisputeDecision")}</legend>
            {decisions.map((value) => (
              <label key={value} className={styles.choice}>
                <input
                  type="radio"
                  name={`decision-${item.id}`}
                  value={value}
                  checked={decision === value}
                  onChange={() => setDecision(value)}
                />
                {labelFor(value)}
              </label>
            ))}
          </fieldset>
          {decision && decision !== "fulfill" && noShowOptions.length > 0 && (
            <label className={styles.field}>
              {t("demoExchangeRecordNoShow")}
              <select
                disabled={saving}
                value={noShowLesson}
                onChange={(event) => setNoShowLesson(event.target.value)}
              >
                <option value="">{t("demoExchangeNoVerifiedNoShow")}</option>
                {noShowOptions.map(({ id, skill, teacher, startsAt }) => (
                  <option key={id} value={id}>
                    {skill} · {teacher} ·{" "}
                    {formatKazakhstanTime(new Date(startsAt), language)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={styles.field} htmlFor={`decision-note-${item.id}`}>
            {t("demoDisputeDecisionNote")}
            <textarea
              id={`decision-note-${item.id}`}
              value={note}
              onChange={(event) => setNote(event.currentTarget.value)}
              disabled={saving}
              required
            />
          </label>

          {error && (
            <p className={styles.error} role="alert">
              {t(
                error === "changed"
                  ? "demoDisputeChanged"
                  : error === "not_allowed"
                    ? "demoDisputeDecisionError"
                    : "demoDisputeSaveError",
              )}
            </p>
          )}
          {saving && <p role="status">{t("demoDisputeSaving")}</p>}
          <div className={styles.actions}>
            <button
              className={`${workspace.primary} ${styles.action}`}
              type="submit"
              disabled={saving || !decision || !note.trim()}
            >
              {t("demoDisputeResolve")}
            </button>
            {error === "changed" && (
              <button
                className={workspace.secondary}
                type="button"
                onClick={onRefresh}
              >
                {t("demoDisputeRefresh")}
              </button>
            )}
          </div>
        </form>
      )}
    </article>
  );
}
