"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { DemoAiMode, DemoLearningResult } from "@/src/contracts/demo-ai";
import { useLanguage } from "@/src/i18n/provider";
import { DemoAiModeControl, DemoAiSource } from "./demo-ai-controls";
import fields from "./demo-profiles.module.css";
import styles from "./demo-match.module.css";
import workspace from "./demo-workspace.module.css";

type LearningContext =
  | { kind: "assistant" }
  | { kind: "plan" | "next"; exchange: string; lesson: string };
type PlanDraft = { focus: string; steps: string[]; outcome: string };

const assistantIntents = {
  prepare: "demoAiIntentPrepare",
  questions: "demoAiIntentQuestions",
  explain: "demoAiIntentExplain",
  practice: "demoAiIntentPractice",
  next: "demoAiIntentNext",
} as const;
type AssistantIntent = keyof typeof assistantIntents;
const levels = {
  beginner: "demoProfileBeginner",
  intermediate: "demoProfileIntermediate",
  advanced: "demoProfileAdvanced",
} as const;
type Level = keyof typeof levels;

const assistantSteps = {
  prepare: ["demoAiLocalStart", "demoAiLocalPractice", "demoAiLocalCheck"],
  questions: [
    "demoAiQuestionsStart",
    "demoAiQuestionsPractice",
    "demoAiQuestionsCheck",
  ],
  explain: [
    "demoAiExplainStart",
    "demoAiExplainPractice",
    "demoAiExplainCheck",
  ],
  practice: ["demoAiNextStart", "demoAiNextPractice", "demoAiLocalCheck"],
  next: ["demoAiNextStart", "demoAiNextPractice", "demoAiNextCheck"],
} as const;

const content = {
  assistant: {
    title: "demoAiAssistant",
    submit: "demoAiAssistantSubmit",
    steps: assistantSteps.prepare,
  },
  plan: {
    title: "demoAiPlan",
    submit: "demoAiPlanSubmit",
    steps: ["demoAiPlanStart", "demoAiPlanPractice", "demoAiPlanCheck"],
  },
  next: {
    title: "demoAiNext",
    submit: "demoAiNextSubmit",
    steps: ["demoAiNextStart", "demoAiNextPractice", "demoAiNextCheck"],
  },
} as const;

export function DemoLearning({
  configured,
  context,
  initialGoal = "",
  readOnly = false,
}: {
  configured: boolean;
  context: LearningContext;
  initialGoal?: string;
  readOnly?: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const goalId = useId();
  const [goal, setGoal] = useState(initialGoal.slice(0, 240));
  const [mode, setMode] = useState<DemoAiMode>(configured ? "live" : "local");
  const [intent, setIntent] = useState<AssistantIntent>("prepare");
  const [resultIntent, setResultIntent] = useState<AssistantIntent>("prepare");
  const [level, setLevel] = useState<Level | "">("");
  const [minutes, setMinutes] = useState(30);
  const [expanded, setExpanded] = useState(false);
  const exchangeId = context.kind === "assistant" ? null : context.exchange;
  const lessonId = context.kind === "assistant" ? null : context.lesson;
  const [savedState, setSavedState] = useState<"loading" | "loaded" | "error">(
    "loading",
  );
  const [savedAttempt, setSavedAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"invalid" | "unavailable" | null>(null);
  const [result, setResult] = useState<DemoLearningResult | null>(null);
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const active = useRef<AbortController | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const draftFocus = useRef<HTMLTextAreaElement>(null);
  const copy = content[context.kind];
  const canEdit = context.kind === "plan" && !readOnly;
  const editing = canEdit ? draft : null;
  const resultSteps =
    result?.advice?.steps ??
    (context.kind === "assistant"
      ? assistantSteps[resultIntent]
      : copy.steps
    ).map((key) => t(key));
  const resultFocus = result?.advice?.focus ?? result?.skill ?? t(copy.title);

  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => {
    if (!expanded || !lessonId || !exchangeId) return;
    const controller = new AbortController();
    const query = new URLSearchParams({
      kind: context.kind,
      exchange: exchangeId,
      lesson: lessonId,
    });
    void fetch(`/api/demo/learning?${query}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((saved: { material: DemoLearningResult | null }) => {
        if (controller.signal.aborted) return;
        setSavedState("loaded");
        if (saved.material) setResult((current) => current ?? saved.material);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSavedState("error");
      });
    return () => controller.abort();
  }, [context.kind, exchangeId, expanded, lessonId, savedAttempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/demo/learning", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(
          editing
            ? {
                exchange: exchangeId,
                lesson: lessonId,
                focus: editing.focus.trim(),
                steps: editing.steps.map((step) => step.trim()),
                outcome: editing.outcome.trim() || undefined,
              }
            : {
                ...context,
                mode,
                locale: language,
                ...(goal.trim() && { goal: goal.trim() }),
                ...(context.kind === "assistant" && { intent }),
                ...(context.kind === "plan" && {
                  level: level || undefined,
                  minutes,
                }),
              },
        ),
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setError(response.status === 400 ? "invalid" : "unavailable");
        return;
      }
      const answer: DemoLearningResult = await response.json();
      if (controller.signal.aborted) return;
      setResult(answer);
      setSavedState("loaded");
      setResultIntent(intent);
      setDraft(null);
      requestAnimationFrame(() => resultHeading.current?.focus());
    } catch {
      if (!controller.signal.aborted) setError("unavailable");
    } finally {
      active.current = null;
      setPending(false);
    }
  }

  const errorMessage = error && (
    <p role="alert" className={fields.error}>
      {t(
        editing
          ? "demoAiPlanSaveError"
          : error === "invalid"
            ? "demoMatchInvalid"
            : "demoAiLearningError",
      )}
    </p>
  );

  return (
    <details
      className={`${workspace.panel} ${styles.learning}`}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>{t(copy.title)}</summary>
      {!readOnly && !editing && (
        <form
          className={styles.learningContent}
          onSubmit={(event) => void submit(event)}
          aria-busy={pending}
        >
          <fieldset className={fields.fields} disabled={pending}>
            {context.kind === "assistant" && (
              <label className={fields.field}>
                {t("demoAiIntentLabel")}
                <select
                  value={intent}
                  onChange={(event) =>
                    setIntent(event.currentTarget.value as AssistantIntent)
                  }
                >
                  {Object.entries(assistantIntents).map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className={fields.field}>
              <label htmlFor={goalId}>
                {t(
                  context.kind === "assistant"
                    ? "demoMatchGoal"
                    : "demoAiLearningNote",
                )}
              </label>
              <textarea
                id={goalId}
                value={goal}
                onChange={(event) => setGoal(event.currentTarget.value)}
                placeholder={
                  context.kind === "assistant"
                    ? t("demoAiGoalExample")
                    : undefined
                }
                rows={2}
                required={context.kind === "assistant"}
                minLength={2}
                maxLength={240}
              />
            </div>
            {context.kind === "plan" && (
              <div className={styles.formOptions}>
                <label className={fields.field}>
                  {t("demoAiPlanLevel")}
                  <select
                    value={level}
                    onChange={(event) =>
                      setLevel(event.currentTarget.value as Level | "")
                    }
                  >
                    <option value="">{t("demoAiPlanUseProfileLevel")}</option>
                    {Object.entries(levels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {t(label)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={fields.field}>
                  {t("demoAiPlanMinutes")}
                  <select
                    value={minutes}
                    onChange={(event) =>
                      setMinutes(Number(event.currentTarget.value))
                    }
                  >
                    {[15, 30, 45, 60].map((value) => (
                      <option key={value} value={value}>
                        {t("demoAiMinutesValue").replace(
                          "{minutes}",
                          String(value),
                        )}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <DemoAiModeControl
              configured={configured}
              mode={mode}
              onChange={setMode}
            />
            <div className={fields.actions}>
              <button type="submit" className={workspace.primary}>
                {t(copy.submit)}
              </button>
            </div>
          </fieldset>
          {pending && (
            <div className={fields.actions}>
              <p role="status">{t("demoAiThinking")}</p>
              <button
                type="button"
                className={workspace.secondary}
                onClick={() => active.current?.abort()}
              >
                {t("demoAiCancel")}
              </button>
            </div>
          )}
          {errorMessage}
        </form>
      )}
      {expanded &&
        context.kind !== "assistant" &&
        !result &&
        !pending &&
        !error && (
          <div className={styles.learningContent}>
            <p role="status">
              {t(
                savedState === "loading"
                  ? "loading"
                  : savedState === "error"
                    ? "demoAiSavedReadError"
                    : "demoLearningNoSaved",
              )}
            </p>
            {savedState === "error" && (
              <button
                type="button"
                className={workspace.secondary}
                onClick={() => {
                  setSavedState("loading");
                  setSavedAttempt((value) => value + 1);
                }}
              >
                {t("demoAiRetrySaved")}
              </button>
            )}
          </div>
        )}
      {result && (
        <section className={styles.learningResult}>
          <div className={styles.resultHeading}>
            <h3 ref={resultHeading} tabIndex={-1}>
              {resultFocus}
            </h3>
            <DemoAiSource
              mode={result.mode}
              fallback={result.fallback}
              edited={result.edited}
            />
            {context.kind !== "assistant" && (
              <p className={fields.hint} role="status">
                {t("demoLearningSaved")}
              </p>
            )}
          </div>
          {editing ? (
            <form
              className={styles.learningContent}
              onSubmit={(event) => void submit(event)}
              aria-busy={pending}
            >
              <fieldset className={fields.fields} disabled={pending}>
                <label className={fields.field}>
                  {t("demoAiPlanFocus")}
                  <textarea
                    ref={draftFocus}
                    rows={2}
                    required
                    maxLength={180}
                    value={editing.focus}
                    onChange={(event) =>
                      setDraft({ ...editing, focus: event.currentTarget.value })
                    }
                  />
                </label>
                {editing.steps.map((step, index) => (
                  <label className={fields.field} key={index}>
                    <span id={`${goalId}-step-${index}`}>
                      {t("demoAiPlanStep").replace(
                        "{number}",
                        String(index + 1),
                      )}
                    </span>
                    <textarea
                      aria-labelledby={`${goalId}-step-${index}`}
                      rows={2}
                      required
                      maxLength={160}
                      value={step}
                      onChange={(event) => {
                        const steps = [...editing.steps];
                        steps[index] = event.currentTarget.value;
                        setDraft({ ...editing, steps });
                      }}
                    />
                  </label>
                ))}
                <label className={fields.field}>
                  {t("demoAiPlanOutcome")}
                  <textarea
                    rows={2}
                    maxLength={180}
                    value={editing.outcome}
                    onChange={(event) =>
                      setDraft({
                        ...editing,
                        outcome: event.currentTarget.value,
                      })
                    }
                  />
                </label>
                <div className={fields.actions}>
                  <button type="submit" className={workspace.primary}>
                    {t(pending ? "demoAiSavingPlan" : "prototypeSave")}
                  </button>
                  <button
                    type="button"
                    className={workspace.secondary}
                    onClick={() => {
                      setDraft(null);
                      setError(null);
                      requestAnimationFrame(() =>
                        resultHeading.current?.focus(),
                      );
                    }}
                  >
                    {t("prototypeCancel")}
                  </button>
                </div>
              </fieldset>
              {errorMessage}
            </form>
          ) : (
            <>
              <ol>
                {resultSteps.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
              {result.advice?.outcome && (
                <p className={styles.learningOutcome}>
                  <strong>{t("demoAiPlanOutcome")}</strong>
                  {result.advice.outcome}
                </p>
              )}
              {canEdit && (
                <button
                  type="button"
                  className={workspace.secondary}
                  disabled={pending}
                  onClick={() => {
                    setDraft({
                      focus: resultFocus,
                      steps: resultSteps,
                      outcome: result.advice?.outcome ?? "",
                    });
                    setError(null);
                    requestAnimationFrame(() => draftFocus.current?.focus());
                  }}
                >
                  {t("demoAiEditPlan")}
                </button>
              )}
              {context.kind !== "plan" && (
                <Link
                  className={workspace.secondary}
                  href={
                    result.skill
                      ? `/demo?${new URLSearchParams({ view: "match", q: result.skill })}`
                      : "/demo?view=explore"
                  }
                >
                  {t(result.skill ? "demoMatchSubmit" : "demoWorkspaceExplore")}
                </Link>
              )}
            </>
          )}
        </section>
      )}
    </details>
  );
}
