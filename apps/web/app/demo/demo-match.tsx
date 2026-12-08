"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  DemoMatchCandidate,
  DemoMatchResult,
} from "@/src/contracts/demo-match";
import { useTranslations } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-match.module.css";

type MatchState =
  | { status: "idle" | "loading" | "profile" | "auth" | "invalid" | "error" }
  | { status: "ready"; result: DemoMatchResult };
type Format = "all" | DemoMatchCandidate["kind"];

const formatFilters = [
  ["all", "demoMatchAllFormats"],
  ["SWAP", "demoMatchSwaps"],
  ["LESSON", "demoMatchLessons"],
] as const;
const factorLabels = [
  ["goal", "demoMatchFactorGoal"],
  ["mutual", "demoMatchFactorMutual"],
  ["time", "demoMatchFactorTime"],
  ["language", "demoMatchFactorLanguage"],
  ["reliability", "demoMatchFactorReliability"],
] as const;

export function DemoMatch() {
  const t = useTranslations();
  const [goal, setGoal] = useState("");
  const [skill, setSkill] = useState("");
  const [format, setFormat] = useState<Format>("all");
  const [state, setState] = useState<MatchState>({ status: "idle" });
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;

    const cleanGoal = goal.trim();
    const cleanSkill = skill.trim();
    if (cleanGoal.length < 2) {
      setState({ status: "invalid" });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setState({ status: "loading" });
    setFormat("all");
    try {
      const response = await fetch("/api/demo/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          goal: cleanGoal,
          ...(cleanSkill && { skill: cleanSkill }),
        }),
      });

      if (!response.ok) {
        const status =
          response.status === 409
            ? "profile"
            : response.status === 401
              ? "auth"
              : response.status === 400
                ? "invalid"
                : "error";
        if (!controller.signal.aborted) setState({ status });
        return;
      }

      const result: DemoMatchResult = await response.json();
      if (!controller.signal.aborted) setState({ status: "ready", result });
    } catch {
      if (!controller.signal.aborted) setState({ status: "error" });
    } finally {
      request.current = null;
    }
  }

  return (
    <section className={fields.screen} aria-labelledby="demo-match-title">
      <header className={workspace.lead}>
        <div className={styles.headingText}>
          <p className={styles.mode}>{t("demoMatchMode")}</p>
          <h1 id="demo-match-title">{t("demoMatchTitle")}</h1>
        </div>
        <p>{t("demoMatchIntro")}</p>
      </header>

      <form
        className={workspace.panel}
        onSubmit={(event) => void submit(event)}
      >
        <fieldset
          className={fields.fields}
          disabled={state.status === "loading"}
        >
          <label className={fields.field}>
            {t("demoMatchGoal")}
            <textarea
              rows={3}
              minLength={2}
              maxLength={240}
              required
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
          </label>
          <label className={fields.field}>
            {t("demoMatchSkill")}
            <input
              type="text"
              maxLength={50}
              value={skill}
              onChange={(event) => setSkill(event.target.value)}
            />
          </label>
          <div className={fields.actions}>
            <button type="submit" className={workspace.primary}>
              {t(
                state.status === "loading"
                  ? "demoMatchPending"
                  : "demoMatchSubmit",
              )}
            </button>
          </div>
        </fieldset>
      </form>

      {state.status === "loading" && (
        <p role="status">{t("demoMatchPending")}</p>
      )}
      {state.status === "invalid" && (
        <p className={fields.error} role="alert">
          {t("demoMatchInvalid")}
        </p>
      )}
      {state.status === "error" && (
        <p className={fields.error} role="alert">
          {t("demoMatchError")}
        </p>
      )}
      {(state.status === "profile" || state.status === "auth") && (
        <div className={workspace.panel}>
          <p role="alert">
            {t(
              state.status === "profile"
                ? "demoMatchProfileRequired"
                : "demoMatchSignInRequired",
            )}
          </p>
          <Link
            className={workspace.secondary}
            href={
              state.status === "profile"
                ? "/demo?view=profile"
                : "/login?entry=demo"
            }
          >
            {t(
              state.status === "profile"
                ? "demoWorkspaceStartProfile"
                : "onboardingLogIn",
            )}
          </Link>
        </div>
      )}
      {state.status === "ready" && (
        <MatchResults
          result={state.result}
          format={format}
          onFormat={setFormat}
        />
      )}
    </section>
  );
}

function MatchResults({
  result,
  format,
  onFormat,
}: {
  result: DemoMatchResult;
  format: Format;
  onFormat: (format: Format) => void;
}) {
  const t = useTranslations();
  const { id, interpretedSkill, candidates } = result;
  const visible = candidates.filter(
    (candidate) => format === "all" || candidate.kind === format,
  );
  const hasSwap = candidates.some((candidate) => candidate.kind === "SWAP");
  const hasLesson = candidates.some((candidate) => candidate.kind === "LESSON");

  return (
    <section className={styles.results} aria-labelledby="demo-match-results">
      <header className={workspace.panel}>
        <h2 id="demo-match-results">{t("demoMatchResults")}</h2>
        {interpretedSkill && (
          <p role="status">
            {t("demoMatchMatchedSkill")} · <strong>{interpretedSkill}</strong>
          </p>
        )}
        {candidates.length > 0 && (
          <div
            className={fields.actions}
            role="group"
            aria-label={t("demoMatchFilter")}
          >
            {formatFilters.map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={workspace.secondary}
                aria-pressed={format === value}
                onClick={() => onFormat(value)}
              >
                {t(label)}
              </button>
            ))}
          </div>
        )}
      </header>

      {!hasSwap && hasLesson && (
        <div className={styles.fallback}>
          <p>{t("demoMatchLessonFallback")}</p>
          {format === "SWAP" && (
            <button
              type="button"
              className={workspace.secondary}
              onClick={() => onFormat("LESSON")}
            >
              {t("demoMatchSeeLessons")}
            </button>
          )}
        </div>
      )}

      {!visible.length && (
        <div className={workspace.panel} role="status">
          <p>
            {t(
              !interpretedSkill
                ? "demoMatchUnknown"
                : candidates.length
                  ? "demoMatchNoFormat"
                  : "demoMatchEmpty",
            )}
          </p>
          {!candidates.length && (
            <Link className={workspace.secondary} href="/demo?view=explore">
              {t("demoWorkspaceExplore")}
            </Link>
          )}
        </div>
      )}

      {visible.length > 0 && (
        <ul className={fields.profileList}>
          {visible.map((candidate) => (
            <li key={candidate.id} className={workspace.panel}>
              <MatchCard candidate={candidate} matchId={id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MatchCard({
  candidate,
  matchId,
}: {
  candidate: DemoMatchCandidate;
  matchId: string;
}) {
  const t = useTranslations();
  const explore = new URLSearchParams({ view: "explore", q: candidate.name });
  const offer = new URLSearchParams({
    view: "offer",
    partner: candidate.id,
    skill: candidate.learn,
    match: matchId,
  });
  return (
    <>
      <header className={styles.cardHeader}>
        <div className={styles.headingText}>
          <p className={styles.mode}>
            {t(candidate.kind === "SWAP" ? "demoMatchSwap" : "demoMatchLesson")}
          </p>
          <h3 className={styles.cardName}>{candidate.name}</h3>
          <p className={fields.hint}>
            {t(
              candidate.city === "almaty"
                ? "prototypeAlmaty"
                : "prototypeAstana",
            )}
          </p>
        </div>
        <dl className={styles.score}>
          <dt>{t("demoMatchScore")}</dt>
          <dd>{candidate.score}</dd>
        </dl>
      </header>
      <MatchDirections candidate={candidate} />
      <p className={fields.hint}>
        {t(
          candidate.factors.time > 0
            ? "demoMatchTimeOverlap"
            : "demoMatchTimeNoOverlap",
        )}
      </p>
      <details className={workspace.profileDetails}>
        <summary>{t("demoMatchWhy")}</summary>
        <dl className={styles.factors}>
          {factorLabels
            .filter(
              ([factor]) => candidate.kind === "SWAP" || factor !== "mutual",
            )
            .map(([factor, label]) => (
              <div key={factor}>
                <dt>{t(label)}</dt>
                <dd>{candidate.factors[factor]}</dd>
              </div>
            ))}
        </dl>
        <p className={fields.hint}>{t("demoMatchReliabilityNote")}</p>
      </details>
      <div className={fields.actions}>
        <Link className={workspace.primary} href={`/demo?${offer}`}>
          {t(
            candidate.kind === "SWAP"
              ? "demoMatchPreviewSwap"
              : "demoMatchPreviewLesson",
          )}
        </Link>
        <Link className={workspace.secondary} href={`/demo?${explore}`}>
          {t("demoWorkspaceProfile")}
        </Link>
      </div>
    </>
  );
}

export function MatchDirections({
  candidate,
}: {
  candidate: DemoMatchCandidate;
}) {
  const t = useTranslations();
  return (
    <dl
      className={`${workspace.commitments} ${styles.directions} ${candidate.kind === "LESSON" ? styles.oneDirection : ""}`}
    >
      <div>
        <dt>{t("demoWorkspaceYouLearn")}</dt>
        <dd>{candidate.learn}</dd>
      </div>
      {candidate.kind === "SWAP" && candidate.teach && (
        <div>
          <dt>{t("demoWorkspaceYouTeach")}</dt>
          <dd>{candidate.teach}</dd>
        </div>
      )}
    </dl>
  );
}
