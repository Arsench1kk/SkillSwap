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

const content = {
  assistant: {
    title: "demoAiAssistant",
    submit: "demoAiAssistantSubmit",
    steps: ["demoAiLocalStart", "demoAiLocalPractice", "demoAiLocalCheck"],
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
  rememberRoomPlanFor,
}: {
  configured: boolean;
  context: LearningContext;
  initialGoal?: string;
  readOnly?: boolean;
  rememberRoomPlanFor?: "teach" | "learn";
}) {
  const { language, translate: t } = useLanguage();
  const goalId = useId();
  const [goal, setGoal] = useState(initialGoal.slice(0, 240));
  const [mode, setMode] = useState<DemoAiMode>(configured ? "live" : "local");
  const exchangeId = context.kind === "assistant" ? null : context.exchange;
  const lessonId = context.kind === "assistant" ? null : context.lesson;
  const disclosureKey =
    context.kind === "plan" && rememberRoomPlanFor
      ? `skillswap:room-plan:${exchangeId}:${lessonId}:${rememberRoomPlanFor}`
      : null;
  const [expanded, setExpanded] = useState(() => {
    if (!disclosureKey || typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem(disclosureKey) === "open";
    } catch {
      return false;
    }
  });
  const [savedState, setSavedState] = useState<"loading" | "loaded" | "error">(
    "loading",
  );
  const [savedAttempt, retrySaved] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"invalid" | "unavailable" | null>(null);
  const [result, setResult] = useState<DemoLearningResult | null>(null);
  const active = useRef<AbortController | null>(null);
  const copy = content[context.kind];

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
        if (saved.material && !active.current)
          setResult((current) => current ?? saved.material);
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
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...context,
          mode,
          locale: language,
          ...(goal.trim() && { goal: goal.trim() }),
        }),
      });
      if (!response.ok) {
        setError(response.status === 400 ? "invalid" : "unavailable");
        return;
      }
      const answer: DemoLearningResult = await response.json();
      if (!controller.signal.aborted) setResult(answer);
    } catch {
      if (!controller.signal.aborted) setError("unavailable");
    } finally {
      active.current = null;
      setPending(false);
    }
  }

  return (
    <details
      className={`${workspace.panel} ${styles.learning}`}
      open={expanded}
    >
      <summary
        onClick={(event) => {
          event.preventDefault();
          const next = !expanded;
          setExpanded(next);
          if (!disclosureKey) return;
          // Store only presentation state. The plan is still fetched for this user.
          try {
            if (next) sessionStorage.setItem(disclosureKey, "open");
            else sessionStorage.removeItem(disclosureKey);
          } catch {
            // The disclosure remains usable when storage is unavailable.
          }
        }}
      >
        {t(copy.title)}
      </summary>
      {!readOnly && (
        <form
          className={styles.learningContent}
          onSubmit={(event) => void submit(event)}
        >
          <fieldset className={fields.fields} disabled={pending}>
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
                rows={2}
                required={context.kind === "assistant"}
                minLength={2}
                maxLength={240}
              />
            </div>
            <DemoAiModeControl
              configured={configured}
              mode={mode}
              onChange={setMode}
            />
            <div className={fields.actions}>
              <button type="submit" className={workspace.primary}>
                {result && context.kind === "plan"
                  ? language === "ru"
                    ? "Составить заново"
                    : language === "kk"
                      ? "Қайта құру"
                      : "Create again"
                  : t(copy.submit)}
              </button>
            </div>
          </fieldset>
          {pending && (
            <>
              <p role="status">{t("demoAiThinking")}</p>
              <button
                type="button"
                className={workspace.secondary}
                onClick={() => active.current?.abort()}
              >
                {t("demoAiCancel")}
              </button>
            </>
          )}
          {error && (
            <p role="alert" className={fields.error}>
              {t(
                error === "invalid"
                  ? "demoMatchInvalid"
                  : "demoAiLearningError",
              )}
            </p>
          )}
        </form>
      )}
      {expanded &&
        context.kind !== "assistant" &&
        !result &&
        !pending &&
        !error && (
          <p className={styles.learningContent} role="status">
            {t(
              savedState === "loading"
                ? "loading"
                : savedState === "error"
                  ? "demoAiLearningError"
                  : "demoLearningNoSaved",
            )}
          </p>
        )}
      {expanded &&
        context.kind !== "assistant" &&
        savedState === "error" &&
        !result &&
        !pending &&
        !error && (
          <button
            type="button"
            className={workspace.secondary}
            onClick={() => {
              setSavedState("loading");
              retrySaved((n) => n + 1);
            }}
          >
            {t("prototypeRetry")}
          </button>
        )}
      {result && (
        <div className={styles.learningContent}>
          {context.kind !== "assistant" && (
            <p role="status">{t("demoLearningSaved")}</p>
          )}
          <DemoAiSource mode={result.mode} fallback={result.fallback} />
          {result.advice ? (
            <p className={styles.aiText}>
              <strong>{result.advice.focus}</strong>
            </p>
          ) : (
            result.skill && (
              <p className={styles.aiText}>
                <strong>{result.skill}</strong>
              </p>
            )
          )}
          <ol>
            {(result.advice?.steps ?? copy.steps.map((key) => t(key))).map(
              (step, index) => (
                <li key={index}>{step}</li>
              ),
            )}
          </ol>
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
        </div>
      )}
    </details>
  );
}
