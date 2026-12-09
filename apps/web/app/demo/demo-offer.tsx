"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoMatchCandidate } from "@/src/contracts/demo-match";
import {
  exchangeRules,
  type DemoExchange,
  type DemoExchangeInput,
} from "@/src/contracts/demo-exchanges";
import { economy } from "@/src/contracts/demo-economy";
import { useExchangeCopy, type ExchangeMessageKey } from "./demo-exchange-copy";
import { useTranslations } from "@/src/i18n/provider";
import {
  ExchangeSlots,
  exchangeError,
  exchangeHref,
  parseExchangeSlots,
} from "./demo-exchange-fields";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-exchange.module.css";

type Choice = { partnerId: string; skill: string; matchId: string };
type OfferResult = {
  request: string;
  attempt: number;
} & (
  | { status: "ready"; candidate: DemoMatchCandidate; suggestedSlots: string[] }
  | { status: "unavailable" | "error" }
);

export function DemoOffer({ partnerId, skill, matchId }: Choice) {
  const t = useTranslations();
  const request = new URLSearchParams({
    partner: partnerId,
    skill,
    match: matchId,
  }).toString();
  const hasSelection = Boolean(partnerId && skill.trim() && matchId);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<OfferResult>();
  const current =
    response?.request === request && response.attempt === attempt
      ? response
      : undefined;

  useEffect(() => {
    if (!hasSelection) return;
    const controller = new AbortController();
    async function load() {
      try {
        const result = await fetch(`/api/demo/offer-preview?${request}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!result.ok) {
          if (!controller.signal.aborted)
            setResponse({
              request,
              attempt,
              status: result.status >= 500 ? "error" : "unavailable",
            });
          return;
        }
        const { candidate, suggestedSlots } = (await result.json()) as {
          candidate: DemoMatchCandidate;
          suggestedSlots?: string[];
        };
        if (!controller.signal.aborted)
          setResponse({
            request,
            attempt,
            status: "ready",
            candidate,
            suggestedSlots: suggestedSlots ?? [],
          });
      } catch {
        if (!controller.signal.aborted)
          setResponse({ request, attempt, status: "error" });
      }
    }
    void load();
    return () => controller.abort();
  }, [request, hasSelection, attempt]);

  return (
    <section className={fields.screen} aria-labelledby="demo-exchange-offer">
      <header className={workspace.lead}>
        <h1 id="demo-exchange-offer">{t("demoOfferTitle")}</h1>
        <Link className={workspace.secondary} href="/demo?view=match">
          {t("demoOfferBack")}
        </Link>
      </header>
      {(!hasSelection || current?.status === "unavailable") && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoOfferUnavailable")}</p>
        </div>
      )}
      {hasSelection && !current && (
        <div className={workspace.panel}>
          <p role="status">{t("loading")}</p>
        </div>
      )}
      {hasSelection && current?.status === "error" && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoOfferError")}</p>
          <button
            className={workspace.secondary}
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {current?.status === "ready" && hasSelection && (
        <OfferForm
          key={request}
          candidate={current.candidate}
          matchId={matchId}
          suggestedSlots={current.suggestedSlots}
        />
      )}
    </section>
  );
}

function OfferForm({
  candidate,
  matchId,
  suggestedSlots,
}: {
  candidate: DemoMatchCandidate;
  matchId: string;
  suggestedSlots: string[];
}) {
  const t = useTranslations();
  const copy = useExchangeCopy();
  const router = useRouter();
  const [kind, setKind] = useState(candidate.kind);
  const [goal, setGoal] = useState(candidate.learn);
  const [slots, setSlots] = useState(["", ""]);
  const [exception, setException] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ExchangeMessageKey>();
  const inFlight = useRef(false);
  const replay = useRef<{ key: string; id: string }>(null);
  const canSwap = candidate.kind === "SWAP" && Boolean(candidate.teach);
  const swapping = kind === "SWAP";
  const lessons = [
    { skill: candidate.learn, role: "learn" },
    ...(swapping && candidate.teach
      ? [{ skill: candidate.teach, role: "teach" } as const]
      : []),
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !candidate.bookable) return;
    const times = parseExchangeSlots(slots.slice(0, lessons.length));
    if ("error" in times) {
      setError(times.error);
      return;
    }
    if (!goal.trim()) {
      setError("demoExchangeGoalRequired");
      return;
    }
    const body: Omit<DemoExchangeInput, "id"> = {
      partner: candidate.id,
      skill: candidate.learn,
      match: matchId,
      kind,
      slots: times.slots,
      allowOutsideAvailability: exception || undefined,
      goal: goal.trim(),
    };
    const key = JSON.stringify(body);
    replay.current ??= { key, id: crypto.randomUUID() };
    if (replay.current.key !== key)
      replay.current = { key, id: crypto.randomUUID() };
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch("/api/demo/exchanges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: replay.current.id, ...body }),
      });
      if (!response.ok) {
        setError(await exchangeError(response));
        return;
      }
      const { exchange } = (await response.json()) as {
        exchange: DemoExchange;
      };
      router.push(exchangeHref(exchange.id));
    } catch {
      setError("demoExchangeSaveError");
    } finally {
      setPending(false);
      inFlight.current = false;
    }
  }

  return (
    <form
      className={workspace.panel}
      onSubmit={(event) => void submit(event)}
      aria-busy={pending}
    >
      <h2>{candidate.name}</h2>
      <fieldset className={fields.fields} disabled={pending}>
        <fieldset className={fields.optionGroup}>
          <legend>{t("demoMatchFilter")}</legend>
          {canSwap ? (
            <div className={fields.options}>
              <label className={fields.checkbox}>
                <input
                  type="radio"
                  name="demo-exchange-kind"
                  checked={swapping}
                  onChange={() => setKind("SWAP")}
                />
                {t("demoMatchSwap")}
              </label>
              <label className={fields.checkbox}>
                <input
                  type="radio"
                  name="demo-exchange-kind"
                  checked={!swapping}
                  onChange={() => setKind("LESSON")}
                />
                {t("demoMatchLesson")}
              </label>
            </div>
          ) : (
            <p>{t("demoMatchLesson")}</p>
          )}
        </fieldset>
        <dl className={workspace.commitments}>
          {lessons.map(({ skill, role }) => (
            <div key={role}>
              <dt>
                {t(
                  role === "teach"
                    ? "demoWorkspaceYouTeach"
                    : "demoWorkspaceYouLearn",
                )}
              </dt>
              <dd>{skill}</dd>
            </div>
          ))}
        </dl>
        <label className={fields.field}>
          {t("demoMatchGoal")}
          <textarea
            rows={2}
            required
            maxLength={280}
            value={goal}
            onChange={(event) => setGoal(event.currentTarget.value)}
          />
        </label>
        <ExchangeSlots
          lessons={lessons}
          values={slots}
          suggestedSlots={suggestedSlots}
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
        <div className={styles.terms}>
          <p>
            <strong>
              {swapping ? economy.swapGuarantee : economy.lessonPrice} SC
            </strong>{" "}
            ·{" "}
            {t(swapping ? "demoExchangePerStudent" : "demoExchangeLessonCost")}
          </p>
          <p>
            {t(swapping ? "demoExchangeSwapTerms" : "demoExchangeLessonTerms")}
          </p>
          <p>{t("demoExchangeSendTerms")}</p>
          <p>
            {t("demoExchangeOfferWindow").replace(
              "{hours}",
              String(exchangeRules.offerHours),
            )}
          </p>
        </div>
        {error && (
          <p className={fields.error} role="alert">
            {copy(error)}
          </p>
        )}
        <div className={fields.actions}>
          {candidate.bookable ? (
            <button className={workspace.primary} type="submit">
              {t(pending ? "demoProfileSaving" : "demoExchangeSend")}
            </button>
          ) : (
            <p role="status">{t("demoMatchCatalogOnly")}</p>
          )}
        </div>
      </fieldset>
    </form>
  );
}
