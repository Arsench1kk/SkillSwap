"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  Ellipsis,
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
import { DemoCompanion, DemoCompanionLauncher } from "./demo-companion";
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
  livePlan,
  liveBoard,
  liveNext,
  primary,
  feedback,
  report,
  onRefresh,
}: {
  exchange: DemoExchange;
  lesson: Lesson;
  liveAi: boolean;
  livePlan: boolean;
  liveBoard: boolean;
  liveNext: boolean;
  primary: ReactNode;
  feedback: ReactNode;
  report: ReactNode;
  onRefresh: () => void;
}) {
  const { language, translate: t } = useLanguage(),
    copy = roomCopy[language];
  const params = useSearchParams();
  const requestedTab = learningTabs.find(
    (candidate) => candidate === params.get("tab"),
  );
  const [tab, setTab] = useState<LearningTab | null>(null);
  const [visited, setVisited] = useState<LearningTab[]>(() =>
    requestedTab ? [requestedTab] : [],
  );
  const [guideOpen, setGuideOpen] = useState<boolean | null>(null);
  const [focus, setFocus] = useState(false);
  const [proposal, setProposal] = useState<BoardProposal>();
  const focusButton = useRef<HTMLButtonElement>(null);
  const actionMenu = useRef<HTMLDetailsElement>(null);
  const tabs = useRef<Partial<Record<LearningTab, HTMLButtonElement>>>({});
  const tabId = useId();
  const phase: Phase =
    lesson.status === "started"
      ? "live"
      : lesson.status === "scheduled"
        ? "before"
        : "recap";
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
  const done = book.notebook?.stages.filter((stage) => stage.done) ?? [];
  const currentStage = book.notebook?.stages.find((stage) => !stage.done);
  const phaseTitle = copy[phase];
  const messaging = `/demo?view=messages&exchange=${encodeURIComponent(exchange.id)}`;
  const activeTools = learningTabs;
  const current = selected;
  const companionPhase =
    phase === "live" ? "during" : phase === "recap" ? "after" : "before";
  const guideVisible = guideOpen ?? (phase !== "live" && current !== "board");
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

  function focusTool(target: LearningTab) {
    selectTab(target);
    tabs.current[target]?.focus();
  }

  return (
    <div
      className={room.layout}
      data-study-context="room"
      data-study-focus={focus ? "true" : undefined}
      data-study-tool={current}
      data-room-phase={phase}
    >
      <header className={room.roomBar}>
        <div className={room.identity}>
          <Link
            href="/demo?view=sessions"
            className={room.icon}
            aria-label={t("demoSessionBackList")}
            title={t("demoSessionBackList")}
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <div className={room.roomTitle}>
            <p className={room.mode} title={copy.simulation}>
              {copy.demo}
              <span aria-hidden="true"> · </span>
              <span>{phaseTitle}</span>
            </p>
            <h1 id="demo-session-room-title">
              <SkillIcon skill={skill} />
              {skill}
            </h1>
          </div>
        </div>

        <div className={room.partners} aria-label={copy.people}>
          <div className={room.avatarPair}>
            {exchange.self && (
              <ArtPortrait
                name={exchange.self}
                synthetic={exchange.selfSynthetic}
                image={exchange.selfAvatar}
                size="sm"
              />
            )}
            <ArtPortrait
              name={exchange.partner}
              synthetic={exchange.partnerSynthetic}
              image={exchange.partnerAvatar}
              size="sm"
            />
          </div>
          <div className={room.partnerText}>
            <strong>{exchange.partner}</strong>
            <span>{otherRole}</span>
          </div>
        </div>

        <div className={room.sessionState}>
          <span className={room.status} data-confirmed={confirmed || undefined}>
            {confirmed && <Check size={14} aria-hidden="true" />}
            {t(demoSessionStatusKey(exchange, lesson))}
          </span>
          {(phase === "live" ||
            (phase === "before" && (focus || current === "board"))) && (
            <LessonClock phase={phase} lesson={lesson} compact />
          )}
        </div>

        <div className={room.tools}>
          <DemoCompanionLauncher
            liveAi={liveAi}
            liveBoard={liveBoard}
            reference={reference}
            skill={skill}
            phase={companionPhase}
            onBoard={canGenerate ? openBoard : undefined}
            iconOnly
          />
          <button
            type="button"
            className={room.icon}
            ref={focusButton}
            aria-pressed={focus}
            aria-label={focus ? copy.close : copy.focus}
            title={focus ? copy.close : copy.focus}
            onClick={() => {
              setFocus((value) => !value);
              window.scrollTo({ top: 0 });
            }}
          >
            {focus ? (
              <Minimize size={19} aria-hidden="true" />
            ) : (
              <Maximize size={19} aria-hidden="true" />
            )}
          </button>
          <details
            className={room.actionMenu}
            ref={actionMenu}
            onKeyDown={(event) => {
              if (event.key === "Escape" && actionMenu.current?.open) {
                event.preventDefault();
                actionMenu.current.open = false;
                actionMenu.current.querySelector("summary")?.focus();
              }
            }}
          >
            <summary
              className={room.icon}
              aria-label={copy.more}
              title={copy.more}
            >
              <Ellipsis size={20} aria-hidden="true" />
            </summary>
            <div className={room.menuContent}>
              <Link
                href={demoSessionExchangeHref(exchange.id)}
                className={room.menuItem}
              >
                <ArrowUpRight size={16} aria-hidden="true" />
                {t("demoSessionOpenExchange")}
              </Link>
              <Link href={messaging} className={room.menuItem}>
                <MessageCircle size={17} aria-hidden="true" />
                {t("demoMessageTitle")}
              </Link>
              <button
                type="button"
                className={room.menuItem}
                onClick={() => {
                  onRefresh();
                  if (actionMenu.current) actionMenu.current.open = false;
                }}
              >
                <RefreshCw size={16} aria-hidden="true" />
                {t("demoSessionRefresh")}
              </button>
              {report}
            </div>
          </details>
        </div>
        {primary && <div className={room.primaryAction}>{primary}</div>}
      </header>

      {feedback}

      {phase !== "live" && (agreedGoal || phase === "before" || confirmed) && (
        <section className={room.folio} aria-label={phaseTitle}>
          <OpenPages className={room.overview}>
            <div className={room.folioContent}>
              {phase === "before" ? (
                <>
                  <div className={room.goal}>
                    <h2>{copy.offerGoal}</h2>
                    <p>{agreedGoal || copy.readiness}</p>
                  </div>
                  <LessonClock phase={phase} lesson={lesson} />
                </>
              ) : (
                <>
                  <PearlPair
                    single
                    phase="released"
                    className={room.recapPearl}
                  />
                  <div className={room.goal}>
                    <h2>{copy.recap}</h2>
                    <p>{agreedGoal || copy.recapHint}</p>
                  </div>
                  {confirmed && (
                    <Link href="/demo?view=library" className={room.textLink}>
                      {copy.library}
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                </>
              )}
            </div>
          </OpenPages>
        </section>
      )}

      {!locked && (
        <div className={room.study} data-guide={guideVisible || undefined}>
          <section className={room.workbench} aria-label={copy.toolset}>
            <div className={room.toolDock}>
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
              <button
                type="button"
                className={room.guideToggle}
                aria-label={copy.overview}
                title={copy.overview}
                aria-expanded={guideVisible}
                aria-controls={`${tabId}-guide`}
                onClick={() => setGuideOpen(!guideVisible)}
              >
                <BookOpen size={17} aria-hidden="true" />
                <ChevronDown size={15} aria-hidden="true" />
              </button>
            </div>
            {activeTools.map((label) => {
              const mounted =
                current === label ||
                visited.includes(label) ||
                label === "plan" ||
                (label === "board" && Boolean(lesson.startedAt));
              return (
                <div
                  key={label}
                  id={`${tabId}-${label}-panel`}
                  className={room.toolPanel}
                  data-tool={label}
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
                        liveBoard={liveBoard}
                        reference={reference}
                        skill={skill}
                        phase={companionPhase}
                        onBoard={canGenerate ? openBoard : undefined}
                      />
                    ) : (
                      <div className={room.legacyPlan}>
                        {lesson.role === "learn" && confirmed && (
                          <DemoLearning
                            configured={liveNext}
                            context={{ kind: "next", ...reference }}
                          />
                        )}
                        <DemoStudyPlan
                          reference={reference}
                          skill={skill}
                          goal={agreedGoal}
                          liveAi={livePlan}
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

          <aside
            id={`${tabId}-guide`}
            className={room.guide}
            hidden={!guideVisible}
          >
            {phase === "before" ? (
              <>
                <h2>{copy.prep}</h2>
                <p>{copy.readiness}</p>
                {book.notebook && book.notebook.resources.length > 0 && (
                  <button
                    type="button"
                    className={room.textLink}
                    onClick={() => focusTool("resources")}
                  >
                    {copy.resources}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className={room.textLink}
                  onClick={() => focusTool("companion")}
                >
                  {copy.companion}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </button>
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
                {done.length > 0 && (
                  <ul className={room.doneStages}>
                    {done.map(({ id, title }) => (
                      <li key={id}>
                        <Check size={14} aria-hidden="true" />
                        {title}
                      </li>
                    ))}
                  </ul>
                )}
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
              {(phase !== "recap" || !confirmed) && (
                <Link href="/demo?view=library" className={room.textLink}>
                  {copy.library}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function LessonClock({
  phase,
  lesson,
  compact = false,
}: {
  phase: Phase;
  lesson: Lesson;
  compact?: boolean;
}) {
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
    <div className={room.clock} data-compact={compact || undefined}>
      {phase === "before" && (!compact || !counting) && (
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
