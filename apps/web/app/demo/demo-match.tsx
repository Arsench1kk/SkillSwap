"use client";

import {
  ArrowRight,
  ArrowUp,
  Bookmark,
  CalendarDays,
  Pencil,
  Check,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  maxPriorMatchClarifications,
  type DemoMatchCandidate,
  type DemoMatchResult,
} from "@/src/contracts/demo-match";
import type { Locale } from "@/src/i18n/config";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { DemoAiSource } from "./demo-ai-controls";
import {
  ArtPortrait,
  ExchangeDirection,
  KoiMotion,
  OpenPages,
  SkillChip,
} from "./demo-art";
import { aiArt, type AiArtKey } from "./demo-match-art-copy";
import { days } from "./demo-profile-labels";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-match.module.css";

type Format = "all" | DemoMatchCandidate["kind"];
type SearchStatus =
  "idle" | "loading" | "profile" | "auth" | "invalid" | "error";
type Viewer = { id: string; name: string; synthetic?: boolean };
type SavedMatch = {
  viewer: string;
  entry: string;
  goal: string;
  skill: string;
  turns: string[];
  result: DemoMatchResult;
};
let lastMatch: SavedMatch | undefined;

// The latest result also survives a reload of the same tab. It is keyed by
// account, holds only what the match API returned to this viewer, and is
// cleared when the tab closes.
const storageKey = (viewer: string) => `skillswap:demo-match:${viewer}`;

function rememberMatch(saved: SavedMatch) {
  lastMatch = saved;
  try {
    sessionStorage.setItem(storageKey(saved.viewer), JSON.stringify(saved));
  } catch {
    // Storage can be full or disabled; the in-memory copy still works.
  }
}

function storedMatch(viewer: string, entry: string) {
  try {
    const raw = sessionStorage.getItem(storageKey(viewer));
    const saved = raw ? (JSON.parse(raw) as Partial<SavedMatch>) : undefined;
    if (
      saved?.viewer === viewer &&
      saved.entry === entry &&
      typeof saved.goal === "string" &&
      typeof saved.skill === "string" &&
      Array.isArray(saved.turns) &&
      Array.isArray(saved.result?.candidates)
    )
      return saved as SavedMatch;
  } catch {
    // Ignore unreadable or outdated entries.
  }
  return undefined;
}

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
  const [clarification, setClarification] = useState("");
  const [turns, setTurns] = useState(previous?.turns ?? []);
  const [format, setFormat] = useState<Format>("all");
  const [result, setResult] = useState(previous?.result);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [editing, setEditing] = useState(!previous);
  const [showSkill, setShowSkill] = useState(Boolean(initialSkill));
  const [refineOpen, setRefineOpen] = useState(false);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const skillInput = useRef<HTMLInputElement>(null);
  const refineInput = useRef<HTMLInputElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const pending = status === "loading";

  useEffect(() => () => request.current?.abort(), []);

  const viewerId = viewer?.id;
  useEffect(() => {
    if (previous || !viewerId) return;
    const saved = storedMatch(viewerId, initialSkill);
    if (!saved) return;
    lastMatch = saved;
    // Restoring browser-only state after hydration keeps server and client
    // markup identical on first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGoal(saved.goal);
    setSkill(saved.skill);
    setTurns(saved.turns);
    setResult(saved.result);
    setEditing(false);
    // Only the first render decides whether a stored result applies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function search(nextClarification?: string) {
    if (request.current) return;
    const cleanGoal = goal.trim();
    const cleanSkill = skill.trim();
    const clause = nextClarification?.trim() || undefined;
    if (cleanGoal.length < 2 || (clause !== undefined && clause.length < 2)) {
      setStatus("invalid");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setStatus("loading");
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
          ...(clause && {
            clarification: clause,
            ...(turns.length > 0 && {
              clarifications: turns.slice(-maxPriorMatchClarifications),
            }),
          }),
        }),
      });
      if (!response.ok) {
        const failure =
          response.status === 409
            ? "profile"
            : response.status === 401
              ? "auth"
              : response.status === 400
                ? "invalid"
                : "error";
        if (!controller.signal.aborted) setStatus(failure);
        return;
      }
      const nextResult: DemoMatchResult = await response.json();
      if (controller.signal.aborted) return;
      const nextTurns = clause
        ? [...turns.slice(-maxPriorMatchClarifications), clause]
        : [];
      if (viewer) {
        rememberMatch({
          viewer: viewer.id,
          entry: initialSkill,
          goal: cleanGoal,
          skill: cleanSkill,
          turns: nextTurns,
          result: nextResult,
        });
      }
      setFormat("all");
      setGoal(cleanGoal);
      setTurns(nextTurns);
      setResult(nextResult);
      setClarification("");
      setEditing(false);
      setStatus("idle");
      requestAnimationFrame(() => resultsHeading.current?.focus());
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function cancelSearch() {
    request.current?.abort();
    request.current = null;
    setStatus("idle");
    requestAnimationFrame(() =>
      (editing ? input : refineInput).current?.focus(),
    );
  }

  function editGoal(
    selectedSkill?: string,
    focusSkill = Boolean(selectedSkill),
  ) {
    if (selectedSkill) setSkill(selectedSkill);
    // The unknown-skill state asks for the skill field, so it must be shown
    // even when the search started without a skill.
    if (focusSkill) setShowSkill(true);
    setEditing(true);
    setStatus("idle");
    requestAnimationFrame(() =>
      (focusSkill ? skillInput : input).current?.focus(),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search();
  }

  const examples = [
    ["figma", "figmaPrompt"],
    ["python", "pythonPrompt"],
    ["data", "dataPrompt"],
  ] as const;

  return (
    <section
      className={styles.studio}
      aria-labelledby="demo-match-title"
      data-compact={!editing}
    >
      <header className={styles.artHeader}>
        <div className={styles.intro}>
          <h1 id="demo-match-title">{a("title")}</h1>
          {editing && <p>{a("subtitle")}</p>}
        </div>
        <div className={styles.water}>
          <KoiMotion
            pending={pending}
            found={Boolean(result?.candidates.length)}
          />
        </div>
      </header>
      {editing ? (
        <form
          className={styles.studioForm}
          onSubmit={submit}
          aria-busy={pending}
        >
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
              onChange={(event) => setGoal(event.target.value)}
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
        </form>
      ) : (
        <section className={styles.conversation} aria-label={a("conversation")}>
          <div className={styles.goalLine}>
            <div>
              <span>{t("demoMatchGoal")}</span>
              <p>{goal}</p>
            </div>
            <button
              type="button"
              className={styles.quiet}
              onClick={() => editGoal()}
              disabled={pending}
              aria-label={a("editGoal")}
              title={a("editGoal")}
            >
              <Pencil size={18} aria-hidden="true" />
            </button>
          </div>
          {turns.length > 1 && (
            <details className={styles.previousTurns}>
              <summary>{a("earlierRefinements")}</summary>
              <ol>
                {turns.slice(0, -1).map((turn, index) => (
                  <li key={index}>{turn}</li>
                ))}
              </ol>
            </details>
          )}
          {turns.length > 0 && (
            <div className={styles.latestTurn}>
              <span>{a("latestRefinement")}</span>
              <p>{turns.at(-1)}</p>
            </div>
          )}
          {!refineOpen && status === "idle" && (
            <button
              type="button"
              className={`${workspace.secondary} ${styles.refineToggle}`}
              aria-expanded="false"
              aria-controls="match-refinement-form"
              onClick={() => {
                setRefineOpen(true);
                requestAnimationFrame(() => refineInput.current?.focus());
              }}
            >
              <SlidersHorizontal size={18} aria-hidden="true" />
              {a("refine")}
            </button>
          )}
          <form
            id="match-refinement-form"
            className={styles.refinement}
            data-open={refineOpen || status !== "idle"}
            aria-busy={pending}
            onSubmit={(event) => {
              event.preventDefault();
              void search(clarification);
            }}
          >
            <label htmlFor="match-refinement">{a("refine")}</label>
            <div>
              <input
                id="match-refinement"
                ref={refineInput}
                value={clarification}
                maxLength={160}
                minLength={2}
                required
                disabled={pending}
                placeholder={a("refinePrompt")}
                onChange={(event) => setClarification(event.target.value)}
              />
              <button
                className={workspace.secondary}
                type="submit"
                disabled={pending}
              >
                <ArrowUp size={18} aria-hidden="true" />
                {a("apply")}
              </button>
            </div>
          </form>
        </section>
      )}

      {pending && (
        <div className={styles.loadingRow}>
          <p role="status">{t("demoMatchPending")}</p>
          <button
            type="button"
            className={workspace.secondary}
            onClick={cancelSearch}
          >
            {t("demoAiCancel")}
          </button>
        </div>
      )}

      {status === "invalid" && (
        <p className={styles.error} role="alert">
          {t("demoMatchInvalid")}
        </p>
      )}
      {status === "error" && (
        <p className={styles.error} role="alert">
          {editing ? t("demoMatchError") : a("refinementError")}
        </p>
      )}
      {(status === "profile" || status === "auth") && (
        <div className={styles.empty}>
          <p role="alert">
            {t(
              status === "profile"
                ? "demoMatchProfileRequired"
                : "demoMatchSignInRequired",
            )}
          </p>
          <Link
            className={workspace.primary}
            href={
              status === "profile" ? "/demo?view=profile" : "/login?entry=demo"
            }
          >
            {t(
              status === "profile"
                ? "demoWorkspaceStartProfile"
                : "onboardingLogIn",
            )}
          </Link>
        </div>
      )}

      {!editing &&
        result &&
        !pending &&
        status !== "profile" &&
        status !== "auth" && (
          <MatchResults
            result={result}
            heading={resultsHeading}
            format={format}
            onFormat={setFormat}
            viewer={viewer}
            entry={initialSkill}
            language={language}
            onEdit={editGoal}
            onEnterSkill={() => editGoal(undefined, true)}
          />
        )}
    </section>
  );
}

function MatchResults({
  result,
  heading,
  format,
  onFormat,
  onEdit,
  onEnterSkill,
  viewer,
  entry,
  language,
}: {
  result: DemoMatchResult;
  heading: React.RefObject<HTMLHeadingElement | null>;
  format: Format;
  onFormat: (format: Format) => void;
  onEdit: (skill: string) => void;
  onEnterSkill: () => void;
  viewer?: Viewer;
  entry: string;
  language: Locale;
}) {
  const t = useTranslations();
  const shown = result.candidates.filter(
    (candidate) => format === "all" || candidate.kind === format,
  );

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
          {!result.interpretedSkill && (
            <button
              type="button"
              className={workspace.primary}
              onClick={onEnterSkill}
            >
              {t("demoAiEditSkill")}
            </button>
          )}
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
              key={`${result.id}-${candidate.id}`}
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
      if (stored && lastMatch) {
        stored.saved = !saved;
        rememberMatch(lastMatch);
      }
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
      {featured && viewer ? (
        <OpenPages className={styles.pairStage}>
          <div className={styles.pages}>
            <div className={styles.pagePerson}>
              <ArtPortrait
                name={viewer.name}
                synthetic={viewer.synthetic}
                size="lg"
              />
              <strong>{viewer.name}</strong>
              {candidate.teach ? (
                <>
                  <span>{t("demoWorkspaceYouTeach")}</span>
                  <SkillChip skill={candidate.teach} tone="offer" />
                </>
              ) : (
                <span>{t("demoSessionYouLearn")}</span>
              )}
            </div>
            <ExchangeDirection className={styles.swap} />
            <div className={styles.pagePerson}>
              <ArtPortrait
                name={candidate.name}
                synthetic={candidate.synthetic && candidate.bookable}
                size="lg"
              />
              <h3>{candidate.name}</h3>
              <span>{t("demoWorkspaceYouLearn")}</span>
              <SkillChip skill={candidate.learn} tone="learn" />
            </div>
          </div>
        </OpenPages>
      ) : (
        <div className={styles.candidateProfile}>
          <ArtPortrait
            name={candidate.name}
            synthetic={candidate.synthetic && candidate.bookable}
            size="sm"
          />
          <div>
            <h3>{candidate.name}</h3>
            <MatchDirections candidate={candidate} />
          </div>
        </div>
      )}
      <div className={styles.reasons}>
        {featured && <h4>{t("demoMatchWhy")}</h4>}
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
