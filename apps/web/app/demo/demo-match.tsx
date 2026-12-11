"use client";

import {
  ArrowRight,
  ArrowUp,
  Bookmark,
  CalendarDays,
  Check,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  DemoMatchCandidate,
  DemoMatchResult,
} from "@/src/contracts/demo-match";
import type { Locale } from "@/src/i18n/config";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { DemoAiSource } from "./demo-ai-controls";
import {
  ArtPortrait,
  ExchangeDirection,
  KoiMotion,
  SkillChip,
} from "./demo-art";
import { aiArt, type AiArtKey } from "./demo-match-art-copy";
import { days } from "./demo-profile-labels";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-match.module.css";

type Format = "all" | DemoMatchCandidate["kind"];
type State =
  | { status: "idle" | "loading" | "profile" | "auth" | "invalid" | "error" }
  | { status: "ready"; result: DemoMatchResult };
type Viewer = { id: string; name: string; synthetic?: boolean };
type SavedMatch = {
  viewer: string;
  entry: string;
  goal: string;
  skill: string;
  clarification: string;
  result: DemoMatchResult;
};
let lastMatch: SavedMatch | undefined;

const formats = [
  ["all", "demoMatchAllFormats"],
  ["SWAP", "demoMatchSwaps"],
  ["LESSON", "demoMatchLessons"],
] as const;
const levelLabels = {
  beginner: "demoProfileBeginner",
  intermediate: "demoProfileIntermediate",
  advanced: "demoProfileAdvanced",
} as const;

function getArt(language: Locale) {
  return (key: AiArtKey) => aiArt[language][key];
}

export function DemoMatch({
  configured,
  initialSkill,
  viewer,
  sharedReturn,
}: {
  configured: boolean;
  initialSkill: string;
  viewer?: Viewer;
  sharedReturn?: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const a = getArt(language);
  const previous =
    sharedReturn &&
    viewer &&
    viewer.id === lastMatch?.viewer &&
    initialSkill === lastMatch.entry
      ? lastMatch
      : undefined;
  const [goal, setGoal] = useState(previous?.goal ?? initialSkill.slice(0, 50));
  const [skill, setSkill] = useState(
    previous?.skill ?? initialSkill.slice(0, 50),
  );
  const [clarification, setClarification] = useState(
    previous?.clarification ?? "",
  );
  const [format, setFormat] = useState<Format>("all");
  const [state, setState] = useState<State>(
    previous
      ? { status: "ready", result: previous.result }
      : { status: "idle" },
  );
  const [showSkill, setShowSkill] = useState(Boolean(initialSkill));
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const skillInput = useRef<HTMLInputElement>(null);
  const pending = state.status === "loading";

  useEffect(() => () => request.current?.abort(), []);

  async function search(nextClarification?: string) {
    if (request.current) return;
    const cleanGoal = goal.trim();
    const cleanSkill = skill.trim();
    const clause = nextClarification?.trim() || undefined;
    if (cleanGoal.length < 2 || (clause !== undefined && clause.length < 2)) {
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
          mode: configured ? "live" : "local",
          locale: language,
          ...(cleanSkill && { skill: cleanSkill }),
          ...(clause && { clarification: clause }),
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
      if (controller.signal.aborted) return;
      if (viewer) {
        lastMatch = {
          viewer: viewer.id,
          entry: initialSkill,
          goal: cleanGoal,
          skill: cleanSkill,
          clarification: clause ?? "",
          result,
        };
      }
      setState({ status: "ready", result });
    } catch {
      if (!controller.signal.aborted) setState({ status: "error" });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search(clarification);
  }

  const examples = [
    ["figma", "figmaPrompt"],
    ["python", "pythonPrompt"],
    ["data", "dataPrompt"],
  ] as const;

  return (
    <section className={styles.studio} aria-labelledby="demo-match-title">
      <header className={styles.artHeader}>
        <KoiMotion pending={pending} />
        <div>
          <h1 id="demo-match-title">{a("title")}</h1>
          <p>{a("subtitle")}</p>
        </div>
      </header>
      <form className={styles.studioForm} onSubmit={submit} aria-busy={pending}>
        <div className={styles.composer}>
          <label htmlFor="demo-match-goal">{t("demoMatchGoal")}</label>
          <textarea
            id="demo-match-goal"
            ref={input}
            rows={2}
            minLength={2}
            maxLength={240}
            required
            disabled={pending}
            placeholder={a("prompt")}
            value={goal}
            onChange={(event) => {
              setGoal(event.target.value);
              setClarification("");
            }}
          />
          <button
            type="submit"
            className={styles.send}
            disabled={pending}
            aria-label={t("demoMatchSubmit")}
          >
            <ArrowUp aria-hidden="true" size={22} />
          </button>
        </div>
        {showSkill && (
          <label className={styles.manualSkill}>
            {t("demoMatchSkill")}
            <input
              ref={skillInput}
              value={skill}
              maxLength={50}
              disabled={pending}
              onChange={(event) => setSkill(event.target.value)}
            />
          </label>
        )}
        <div className={styles.exampleRow}>
          {examples.map(([label, prompt]) => (
            <button
              type="button"
              disabled={pending}
              key={label}
              onClick={() => {
                setGoal(a(prompt));
                setSkill("");
                setClarification("");
                input.current?.focus();
              }}
            >
              <Sparkles aria-hidden="true" size={16} /> {a(label)}
            </button>
          ))}
        </div>
        <p className={styles.provider}>
          {configured ? a("provider") : t("demoAiDemo")}
        </p>
        {pending && (
          <div className={styles.loadingRow}>
            <p role="status">{t("demoMatchPending")}</p>
            <button
              type="button"
              className={workspace.secondary}
              onClick={() => {
                request.current?.abort();
                request.current = null;
                setState({ status: "idle" });
                requestAnimationFrame(() => input.current?.focus());
              }}
            >
              {t("demoAiCancel")}
            </button>
          </div>
        )}
      </form>

      {state.status === "invalid" && (
        <p className={styles.error} role="alert">
          {t("demoMatchInvalid")}
        </p>
      )}
      {state.status === "error" && (
        <p className={styles.error} role="alert">
          {t("demoMatchError")}
        </p>
      )}
      {(state.status === "profile" || state.status === "auth") && (
        <div className={styles.empty}>
          <p role="alert">
            {t(
              state.status === "profile"
                ? "demoMatchProfileRequired"
                : "demoMatchSignInRequired",
            )}
          </p>
          <Link
            className={workspace.primary}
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
          viewer={viewer}
          entry={initialSkill}
          language={language}
          clarification={clarification}
          onClarification={setClarification}
          onRefine={() => void search(clarification)}
          onEdit={(selected) => {
            setSkill(selected);
            setShowSkill(true);
            requestAnimationFrame(() => skillInput.current?.focus());
          }}
        />
      )}
    </section>
  );
}

function MatchResults({
  result,
  format,
  onFormat,
  onEdit,
  onRefine,
  clarification,
  onClarification,
  viewer,
  entry,
  language,
}: {
  result: DemoMatchResult;
  format: Format;
  onFormat: (format: Format) => void;
  onEdit: (skill: string) => void;
  onRefine: () => void;
  clarification: string;
  onClarification: (text: string) => void;
  viewer?: Viewer;
  entry: string;
  language: Locale;
}) {
  const t = useTranslations();
  const a = getArt(language);
  const shown = result.candidates.filter(
    (candidate) => format === "all" || candidate.kind === format,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <section className={styles.results} aria-labelledby="demo-match-results">
      <header className={styles.resultsHeader}>
        <div className={styles.resultHeading}>
          <h2 id="demo-match-results" ref={heading} tabIndex={-1}>
            {t("demoMatchResults")}
          </h2>
          <DemoAiSource mode={result.mode} fallback={result.fallback} />
        </div>
        {result.interpretedSkill && (
          <div className={styles.interpreted}>
            <SkillChip skill={result.interpretedSkill} />
            {result.intent?.level && (
              <span>{t(levelLabels[result.intent.level])}</span>
            )}
            <button
              type="button"
              className={styles.quiet}
              onClick={() => onEdit(result.interpretedSkill!)}
            >
              {t("demoAiEditSkill")}
            </button>
          </div>
        )}
        {result.intent && <p>{result.intent.focus}</p>}
      </header>
      <form
        className={styles.refinement}
        onSubmit={(event) => {
          event.preventDefault();
          onRefine();
        }}
      >
        <label htmlFor="match-refinement">{a("refine")}</label>
        <div>
          <input
            id="match-refinement"
            value={clarification}
            maxLength={160}
            minLength={2}
            required
            placeholder={a("refinePrompt")}
            onChange={(event) => onClarification(event.target.value)}
          />
          <button className={workspace.secondary} type="submit">
            {a("apply")}
          </button>
        </div>
      </form>
      {result.candidates.length > 0 && (
        <div
          className={styles.filterRow}
          role="group"
          aria-label={t("demoMatchFilter")}
        >
          {formats.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={format === value}
              onClick={() => onFormat(value)}
            >
              {t(label)}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <div className={styles.empty} role="status">
          <p>
            {t(
              !result.interpretedSkill
                ? "demoMatchUnknown"
                : result.candidates.length
                  ? "demoMatchNoFormat"
                  : "demoMatchEmpty",
            )}
          </p>
          {format === "SWAP" &&
            result.candidates.some(({ kind }) => kind === "LESSON") && (
              <button
                type="button"
                className={workspace.secondary}
                onClick={() => onFormat("LESSON")}
              >
                {t("demoMatchSeeLessons")}
              </button>
            )}
          {!result.candidates.length && (
            <Link className={workspace.secondary} href="/demo?view=explore">
              {t("demoWorkspaceExplore")}
            </Link>
          )}
        </div>
      ) : (
        <ul className={styles.matchList}>
          {shown.map((candidate, index) => (
            <li
              className={styles.matchCard}
              data-featured={index === 0}
              key={candidate.id}
            >
              <MatchCard
                candidate={candidate}
                matchId={result.id}
                viewer={viewer}
                entry={entry}
                featured={index === 0}
                language={language}
              />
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
  viewer,
  entry,
  language,
  featured,
}: {
  candidate: DemoMatchCandidate;
  matchId: string;
  viewer?: Viewer;
  entry: string;
  language: Locale;
  featured: boolean;
}) {
  const t = useTranslations();
  const a = getArt(language);
  const [saved, setSaved] = useState(Boolean(candidate.saved));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const returns = new URLSearchParams({
    view: "match",
    resume: "1",
    ...(entry && { q: entry }),
  });
  const navigateBack = `/demo?${returns}`;
  const explore = new URLSearchParams({
    view: "explore",
    profile: candidate.id,
    skill: candidate.learn,
    match: matchId,
    return: navigateBack,
  });
  const offer = new URLSearchParams({
    view: "offer",
    partner: candidate.id,
    skill: candidate.learn,
    match: matchId,
    return: navigateBack,
  });
  const shared = candidate.sharedAvailability ?? [];
  const profileUrl = `/demo?${explore}`;
  async function toggleSave() {
    if (saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      const response = await fetch(`/api/demo/catalog/${candidate.id}/save`, {
        method: saved ? "DELETE" : "PUT",
      });
      if (!response.ok) throw Error();
      setSaved(!saved);
      const stored = lastMatch?.result.candidates.find(
        ({ id }) => id === candidate.id,
      );
      if (stored) stored.saved = !saved;
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <header className={styles.cardHeader}>
        <div>
          <p>
            {t(candidate.kind === "SWAP" ? "demoMatchSwap" : "demoMatchLesson")}
          </p>
        </div>
        {viewer && (
          <button
            type="button"
            className={styles.bookmark}
            aria-pressed={saved}
            aria-label={`${t("demoCatalogSave")} · ${candidate.name}`}
            disabled={saving}
            onClick={() => void toggleSave()}
          >
            <Bookmark
              size={21}
              aria-hidden="true"
              fill={saved ? "currentColor" : "none"}
            />
          </button>
        )}
      </header>
      <div className={styles.pages}>
        <div className={styles.pagePerson}>
          <ArtPortrait
            name={candidate.name}
            synthetic={candidate.synthetic && candidate.bookable}
            size={featured ? "lg" : "sm"}
          />
          <h3>{candidate.name}</h3>
          <span>{t("demoWorkspaceYouLearn")}</span>
          <SkillChip skill={candidate.learn} tone="offer" />
        </div>
        {viewer && (
          <>
            <ExchangeDirection className={styles.swap} />
            <div className={styles.pagePerson}>
              <ArtPortrait
                name={viewer.name}
                synthetic={viewer.synthetic}
                size={featured ? "lg" : "sm"}
              />
              <strong>{viewer.name}</strong>
              {candidate.teach ? (
                <>
                  <span>{t("demoWorkspaceYouTeach")}</span>
                  <SkillChip skill={candidate.teach} tone="learn" />
                </>
              ) : (
                <span>{t("demoSessionYouLearn")}</span>
              )}
            </div>
          </>
        )}
      </div>
      <div className={styles.reasons}>
        <h4>{t("demoMatchWhy")}</h4>
        <p>
          {t(
            candidate.teach ? "demoMatchExplainSwap" : "demoMatchExplainLesson",
          )
            .replaceAll("{learn}", candidate.learn)
            .replaceAll("{teach}", candidate.teach ?? "")}
        </p>
        {shared.length > 0 ? (
          <p className={styles.hours}>
            <CalendarDays size={17} aria-hidden="true" />
            <span>
              {shared
                .map(
                  ({ day, start, end }) =>
                    `${t(days.find(([key]) => key === day)![1])} ${start}–${end}`,
                )
                .join(" · ")}{" "}
              · {t("demoMatchLocalTime")}
            </span>
          </p>
        ) : (
          <p>{t("demoMatchTimeNoOverlap")}</p>
        )}
        {candidate.factors.language > 0 && (
          <p className={styles.hours}>
            <Check size={17} aria-hidden="true" /> {a("sharedLanguage")}
          </p>
        )}
        {candidate.synthetic && (
          <p>
            {t(
              candidate.bookable
                ? "demoCatalogRehearsalPartner"
                : "demoCatalogBrowseOnly",
            )}
          </p>
        )}
        {saveError && <p role="alert">{t("demoCatalogSaveError")}</p>}
      </div>
      <div className={styles.cardActions}>
        {candidate.bookable ? (
          <Link className={workspace.primary} href={`/demo?${offer}`}>
            {a("propose")} <ArrowRight size={17} aria-hidden="true" />
          </Link>
        ) : (
          <p>{t("demoMatchCatalogOnly")}</p>
        )}
        <Link href={profileUrl} className={workspace.secondary}>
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
    <div className={styles.directions}>
      <div>
        <span>{t("demoWorkspaceYouLearn")}</span>
        <SkillChip skill={candidate.learn} />
      </div>
      {candidate.kind === "SWAP" && candidate.teach && (
        <div>
          <span>{t("demoWorkspaceYouTeach")}</span>
          <SkillChip skill={candidate.teach} tone="learn" />
        </div>
      )}
    </div>
  );
}
