"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleHelp,
  Clock3,
  FileText,
  Link2,
  Maximize,
  MessageCircle,
  Minimize,
  PanelTop,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import {
  learningTabs,
  resourceLink,
  type LearningTab,
} from "@/src/contracts/learning-workspace";
import { useLanguage } from "@/src/i18n/provider";
import { ArtPortrait, OpenPages, PearlPair, SkillIcon } from "./demo-art";
import { DemoLearning } from "./demo-learning";
import { DemoStudyPlan } from "./demo-study-plan";
import { DemoBoard } from "./demo-board";
import type { BoardProposal } from "./demo-board-model";
import { DemoCompanion } from "./demo-companion";
import { presentedLessonTitle } from "./demo-lesson-title";
import { formatOfferTime } from "./demo-offer-calendar";
import { roomCopy } from "./demo-room-workspace-copy";
import room from "./demo-room-workspace.module.css";
import { demoSessionExchangeHref, demoSessionStatusKey } from "./demo-sessions";
import workspace from "./demo-workspace.module.css";
import {
  useLessonNotebook,
  type LessonNotebookState,
} from "./use-lesson-notebook";

type Lesson = DemoExchange["lessons"][number];
type Phase = "before" | "live" | "recap";

const toolIcon = {
  plan: BookOpen,
  board: PanelTop,
  notes: FileText,
  resources: Link2,
  companion: CircleHelp,
};

export function DemoRoomWorkspace({
  exchange,
  lesson,
  liveAi,
  primary,
  feedback,
  report,
  onRefresh,
}: {
  exchange: DemoExchange;
  lesson: Lesson;
  liveAi: boolean;
  primary: ReactNode;
  feedback: ReactNode;
  report: ReactNode;
  onRefresh: () => void;
}) {
  const { language, translate: t } = useLanguage(),
    copy = roomCopy[language];
  const params = useSearchParams();
  const requested = params.get("tab");
  const [tab, setTab] = useState<LearningTab | null>(null);
  const [visited, setVisited] = useState<LearningTab[]>([]);
  const [focus, setFocus] = useState(false);
  const [proposal, setProposal] = useState<BoardProposal>();
  const focusButton = useRef<HTMLButtonElement>(null);
  const tabs = useRef<Partial<Record<LearningTab, HTMLButtonElement>>>({});
  const tabId = useId();
  const phase: Phase =
    lesson.status === "started"
      ? "live"
      : lesson.status === "scheduled"
        ? "before"
        : "recap";
  const requestedTab = learningTabs.find(
    (candidate) => candidate === requested,
  );
  const selected = tab ?? requestedTab ?? (phase === "live" ? "board" : "plan");
  const confirmed = lesson.status === "confirmed";
  const locked = ![
    "scheduled",
    "in_progress",
    "completed",
    "cancelled",
    "disputed",
    "resolved",
  ].includes(exchange.status);
  const reference = { exchange: exchange.id, lesson: lesson.id };
  const book = useLessonNotebook(reference, !locked);
  const skill = presentedLessonTitle(lesson.skill);
  const agreedGoal =
    exchange.kind === "LESSON" || lesson.id === exchange.lessons[0]?.id
      ? exchange.goal
      : "";
  const otherRole = lesson.role === "teach" ? copy.learner : copy.teacher;
  const ownRole =
    lesson.role === "teach" ? "demoSessionYouTeach" : "demoSessionYouLearn";
  const done = book.notebook?.stages.filter((stage) => stage.done) ?? [];
  const currentStage = book.notebook?.stages.find((stage) => !stage.done);
  const phaseTitle = copy[phase];
  const messaging = `/demo?view=messages&exchange=${encodeURIComponent(exchange.id)}`;
  const activeTools = learningTabs;
  const current = selected;
  const canGenerate =
    ["scheduled", "in_progress"].includes(exchange.status) &&
    !confirmed &&
    lesson.status !== "cancelled";

  useEffect(() => {
    if (!focus) return;
    function leave(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open], [popover]:popover-open"))
        return;
      setFocus(false);
      focusButton.current?.focus();
    }
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [focus]);

  function selectTab(target: LearningTab) {
    setTab(target);
    setVisited((previous) =>
      Array.from(new Set([...previous, current, target])),
    );
    const url = new URL(window.location.href);
    url.searchParams.set("tab", target);
    window.history.replaceState(null, "", url);
  }

  function keyNav(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = activeTools.length - 1;
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % activeTools.length
        : event.key === "ArrowLeft"
          ? (index + last) % activeTools.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    const target = activeTools[next];
    selectTab(target);
    tabs.current[target]?.focus();
  }

  function openBoard(next: BoardProposal) {
    setProposal(next);
    selectTab("board");
    tabs.current.board?.focus();
  }

  return (
    <div
      className={room.layout}
      data-study-focus={focus ? "true" : undefined}
      data-room-phase={phase}
    >
      <header className={room.roomBar}>
        <div className={room.tools}>
          <Link
            href="/demo?view=sessions"
            className={room.icon}
            aria-label={t("demoSessionBackList")}
            title={t("demoSessionBackList")}
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <span className={room.mode} title={copy.simulation}>
            <i aria-hidden="true" />
            {copy.demo}
          </span>
        </div>
        <div className={room.tools}>
          <Link
            href={demoSessionExchangeHref(exchange.id)}
            aria-label={t("demoSessionOpenExchange")}
            title={t("demoSessionOpenExchange")}
            className={room.exchangeLink}
          >
            <ArrowUpRight size={16} aria-hidden="true" />
            <span>{t("demoSessionOpenExchange")}</span>
          </Link>
          <Link
            href={messaging}
            className={room.icon}
            aria-label={t("demoMessageTitle")}
            title={t("demoMessageTitle")}
          >
            <MessageCircle size={19} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className={room.icon}
            aria-label={t("demoSessionRefresh")}
            title={t("demoSessionRefresh")}
            onClick={onRefresh}
          >
            <RefreshCw size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={room.icon}
            ref={focusButton}
            aria-pressed={focus}
            aria-label={focus ? copy.close : copy.focus}
            title={focus ? copy.close : copy.focus}
            onClick={() => setFocus((value) => !value)}
          >
            {focus ? (
              <Minimize size={19} aria-hidden="true" />
            ) : (
              <Maximize size={19} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <section className={room.hero} aria-labelledby="demo-session-room-title">
        <div className={room.intro}>
          <p className={room.phaseTitle}>
            {phaseTitle}
            {confirmed && (
              <span className={room.confirmed} aria-hidden="true" />
            )}
          </p>
          <h1 id="demo-session-room-title">
            <SkillIcon skill={skill} />
            {skill}
          </h1>
          <div className={room.metadata}>
            <span>
              <Clock3 size={16} aria-hidden="true" />
              {copy.duration}
            </span>
            <span className={room.status}>
              {t(demoSessionStatusKey(exchange, lesson))}
            </span>
          </div>
          {agreedGoal && (
            <div className={room.goal}>
              <h2>{copy.offerGoal}</h2>
              <p>{agreedGoal}</p>
            </div>
          )}
          <LessonClock phase={phase} lesson={lesson} />
          {primary}
        </div>
        <OpenPages className={room.participantSpread}>
          <div aria-label={copy.people} className={room.participants}>
            <div className={room.person}>
              {exchange.self && (
                <ArtPortrait
                  name={exchange.self}
                  synthetic={exchange.selfSynthetic}
                  size={phase === "live" ? "sm" : "lg"}
                />
              )}
              <strong>{exchange.self ?? t("demoSessionYourRole")}</strong>
              <span>{t(ownRole)}</span>
            </div>
            <div className={room.bridge} aria-hidden="true">
              {confirmed ? (
                <PearlPair single phase="released" />
              ) : (
                <BookOpen size={22} />
              )}
            </div>
            <div className={room.person}>
              <ArtPortrait
                name={exchange.partner}
                synthetic={exchange.partnerSynthetic}
                size={phase === "live" ? "sm" : "lg"}
              />
              <strong>{exchange.partner}</strong>
              <span>{otherRole}</span>
            </div>
          </div>
        </OpenPages>
      </section>

      {feedback}

      {!locked && (
        <div className={room.study}>
          <section className={room.workbench} aria-label={copy.toolset}>
            <div
              className={room.tabBar}
              role="tablist"
              aria-label={copy.toolset}
            >
              {activeTools.map((label, index) => {
                const Icon = toolIcon[label];
                return (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    id={`${tabId}-${label}`}
                    ref={(element) => {
                      if (element) tabs.current[label] = element;
                    }}
                    tabIndex={label === current ? 0 : -1}
                    aria-selected={label === current}
                    aria-controls={`${tabId}-${label}-panel`}
                    onClick={() => selectTab(label)}
                    onKeyDown={(event) => keyNav(event, index)}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{copy[label]}</span>
                  </button>
                );
              })}
            </div>
            {activeTools.map((label) => {
              const mounted =
                current === label ||
                visited.includes(label) ||
                label === "plan";
              return (
                <div
                  key={label}
                  id={`${tabId}-${label}-panel`}
                  className={room.toolPanel}
                  role="tabpanel"
                  aria-labelledby={`${tabId}-${label}`}
                  hidden={current !== label}
                >
                  {mounted &&
                    (label === "notes" ? (
                      <PersonalNotes state={book} />
                    ) : label === "resources" ? (
                      <PersonalResources state={book} />
                    ) : label === "board" ? (
                      <DemoBoard
                        reference={reference}
                        proposal={proposal}
                        onProposal={() => setProposal(undefined)}
                      />
                    ) : label === "companion" ? (
                      <DemoCompanion
                        liveAi={liveAi}
                        reference={reference}
                        skill={skill}
                        onBoard={canGenerate ? openBoard : undefined}
                      />
                    ) : (
                      <div className={room.legacyPlan}>
                        {lesson.role === "learn" && confirmed && (
                          <DemoLearning
                            configured={liveAi}
                            context={{ kind: "next", ...reference }}
                          />
                        )}
                        <DemoStudyPlan
                          reference={reference}
                          skill={skill}
                          goal={agreedGoal}
                          liveAi={liveAi}
                          canGenerate={canGenerate}
                          notebook={book.notebook ?? null}
                          save={book.save}
                          onBoard={openBoard}
                        />
                      </div>
                    ))}
                </div>
              );
            })}
          </section>

          <aside className={room.guide}>
            {phase === "before" ? (
              <>
                <h2>{copy.prep}</h2>
                <p>{copy.readiness}</p>
                {
                  <button
                    type="button"
                    onClick={() => {
                      selectTab("companion");
                      tabs.current.companion?.focus();
                    }}
                    className={room.textLink}
                  >
                    {copy.companion}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                }
              </>
            ) : phase === "live" ? (
              <>
                <h2>{currentStage ? copy.step : copy.plan}</h2>
                <p>
                  {currentStage?.title ??
                    (done.length ? copy.duringHint : copy.noAgenda)}
                </p>
              </>
            ) : (
              <>
                <h2>{copy.finish}</h2>
                <p>{copy.recapHint}</p>
              </>
            )}
            {book.notebook && book.notebook.stages.length > 0 && (
              <div className={room.progress}>
                <div>
                  <span>{copy.planProgress}</span>
                  <strong>
                    {done.length}/{book.notebook.stages.length}
                  </strong>
                </div>
                <progress
                  value={done.length}
                  max={book.notebook.stages.length}
                  aria-label={copy.planProgress}
                />
              </div>
            )}
            <div className={room.guideLinks}>
              {confirmed && (
                <Link
                  href={`/demo?view=feedback&exchange=${encodeURIComponent(exchange.id)}&lesson=${encodeURIComponent(lesson.id)}`}
                  className={room.textLink}
                >
                  {t("demoRoomFeedback")}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              )}
              {confirmed && (
                <Link
                  href="/demo?view=wallet#demo-wallet-activity"
                  className={room.textLink}
                >
                  {t("demoLearningWallet")}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              )}
              <Link href="/demo?view=library" className={room.textLink}>
                {copy.library}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              {report}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function LessonClock({ phase, lesson }: { phase: Phase; lesson: Lesson }) {
  const { language } = useLanguage(),
    copy = roomCopy[language];
  const [now, setNow] = useState(() => Date.now());
  const startsAt = Date.parse(lesson.startsAt);
  const liveFrom = lesson.startedAt ? Date.parse(lesson.startedAt) : NaN;
  const running = phase === "live" && Number.isFinite(liveFrom);
  const counting = phase === "before" && startsAt > now;
  const needsClock = phase === "before" || running;
  useEffect(() => {
    if (!needsClock) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [needsClock]);
  if (phase === "recap" || (phase === "live" && !running)) return null;
  const seconds = Math.max(
    0,
    Math.floor((running ? now - liveFrom : startsAt - now) / 1000),
  );
  const elapsed = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
  return (
    <div className={room.clock} data-live={running ? "true" : undefined}>
      {phase === "before" && (
        <div>
          <span>{copy.upcoming}</span>
          <time dateTime={lesson.startsAt}>
            {formatOfferTime(new Date(startsAt), language)}
          </time>
        </div>
      )}
      {(running || counting) && (
        <div>
          <span>{running ? copy.elapsed : copy.begins}</span>
          <b role="timer" aria-live="off">
            {elapsed}
          </b>
        </div>
      )}
    </div>
  );
}

function NotebookFeedback({ state }: { state: LessonNotebookState }) {
  const { language, translate: t } = useLanguage(),
    copy = roomCopy[language];
  if (state.working)
    return (
      <p role="status" className={room.formStatus}>
        {copy.saving}
      </p>
    );
  if (state.state === "loading")
    return (
      <p role="status" className={room.formStatus}>
        {copy.load}
      </p>
    );
  if (state.state === "loadFailed")
    return (
      <div className={room.formStatus}>
        <p role="alert">{copy.error}</p>
        <button
          type="button"
          className={workspace.secondary}
          onClick={state.retry}
        >
          {t("prototypeRetry")}
        </button>
      </div>
    );
  if (state.state === "conflict" || state.state === "saveFailed")
    return (
      <p role="alert" className={room.formStatus}>
        {state.state === "conflict" ? copy.conflict : copy.writeError}
      </p>
    );
  if (state.state === "saved")
    return (
      <p className={room.saved} role="status">
        <Check size={16} aria-hidden="true" />
        {copy.saved}
      </p>
    );
  return null;
}

function PersonalNotes({ state }: { state: LessonNotebookState }) {
  const { language } = useLanguage(),
    copy = roomCopy[language];
  const [draft, setDraft] = useState<string>();
  const noteId = useId();
  const value = draft ?? state.notebook?.notes ?? "";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await state.save({ notes: value })) setDraft(undefined);
  }
  return (
    <section className={room.formArea} aria-labelledby={`${noteId}-heading`}>
      <h2 id={`${noteId}-heading`}>{copy.notesTitle}</h2>
      <p>{copy.notesHint}</p>
      {state.notebook && (
        <form className={room.noteForm} onSubmit={submit}>
          <label htmlFor={noteId}>{copy.noteLabel}</label>
          <textarea
            id={noteId}
            rows={8}
            maxLength={8000}
            value={value}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
          {state.state === "conflict" && draft !== undefined && (
            <details>
              <summary>{copy.latestNotes}</summary>
              <p>{state.notebook.notes}</p>
            </details>
          )}
          <button
            type="submit"
            className={workspace.primary}
            disabled={state.working || value === state.notebook.notes}
          >
            {copy.save}
          </button>
        </form>
      )}
      <NotebookFeedback state={state} />
    </section>
  );
}

function PersonalResources({ state }: { state: LessonNotebookState }) {
  const { language } = useLanguage(),
    copy = roomCopy[language];
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [invalidUrl, setInvalidUrl] = useState(false);
  const titleId = useId();
  const valid = title.trim().length > 0 && url.trim().length > 0;
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state.notebook) return;
    const validated = resourceLink.safeParse(url.trim());
    setInvalidUrl(!validated.success);
    if (!validated.success) return;
    const resources = [
      ...state.notebook.resources,
      { id: crypto.randomUUID(), title: title.trim(), url: validated.data },
    ];
    if (await state.save({ resources })) {
      setTitle("");
      setUrl("");
    }
  }
  return (
    <section className={room.formArea} aria-labelledby={`${titleId}-heading`}>
      <h2 id={`${titleId}-heading`}>{copy.resources}</h2>
      <p>{copy.resourcesHint}</p>
      {state.notebook && (
        <>
          {state.notebook.resources.length === 0 && (
            <p>{copy.emptyResources}</p>
          )}
          <ul className={room.resourceList}>
            {state.notebook.resources.map((item) => (
              <li key={item.id}>
                <a href={item.url} target="_blank" rel="noreferrer">
                  <Link2 size={17} aria-hidden="true" />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{new URL(item.url).host}</small>
                  </span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className={room.icon}
                  aria-label={`${copy.remove}: ${item.title}`}
                  title={copy.remove}
                  disabled={state.working}
                  onClick={() =>
                    state.notebook &&
                    void state.save({
                      resources: state.notebook.resources.filter(
                        (candidate) => candidate.id !== item.id,
                      ),
                    })
                  }
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {state.notebook.resources.length < 20 && (
            <form className={room.resourceForm} onSubmit={add}>
              <label htmlFor={titleId}>
                {copy.itemTitle}
                <input
                  id={titleId}
                  value={title}
                  onChange={(event) => setTitle(event.currentTarget.value)}
                  maxLength={100}
                  required
                />
              </label>
              <label htmlFor={`${titleId}-url`}>
                {copy.itemUrl}
                <input
                  id={`${titleId}-url`}
                  type="url"
                  value={url}
                  aria-invalid={invalidUrl}
                  aria-describedby={
                    invalidUrl ? `${titleId}-invalid` : undefined
                  }
                  onChange={(event) => {
                    setUrl(event.currentTarget.value);
                    setInvalidUrl(false);
                  }}
                  maxLength={600}
                  required
                />
              </label>
              {invalidUrl && (
                <p id={`${titleId}-invalid`} role="alert">
                  {copy.secureLink}
                </p>
              )}
              <button
                type="submit"
                className={workspace.primary}
                disabled={state.working || !valid}
              >
                <Plus size={17} aria-hidden="true" />
                {copy.add}
              </button>
            </form>
          )}
        </>
      )}
      <NotebookFeedback state={state} />
    </section>
  );
}
