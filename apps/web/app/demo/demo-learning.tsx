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
}: {
  configured: boolean;
  context: LearningContext;
  initialGoal?: string;
}) {
  const { language, translate: t } = useLanguage();
  const goalId = useId();
  const [goal, setGoal] = useState(initialGoal.slice(0, 240));
  const [mode, setMode] = useState<DemoAiMode>(configured ? "live" : "local");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"invalid" | "unavailable" | null>(null);
  const [result, setResult] = useState<DemoLearningResult | null>(null);
  const active = useRef<AbortController | null>(null);
  const copy = content[context.kind];

  useEffect(() => () => active.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError(null);
    setResult(null);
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
    <details className={`${workspace.panel} ${styles.learning}`}>
      <summary>{t(copy.title)}</summary>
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
              {t(copy.submit)}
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
              error === "invalid" ? "demoMatchInvalid" : "demoAiLearningError",
            )}
          </p>
        )}
      </form>
      {result && (
        <div className={styles.learningContent}>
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
