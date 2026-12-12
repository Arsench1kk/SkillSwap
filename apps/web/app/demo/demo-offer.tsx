"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { preload } from "react-dom";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Clock3,
  GraduationCap,
  CornerDownRight,
  ShieldCheck,
  Send,
  Sparkles,
} from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { DemoLearningResult } from "@/src/contracts/demo-ai";
import type { DemoMatchCandidate } from "@/src/contracts/demo-match";
import {
  exchangeRules,
  type DemoExchange,
  type DemoExchangeInput,
} from "@/src/contracts/demo-exchanges";
import { economy } from "@/src/contracts/demo-economy";
import { useLanguage } from "@/src/i18n/provider";
import { kazakhstanLocalTimeToUtc } from "@/src/domain/time";
import {
  ArtPortrait,
  classifyDemoDiscipline,
  OpenPages,
  PearlPair,
  SkillChip,
} from "./demo-art";
import { disciplineNames } from "./demo-discovery-copy";
import { useExchangeCopy, type ExchangeMessageKey } from "./demo-exchange-copy";
import {
  exchangeError,
  exchangeHref,
  parseExchangeSlots,
} from "./demo-exchange-fields";
import { useOfferCopy } from "./demo-offer-copy";
import {
  DemoDatePicker,
  type DatePickerSlot,
  type DatePickerSlots,
} from "./demo-offer-date-picker";
import { formatOfferTime } from "./demo-offer-calendar";
import styles from "./demo-offer.module.css";
import workspace from "./demo-workspace.module.css";

type Choice = { partnerId: string; skill: string; matchId: string };
type Viewer = {
  name: string;
  synthetic?: boolean;
  available: number;
  specialization?: string;
};
type Preview = {
  candidate: DemoMatchCandidate;
  viewer?: Viewer;
  specialization?: string;
  suggestedSlots: string[];
  slotOptions?: string[];
  exceptionSlotOptions?: string[];
};
type OfferResult = { request: string; attempt: number } & (
  { status: "ready"; data: Preview } | { status: "unavailable" | "error" }
);
type GoalSuggestion =
  { state: "waiting" | "error" } | { state: "ready"; outcome: string };

const steps = ["terms", "schedule", "coins", "review"] as const;
type Step = (typeof steps)[number];

function offerReturnHref(value: string | null, skill: string) {
  const fallback =
    "/demo?" +
    new URLSearchParams({ view: "match", ...(skill && { q: skill }) });
  if (!value?.startsWith("/demo?")) return fallback;
  try {
    const url = new URL(value, "https://skillswap.invalid");
    if (
      url.origin === "https://skillswap.invalid" &&
      url.pathname === "/demo" &&
      ["match", "explore"].includes(url.searchParams.get("view") ?? "")
    ) {
      return url.pathname + url.search;
    }
  } catch {
    // Direct links can still return to matching.
  }
  return fallback;
}

function groupSlots(regular: readonly string[], exceptions: readonly string[]) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Almaty",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const days = new Map<string, DatePickerSlot[]>();
  for (const [values, exception] of [
    [regular, false],
    [exceptions, true],
  ] as const) {
    for (const value of values) {
      const startsAt = Date.parse(value);
      if (!Number.isFinite(startsAt)) continue;
      const formatted = formatter.format(startsAt);
      const day = formatted.slice(0, 10);
      const local = day + "T" + formatted.slice(-5);
      const next = { local, startsAt, exception };
      const slots = days.get(day);
      if (slots) slots.push(next);
      else days.set(day, [next]);
    }
  }
  for (const slots of days.values())
    slots.sort((a, b) => a.startsAt - b.startsAt);
  return days as DatePickerSlots;
}

function selectedSlot(suggestions: DatePickerSlots, slot: string) {
  return suggestions
    .get(slot.slice(0, 10))
    ?.find(({ local }) => slot === local);
}

export function DemoOffer({ partnerId, skill, matchId }: Choice) {
  const { translate: t } = useLanguage();
  const art = useOfferCopy();
  const params = useSearchParams();
  const returnHref = offerReturnHref(params.get("return"), skill);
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
        const result = await fetch("/api/demo/offer-preview?" + request, {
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
        const data = (await result.json()) as Preview;
        if (!controller.signal.aborted)
          setResponse({ request, attempt, status: "ready", data });
      } catch {
        if (!controller.signal.aborted)
          setResponse({ request, attempt, status: "error" });
      }
    }
    void load();
    return () => controller.abort();
  }, [request, hasSelection, attempt]);

  return (
    <section className={styles.screen} aria-labelledby="demo-exchange-offer">
      <header className={styles.header}>
        <Link
          className={styles.iconButton}
          href={returnHref}
          aria-label={t("demoOfferBack")}
        >
          <ArrowLeft size={21} aria-hidden />
        </Link>
        <div>
          <h1 id="demo-exchange-offer">{t("demoOfferTitle")}</h1>
          <p>{art("subtitle")}</p>
        </div>
      </header>
      {(!hasSelection || current?.status === "unavailable") && (
        <div className={styles.notice}>
          <p role="alert">{t("demoOfferUnavailable")}</p>
        </div>
      )}
      {hasSelection && !current && (
        <div className={styles.notice}>
          <p role="status">{t("loading")}</p>
        </div>
      )}
      {hasSelection && current?.status === "error" && (
        <div className={styles.notice}>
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
        <OfferForm key={request} preview={current.data} matchId={matchId} />
      )}
    </section>
  );
}

function OfferForm({
  preview,
  matchId,
}: {
  preview: Preview;
  matchId: string;
}) {
  const { candidate, viewer } = preview;
  const { language, translate: t } = useLanguage();
  const copy = useExchangeCopy();
  const art = useOfferCopy();
  const router = useRouter();
  const [kind, setKind] = useState(candidate.kind);
  const [goal, setGoal] = useState(candidate.learn);
  const [slots, setSlots] = useState(["", ""]);
  const [exception, setException] = useState(false);
  const [{ step, turn }, setChapter] = useState<{
    step: Step;
    turn?: "forward" | "backward";
  }>({ step: "terms" });
  const chapterId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ExchangeMessageKey>();
  const [suggestion, setSuggestion] = useState<GoalSuggestion>();
  const inFlight = useRef(false);
  const goalRequest = useRef<AbortController | null>(null);
  const replay = useRef<{ key: string; id: string }>(null);
  const sectionHeading = useRef<HTMLHeadingElement>(null);
  const focusStep = useRef(false);
  const canSwap = candidate.kind === "SWAP" && Boolean(candidate.teach);
  const swapping = kind === "SWAP";
  if (candidate.bookable) {
    preload("/pearl/satin-pearl.webp", { as: "image" });
    if (canSwap) preload("/landing/assets/coins/a-back.webp", { as: "image" });
  }
  const current = steps.indexOf(step);
  const lessons = [
    { skill: candidate.learn, role: "learn" },
    ...(swapping && candidate.teach
      ? [{ skill: candidate.teach, role: "teach" } as const]
      : []),
  ] as const;
  const options = useMemo(
    () =>
      groupSlots(
        preview.slotOptions ?? preview.suggestedSlots ?? [],
        preview.exceptionSlotOptions ?? [],
      ),
    [preview.slotOptions, preview.suggestedSlots, preview.exceptionSlotOptions],
  );
  const lessonValues = slots.slice(0, lessons.length);
  const amount = swapping ? economy.swapGuarantee : economy.lessonPrice;
  const enough = viewer === undefined || viewer.available >= amount;
  const usingException = lessonValues.some(
    (value) => selectedSlot(options, value)?.exception,
  );
  const name = viewer?.name ?? copy("demoExchangeYourSide");
  const lessonName = (role: "learn" | "teach", skill: string) =>
    t(role === "teach" ? "demoExchangeTeachTime" : "demoExchangeLearnTime") +
    " · " +
    skill;

  useEffect(() => () => goalRequest.current?.abort(), []);
  useLayoutEffect(() => {
    if (focusStep.current) {
      focusStep.current = false;
      sectionHeading.current?.focus();
    }
  }, [step]);

  function navigate(next: Step) {
    focusStep.current = true;
    setError(undefined);
    setChapter({
      step: next,
      turn: steps.indexOf(next) > current ? "forward" : "backward",
    });
  }

  function changeGoal(value: string) {
    goalRequest.current?.abort();
    setGoal(value);
    setSuggestion(undefined);
    setError(undefined);
  }

  async function suggestGoal() {
    const cleanGoal = goal.trim();
    if (goalRequest.current || cleanGoal.length < 2 || cleanGoal.length > 240)
      return;
    const controller = new AbortController();
    goalRequest.current = controller;
    setSuggestion({ state: "waiting" });
    try {
      const result = await fetch("/api/demo/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          kind: "assistant",
          intent: "prepare",
          mode: "local",
          goal: cleanGoal,
          locale: language,
        }),
      });
      if (!result.ok) throw Error();
      const data = (await result.json()) as DemoLearningResult;
      if (!controller.signal.aborted) {
        setSuggestion({
          state: "ready",
          outcome:
            data.advice?.outcome ??
            art("goalHelperOutcome").replace("{skill}", candidate.learn),
        });
      }
    } catch {
      if (!controller.signal.aborted) setSuggestion({ state: "error" });
    } finally {
      goalRequest.current = null;
    }
  }

  function setAllowException(next: boolean) {
    setException(next);
    setError(undefined);
    if (!next) {
      setSlots((values) =>
        values.map((value) =>
          selectedSlot(options, value)?.exception ? "" : value,
        ),
      );
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !candidate.bookable) return;
    if (!goal.trim()) {
      setError("demoExchangeGoalRequired");
      return;
    }
    if (step === "terms") {
      navigate("schedule");
      return;
    }
    const times = parseExchangeSlots(lessonValues);
    if ("error" in times) {
      if (step !== "schedule") navigate("schedule");
      setError(times.error);
      return;
    }
    if (step === "schedule") {
      navigate("coins");
      return;
    }
    if (!enough) {
      setError("demoExchangeFundsError");
      return;
    }
    if (step === "coins") {
      navigate("review");
      return;
    }
    const body: Omit<DemoExchangeInput, "id"> = {
      partner: candidate.id,
      skill: candidate.learn,
      match: matchId,
      kind,
      slots: times.slots,
      allowOutsideAvailability: usingException || undefined,
      goal: goal.trim(),
    };
    const key = JSON.stringify(body);
    if (replay.current?.key !== key)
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
      router.push(exchangeHref(exchange.id) + "&sent=1");
    } catch {
      setError("demoExchangeSaveError");
    } finally {
      setPending(false);
      inFlight.current = false;
    }
  }

  const money = (value: number) =>
    new Intl.NumberFormat(language).format(value) + " SC";
  const reserve = money(amount);
  const balanceRows = [
    { label: art("balance"), value: viewer ? money(viewer.available) : "—" },
    {
      label: art("afterReserve"),
      value: viewer && enough ? money(viewer.available - amount) : "—",
    },
  ] as const;

  return (
    <>
      {step !== "review" && (
        <section aria-label={art("participants")}>
          <OpenPages className={styles.participantPages}>
            <div className={styles.participant}>
              <ArtPortrait
                name={name}
                synthetic={viewer?.synthetic}
                size="lg"
              />
              <div>
                <h2>{name}</h2>
                {viewer?.specialization && (
                  <p>
                    {
                      disciplineNames[language][
                        classifyDemoDiscipline(viewer.specialization)
                      ]
                    }
                  </p>
                )}
                <span className={styles.skillLabel}>
                  {t(swapping ? "demoWorkspaceTeaches" : "demoWorkspaceLearns")}
                </span>
                <SkillChip
                  skill={
                    swapping && candidate.teach
                      ? candidate.teach
                      : candidate.learn
                  }
                  tone={swapping ? "offer" : "learn"}
                />
              </div>
            </div>
            <span aria-hidden className={styles.exchangeMark}>
              {swapping ? (
                <ArrowLeftRight size={24} />
              ) : (
                <GraduationCap size={24} />
              )}
            </span>
            <div className={styles.participant}>
              <ArtPortrait
                name={candidate.name}
                synthetic={candidate.synthetic}
                size="lg"
              />
              <div>
                <h2>{candidate.name}</h2>
                {preview.specialization && (
                  <p>
                    {
                      disciplineNames[language][
                        classifyDemoDiscipline(preview.specialization)
                      ]
                    }
                  </p>
                )}
                <span className={styles.skillLabel}>
                  {t("demoWorkspaceTeaches")}
                </span>
                <SkillChip skill={candidate.learn} tone="offer" />
              </div>
            </div>
          </OpenPages>
        </section>
      )}
      {!candidate.bookable ? (
        <p className={styles.notice} role="status">
          {t("demoMatchCatalogOnly")}
        </p>
      ) : (
        <form
          className={styles.composer}
          onSubmit={(event) => void submit(event)}
          aria-busy={pending}
        >
          <nav aria-label={art("steps")} className={styles.navigation}>
            <ol>
              {steps.map((item, position) => (
                <li key={item}>
                  <button
                    type="button"
                    disabled={position >= current || pending}
                    aria-current={step === item ? "step" : undefined}
                    aria-controls={chapterId}
                    data-step={item}
                    className={
                      step === item
                        ? styles.currentStep
                        : position < current
                          ? styles.completeStep
                          : undefined
                    }
                    onClick={() => navigate(item)}
                  >
                    <span aria-hidden>
                      {position < current ? <Check size={16} /> : position + 1}
                    </span>
                    {art(item)}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <fieldset disabled={pending} className={styles.builder}>
            <section
              className={styles.chapter}
              id={chapterId}
              aria-labelledby={chapterId + "-heading"}
              data-chapter={step}
            >
              {turn && (
                <span
                  key={step}
                  className={styles.fold}
                  data-turn={turn}
                  aria-hidden
                />
              )}
              <h2
                id={chapterId + "-heading"}
                ref={sectionHeading}
                tabIndex={-1}
              >
                {art(step)}
              </h2>
              {step === "terms" && (
                <>
                  <fieldset className={styles.format}>
                    <legend className={styles.visuallyHidden}>
                      {t("demoMatchFilter")}
                    </legend>
                    {(canSwap
                      ? (["SWAP", "LESSON"] as const)
                      : (["LESSON"] as const)
                    ).map((format) => {
                      const mutual = format === "SWAP";
                      const label = t(
                        mutual ? "demoMatchSwap" : "demoMatchLesson",
                      );
                      return (
                        <label className={styles.formatOption} key={format}>
                          <input
                            type="radio"
                            name="demo-exchange-kind"
                            checked={kind === format}
                            aria-label={label}
                            onChange={() => {
                              setKind(format);
                              setError(undefined);
                            }}
                          />
                          {mutual ? (
                            <ArrowLeftRight size={22} aria-hidden />
                          ) : (
                            <GraduationCap size={22} aria-hidden />
                          )}
                          <span>
                            <strong>{label}</strong>
                            <small>
                              {art(mutual ? "mutual" : "individual")}
                            </small>
                          </span>
                          {kind === format && (
                            <Check
                              className={styles.formatCheck}
                              size={18}
                              aria-hidden
                            />
                          )}
                        </label>
                      );
                    })}
                  </fieldset>
                  <div className={styles.goal}>
                    <div className={styles.goalLabel}>
                      <label htmlFor="offer-learning-goal">
                        {t("demoMatchGoal")}
                      </label>
                      <button
                        type="button"
                        className={styles.quietButton}
                        disabled={
                          suggestion?.state === "waiting" ||
                          goal.trim().length < 2 ||
                          goal.trim().length > 240
                        }
                        onClick={() => void suggestGoal()}
                      >
                        <Sparkles size={16} aria-hidden /> {art("goalHelper")}
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      required
                      maxLength={280}
                      id="offer-learning-goal"
                      aria-describedby="offer-goal-hint"
                      value={goal}
                      onChange={(event) =>
                        changeGoal(event.currentTarget.value)
                      }
                    />
                    <p id="offer-goal-hint" className={styles.muted}>
                      {art("goalHint")}
                    </p>
                    {suggestion?.state === "waiting" && (
                      <p className={styles.muted} role="status">
                        {art("goalHelperPending")}
                      </p>
                    )}
                    {suggestion?.state === "error" && (
                      <p className={styles.muted} role="alert">
                        {art("goalHelperError")}
                      </p>
                    )}
                    {suggestion?.state === "ready" && (
                      <div className={styles.suggestion}>
                        <div>
                          <strong>{art("goalHelperLocal")}</strong>
                          <p>{suggestion.outcome}</p>
                        </div>
                        <button
                          type="button"
                          className={styles.quietButton}
                          onClick={() => changeGoal(suggestion.outcome)}
                        >
                          {art("applyGoal")}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
              {step === "schedule" && (
                <>
                  <p className={styles.muted}>
                    {t("demoProfileTimeZone")}{" "}
                    {t("demoExchangeTimeWindow").replace(
                      "{days}",
                      String(exchangeRules.fulfillmentHours / 24),
                    )}
                  </p>
                  <div className={styles.dateRows}>
                    {lessons.map(({ role, skill }, index) => (
                      <DemoDatePicker
                        key={role}
                        label={lessonName(role, skill)}
                        value={slots[index]}
                        slots={options}
                        allowException={exception}
                        otherTime={
                          swapping
                            ? kazakhstanLocalTimeToUtc(
                                slots[1 - index],
                              )?.getTime()
                            : undefined
                        }
                        onChange={(value) => {
                          setError(undefined);
                          setSlots((previous) =>
                            previous.map((slot, position) =>
                              position === index ? value : slot,
                            ),
                          );
                        }}
                      />
                    ))}
                  </div>
                  <label className={styles.exception}>
                    <input
                      type="checkbox"
                      checked={exception}
                      onChange={(event) =>
                        setAllowException(event.currentTarget.checked)
                      }
                    />
                    <span>
                      <strong>{copy("demoScheduleException")}</strong>
                      <small>{copy("demoScheduleExceptionHint")}</small>
                    </span>
                  </label>
                </>
              )}
              {step === "coins" && (
                <section
                  className={styles.balance}
                  aria-label={art(swapping ? "guaranteeTitle" : "lessonTitle")}
                >
                  <div className={styles.reserveVisual} data-format={kind}>
                    <PearlPair
                      single={!swapping}
                      className={styles.reservePearls}
                    />
                    {swapping ? (
                      <div className={styles.guaranteePair}>
                        {[name, candidate.name].map((participant, index) => (
                          <div key={index}>
                            <span>{participant}</span>
                            <strong>{reserve}</strong>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div>
                        <h3>{art("lessonTitle")}</h3>
                        <strong>{reserve}</strong>
                      </div>
                    )}
                    <p>{art(swapping ? "pairReserve" : "reservation")}</p>
                  </div>
                  <div className={styles.balanceDetails}>
                    <dl className={styles.balanceRows}>
                      {balanceRows.map(({ label, value }) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className={styles.coinNotes}>
                      <p>
                        <ShieldCheck size={17} aria-hidden />
                        {art(swapping ? "return" : "transfer")}
                      </p>
                      {swapping && (
                        <p>
                          {art("reward").replace(
                            "{bonus}",
                            String(economy.swapBonus),
                          )}
                        </p>
                      )}
                    </div>
                    {!enough && !error && (
                      <p className={styles.error} role="alert">
                        {t("demoExchangeFundsError")}
                      </p>
                    )}
                  </div>
                </section>
              )}
              {step === "review" && (
                <div className={styles.review}>
                  <p className={styles.reviewFormat}>
                    <span>
                      {t(swapping ? "demoMatchSwap" : "demoMatchLesson")}
                    </span>
                    <span>
                      <Clock3 size={16} aria-hidden />
                      {t("demoSessionDuration")}
                    </span>
                  </p>
                  <OpenPages className={styles.agreementPages}>
                    <div className={styles.agreementLeaf}>
                      <div className={styles.signatory}>
                        <ArtPortrait
                          name={name}
                          synthetic={viewer?.synthetic}
                          size="md"
                        />
                        <h3>{name}</h3>
                      </div>
                      {swapping && candidate.teach && (
                        <div className={styles.agreementEntry}>
                          <p>{t("demoWorkspaceTeaches")}</p>
                          <SkillChip skill={candidate.teach} tone="offer" />
                          <AgreementTime value={slots[1]} language={language} />
                        </div>
                      )}
                      <div className={styles.agreementGoal}>
                        <h4>{art("goalValue")}</h4>
                        <p>{goal}</p>
                      </div>
                    </div>
                    <div className={styles.agreementLeaf}>
                      <div className={styles.signatory}>
                        <ArtPortrait
                          name={candidate.name}
                          synthetic={candidate.synthetic}
                          size="md"
                        />
                        <h3>{candidate.name}</h3>
                      </div>
                      <div className={styles.agreementEntry}>
                        <p>{t("demoWorkspaceTeaches")}</p>
                        <SkillChip skill={candidate.learn} tone="offer" />
                        <AgreementTime value={slots[0]} language={language} />
                      </div>
                    </div>
                  </OpenPages>
                  <div className={styles.reviewNote}>
                    <PearlPair
                      single={!swapping}
                      className={styles.agreementPearls}
                    />
                    <div>
                      <strong>
                        {art(
                          swapping ? "reviewGuarantee" : "reviewPrice",
                        ).replace("{amount}", reserve)}
                      </strong>
                      <p>
                        {art(
                          swapping ? "reviewSwapTerms" : "reviewLessonTerms",
                        )}
                      </p>
                    </div>
                  </div>
                  <p className={styles.nextNote}>
                    <CornerDownRight size={18} aria-hidden />
                    <span>
                      {art("waiting")}{" "}
                      {t("demoExchangeOfferWindow").replace(
                        "{hours}",
                        String(exchangeRules.offerHours),
                      )}
                      {usingException &&
                        " " + copy("demoScheduleExceptionHint")}
                    </span>
                  </p>
                </div>
              )}
            </section>
            {error && (
              <p className={styles.error} role="alert">
                {copy(error)}
              </p>
            )}
            <div className={styles.actions}>
              {current > 0 && (
                <button
                  type="button"
                  className={styles.quietButton}
                  onClick={() => navigate(steps[current - 1])}
                >
                  <ArrowLeft size={17} aria-hidden />
                  {art("previous")}
                </button>
              )}
              <button className={workspace.primary} type="submit">
                {step === "review" ? (
                  <>
                    {t(pending ? "demoProfileSaving" : "demoExchangeSend")}
                    <Send size={17} aria-hidden />
                  </>
                ) : (
                  <>
                    {art("next")}
                    <ArrowRight size={18} aria-hidden />
                  </>
                )}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </>
  );
}

function AgreementTime({
  value,
  language,
}: {
  value: string;
  language: Parameters<typeof formatOfferTime>[1];
}) {
  const date = kazakhstanLocalTimeToUtc(value);
  return (
    date && (
      <time dateTime={date.toISOString()}>
        {formatOfferTime(date, language)}
      </time>
    )
  );
}
