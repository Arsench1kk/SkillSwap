"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bookmark,
  Clock3,
  Compass,
  FlaskConical,
  MessageCircle,
  NotebookPen,
  X,
  Check,
  ChevronRight,
  Ellipsis,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import type { DemoLearningResult } from "@/src/contracts/demo-ai";
import { exchangeRules } from "@/src/contracts/demo-exchanges";
import {
  planStages,
  type LearningStage,
  type LessonNotebook,
  type LessonReference,
} from "@/src/contracts/learning-workspace";
import { useLanguage } from "@/src/i18n/provider";
import { DemoAiSource } from "./demo-ai-controls";
import {
  classifyDemoDiscipline,
  DisciplineBanner,
  KoiMotion,
  OpenPages,
  SkillChip,
} from "./demo-art";
import type { BoardProposal } from "./demo-board-model";
import { presentedLessonTitle } from "./demo-lesson-title";
import fields from "./demo-profiles.module.css";
import { stageTypes, studyPlanCopy } from "./demo-study-plan-copy";
import styles from "./demo-study-plan.module.css";
import workspace from "./demo-workspace.module.css";

type Props = {
  reference: LessonReference;
  skill: string;
  goal?: string;
  liveAi: boolean;
  canGenerate?: boolean;
  notebook: LessonNotebook | null;
  save: (patch: { stages: LearningStage[] }) => Promise<boolean>;
  onBoard: (proposal: BoardProposal) => void;
};

type Copy = (typeof studyPlanCopy)["en"];
type PendingChange = { stage: LearningStage; material: DemoLearningResult };

const stageMins = [5, 10, 18, 8, 4];
const materialIndexes = [0, undefined, 1, 2, undefined] as const;
const stageIcons = {
  introduction: Compass,
  theory: BookOpen,
  practice: FlaskConical,
  feedback: MessageCircle,
  reflection: NotebookPen,
} as const;

function materialStages(
  copy: Copy,
  skill: string,
  goal: string | undefined,
  material: DemoLearningResult,
  id: (index: number) => string,
): LearningStage[] {
  const withSkill = (value: string) => value.replace("{skill}", skill);
  const advice = material.advice;
  return stageTypes.map((type, index) => {
    const step = materialIndexes[index];
    const provided = step === undefined ? undefined : advice?.steps[step];
    return {
      id: id(index),
      type,
      title: copy.titles[index],
      objective:
        index === 0 && (advice?.focus || goal?.trim())
          ? (advice?.focus || goal!.trim()).slice(0, 180)
          : withSkill(copy.objectives[index]),
      body: provided || withSkill(copy.bodies[index]),
      outcome:
        type === "feedback" && advice?.outcome
          ? advice.outcome.slice(0, 160)
          : copy.outcomes[index],
      task: type === "practice" ? provided || withSkill(copy.task) : "",
      minutes: stageMins[index],
      done: false,
    };
  });
}

function newStage(): LearningStage {
  return {
    id: crypto.randomUUID(),
    type: "practice",
    title: "",
    objective: "",
    body: "",
    outcome: "",
    task: "",
    minutes: 5,
    done: false,
  };
}

export function DemoStudyPlan({
  reference,
  skill,
  goal,
  liveAi,
  canGenerate = true,
  notebook,
  save,
  onBoard,
}: Props) {
  const { language, translate: t } = useLanguage();
  const copy = studyPlanCopy[language];
  const displaySkill = presentedLessonTitle(skill);
  const { exchange, lesson } = reference;
  const linkedStage = useSearchParams().get("stage");

  const [savedMaterial, setSavedMaterial] =
    useState<DemoLearningResult | null>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<"save" | "generate">();
  const [busy, setBusy] = useState<"save" | "generate">();
  const [selected, setSelected] = useState<string>();
  const [turn, setTurn] = useState<"next" | "previous">();
  const [draft, setDraft] = useState<LearningStage>();
  const [refining, setRefining] = useState(false);
  const [clarification, setClarification] = useState("");
  const [pendingChange, setPendingChange] = useState<PendingChange>();
  const request = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const editor = useRef<HTMLDialogElement>(null);
  const editorOpener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (draft && editor.current && !editor.current.open)
      editor.current.showModal();
  }, [draft]);

  const legacyStages = savedMaterial
    ? materialStages(
        copy,
        displaySkill,
        goal,
        savedMaterial,
        (index) => `${lesson.slice(0, -2)}9${index}`,
      )
    : [];
  const stages = notebook?.stages.length ? notebook.stages : legacyStages;
  const current = Math.max(
    0,
    stages.findIndex(({ id }) => id === (selected ?? linkedStage)),
  );
  const stage = stages[current];
  const finished = stages.filter(({ done }) => done).length;
  const duration = stages.reduce((total, item) => total + item.minutes, 0);
  const Marker = stage ? stageIcons[stage.type] : BookOpen;

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ exchange, lesson, kind: "plan" });
    void fetch(`/api/demo/learning?${query}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<{
          material: DemoLearningResult | null;
        }>;
      })
      .then(({ material }) => {
        if (controller.signal.aborted) return;
        setSavedMaterial(material);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, [exchange, lesson, attempt]);

  function jump(index: number) {
    if (!stages[index] || index === current || busy || draft) return;
    setSelected(stages[index].id);
    setTurn(index < current ? "previous" : "next");
    setRefining(false);
    setClarification("");
    setPendingChange(undefined);
    setError(undefined);
    requestAnimationFrame(() =>
      heading.current?.focus({ preventScroll: true }),
    );
  }

  async function persist(next: LearningStage[]) {
    if (saving.current) return false;
    const validated = planStages.safeParse(next);
    if (!validated.success) {
      setError("save");
      return false;
    }
    saving.current = true;
    setBusy("save");
    setError(undefined);
    try {
      if (await save({ stages: validated.data })) return true;
      setError("save");
      return false;
    } catch {
      setError("save");
      return false;
    } finally {
      setBusy(undefined);
      saving.current = false;
    }
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || saving.current || !canGenerate || !notebook) return;
    const refine = refining && stage && !stage.done ? clarification.trim() : "";
    const controller = new AbortController();
    request.current = controller;
    setBusy("generate");
    setError(undefined);
    try {
      const response = await fetch("/api/demo/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          exchange,
          lesson,
          kind: "plan",
          mode: liveAi ? "live" : "local",
          locale: language,
          minutes: exchangeRules.minutes,
          ...(refine ? { goal: refine } : {}),
        }),
      });
      if (!response.ok) throw new Error();
      const material: DemoLearningResult = await response.json();
      if (controller.signal.aborted) return;
      if (refine) {
        const revision = material.advice;
        setPendingChange({
          material,
          stage: {
            ...stage,
            objective: (revision?.focus || refine).slice(0, 180),
            body:
              revision?.steps.join(" ").slice(0, 460) ||
              `${refine} ${copy.adapted.replace("{skill}", displaySkill)}`.slice(
                0,
                460,
              ),
            outcome: revision?.outcome?.slice(0, 160) ?? stage.outcome,
            task:
              stage.type === "practice"
                ? (revision?.steps[1] ?? refine)
                : stage.task,
          },
        });
      } else {
        const initial = materialStages(copy, displaySkill, goal, material, () =>
          crypto.randomUUID(),
        );
        if (await persist(initial)) {
          setSelected(initial[0].id);
          setTurn("next");
        }
        setSavedMaterial(material);
      }
    } catch {
      if (!controller.signal.aborted) setError("generate");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(undefined);
      }
    }
  }

  function openEditor(next: LearningStage) {
    editorOpener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setDraft(next);
    setRefining(false);
    setPendingChange(undefined);
    setError(undefined);
  }

  function closeEditor() {
    setDraft(undefined);
    requestAnimationFrame(() => {
      const opener = editorOpener.current;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      else heading.current?.focus({ preventScroll: true });
    });
  }

  async function storeDraft(event: FormEvent, candidate: LearningStage) {
    event.preventDefault();
    const exists = stages.some(({ id }) => id === candidate.id);
    const next = exists
      ? stages.map((item) => (item.id === candidate.id ? candidate : item))
      : [...stages, candidate];
    if (await persist(next)) {
      setSelected(candidate.id);
      editor.current?.close();
      setTurn(exists ? undefined : "next");
    }
  }

  async function move(offset: number) {
    const destination = current + offset;
    if (!stages[destination]) return;
    const next = [...stages];
    next.splice(current, 1);
    next.splice(destination, 0, stage);
    if (await persist(next)) {
      setSelected(stage.id);
      setTurn(offset > 0 ? "next" : "previous");
    }
  }

  async function remove() {
    if (stages.length < 2) return;
    const next = stages.filter(({ id }) => id !== stage.id);
    if (await persist(next)) {
      setSelected(next[Math.min(current, next.length - 1)].id);
      setTurn("previous");
    }
  }

  async function applyRefinement() {
    if (!pendingChange || pendingChange.stage.id !== stage.id) return;
    const next = stages.map((item) =>
      item.id === stage.id ? pendingChange.stage : item,
    );
    if (await persist(next)) {
      setPendingChange(undefined);
      setRefining(false);
      setClarification("");
      setSavedMaterial(pendingChange.material);
    }
  }

  const initialLoading = savedMaterial === undefined && !loadFailed;
  const locked = Boolean(busy) || !notebook;
  const marked = stage?.done;
  return (
    <section
      className={styles.plan}
      aria-labelledby="study-plan-title"
      aria-busy={!!busy}
    >
      <header className={styles.cover} aria-labelledby="study-plan-title">
        <div className={styles.coverCopy}>
          <span className={styles.category}>
            <BookOpen size={17} aria-hidden /> {copy.title}
          </span>
          <h2 id="study-plan-title">{displaySkill}</h2>
          {goal && <p className={styles.coverGoal}>{goal}</p>}
          <div className={styles.coverMeta}>
            <SkillChip skill={displaySkill} />
            {duration > 0 && (
              <span>
                <Clock3 size={15} aria-hidden />{" "}
                {copy.minutes.replace("{number}", String(duration))}
              </span>
            )}
            <span>{copy.private}</span>
          </div>
          {stages.length > 0 && (
            <progress
              className={styles.coverProgress}
              aria-label={copy.progress
                .replace("{done}", String(finished))
                .replace("{total}", String(stages.length))}
              value={finished}
              max={stages.length}
            />
          )}
        </div>
        <div className={styles.coverArt} aria-hidden>
          <OpenPages className={styles.coverBook}>
            <DisciplineBanner
              category={classifyDemoDiscipline(displaySkill)}
              className={styles.coverPicture}
            />
            <Bookmark size={25} className={styles.bookmark} />
          </OpenPages>
        </div>
      </header>

      {loadFailed && (
        <div className={styles.notice} role="alert">
          <span>{copy.loadFailed}</span>
          <button
            type="button"
            className={workspace.secondary}
            onClick={() => {
              setLoadFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {error && (
        <p className={styles.notice} role="alert">
          {error === "save" ? copy.saveFailed : copy.generationFailed}
        </p>
      )}
      {busy === "generate" && (
        <div className={styles.wait} role="status">
          <KoiMotion pending />
          <span>{copy.working}</span>
        </div>
      )}
      {busy === "save" && (
        <p className={styles.srOnly} role="status">
          {t("demoProfileSaving")}
        </p>
      )}

      {!stage && !draft && (
        <OpenPages className={styles.empty}>
          <BookOpen size={37} strokeWidth={1.4} aria-hidden />
          <div>
            <p>
              {initialLoading
                ? copy.loading
                : canGenerate
                  ? copy.missing
                  : copy.noPlan}
            </p>
          </div>
          <div className={styles.actions}>
            {canGenerate && (
              <form onSubmit={(event) => void generate(event)}>
                <button
                  type="submit"
                  className={workspace.primary}
                  disabled={locked || initialLoading}
                >
                  <Sparkles size={18} aria-hidden /> {copy.build}
                </button>
              </form>
            )}
            <button
              type="button"
              className={workspace.secondary}
              disabled={locked || initialLoading}
              onClick={() => openEditor(newStage())}
            >
              <Plus size={17} aria-hidden /> {copy.add}
            </button>
          </div>
        </OpenPages>
      )}

      {stage && (
        <>
          <div className={styles.bookControls}>
            <button
              type="button"
              className={styles.icon}
              disabled={current === 0 || locked}
              onClick={() => jump(current - 1)}
              title={copy.previous}
              aria-label={copy.previous}
            >
              <ArrowLeft size={19} aria-hidden />
            </button>
            <div className={styles.progress}>
              <span>
                {copy.page
                  .replace("{number}", String(current + 1))
                  .replace("{total}", String(stages.length))}
              </span>
              <span>
                {copy.progress
                  .replace("{done}", String(finished))
                  .replace("{total}", String(stages.length))}
              </span>
              <ol className={styles.progressMarks} aria-label={copy.title}>
                {stages.map(({ id, title, done }, index) => (
                  <li key={id} data-done={done || undefined}>
                    <button
                      type="button"
                      disabled={locked}
                      aria-current={id === stage.id ? "step" : undefined}
                      aria-label={title}
                      title={title}
                      onClick={() => jump(index)}
                    >
                      {done ? <Check size={12} aria-hidden /> : index + 1}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <button
              type="button"
              className={styles.icon}
              disabled={current + 1 === stages.length || locked}
              onClick={() => jump(current + 1)}
              title={copy.next}
              aria-label={copy.next}
            >
              <ArrowRight size={19} aria-hidden />
            </button>
          </div>
          <OpenPages className={styles.book}>
            <div
              className={styles.stage}
              key={stage.id}
              data-turn={turn}
              data-kind={stage.type}
            >
              <div className={styles.leaf}>
                <div className={styles.stageHeading}>
                  <span className={styles.category}>
                    <Marker size={17} aria-hidden />{" "}
                    {copy.labels[stageTypes.indexOf(stage.type)]}
                  </span>
                  <span className={styles.minutes}>
                    {copy.minutes.replace("{number}", String(stage.minutes))}
                  </span>
                </div>
                <h3 ref={heading} tabIndex={-1}>
                  {stage.title}
                </h3>
                <p className={styles.objective}>{stage.objective}</p>
                {stage.type !== "practice" && stage.type !== "reflection" && (
                  <p className={styles.explanation}>{stage.body}</p>
                )}
              </div>
              <div className={styles.leaf}>
                {(stage.type === "practice" || stage.type === "reflection") && (
                  <p className={styles.explanation}>{stage.body}</p>
                )}
                {stage.task && (
                  <div className={styles.task}>
                    <h4>{copy.exercise}</h4>
                    <p>{stage.task}</p>
                    <button
                      type="button"
                      className={workspace.secondary}
                      disabled={locked}
                      onClick={() =>
                        onBoard({
                          title: stage.title,
                          kind: "practice",
                          items: [stage.task, stage.outcome].filter(Boolean),
                        })
                      }
                    >
                      {copy.board} <ChevronRight size={16} aria-hidden />
                    </button>
                  </div>
                )}
                {stage.outcome && (
                  <div className={styles.outcome}>
                    <h4>{copy.expected}</h4>
                    <p>{stage.outcome}</p>
                  </div>
                )}
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={workspace.primary}
                    disabled={locked}
                    onClick={() =>
                      void persist(
                        stages.map((item) =>
                          item.id === stage.id
                            ? { ...item, done: !item.done }
                            : item,
                        ),
                      )
                    }
                  >
                    <Check size={17} aria-hidden />{" "}
                    {marked ? copy.markUndone : copy.markDone}
                  </button>
                  <button
                    type="button"
                    className={styles.icon}
                    aria-label={copy.edit}
                    title={copy.edit}
                    disabled={locked}
                    onClick={() => openEditor(stage)}
                  >
                    <Pencil size={17} aria-hidden />
                  </button>
                  <details className={styles.more}>
                    <summary
                      className={styles.icon}
                      aria-label={copy.other}
                      title={copy.other}
                    >
                      <Ellipsis size={19} aria-hidden />
                    </summary>
                    <div className={styles.menu}>
                      <button
                        type="button"
                        disabled={locked || current === 0}
                        onClick={() => void move(-1)}
                      >
                        <ArrowUp size={15} aria-hidden />
                        {copy.earlier}
                      </button>
                      <button
                        type="button"
                        disabled={locked || current + 1 === stages.length}
                        onClick={() => void move(1)}
                      >
                        <ArrowDown size={15} aria-hidden />
                        {copy.later}
                      </button>
                      <button
                        type="button"
                        disabled={locked || stages.length === 1}
                        onClick={() => void remove()}
                      >
                        <Trash2 size={15} aria-hidden />
                        {copy.remove}
                      </button>
                    </div>
                  </details>
                </div>
              </div>
            </div>
          </OpenPages>
          <div className={styles.footer}>
            <span>
              {savedMaterial && (
                <DemoAiSource
                  mode={savedMaterial.mode}
                  fallback={savedMaterial.fallback}
                  edited={savedMaterial.edited}
                />
              )}
            </span>
            <div className={styles.actions}>
              {canGenerate && (
                <button
                  type="button"
                  className={workspace.secondary}
                  aria-expanded={refining}
                  disabled={locked || marked}
                  title={marked ? copy.protected : undefined}
                  onClick={() => {
                    setDraft(undefined);
                    setRefining((value) => !value);
                    setPendingChange(undefined);
                  }}
                >
                  <Sparkles size={17} aria-hidden /> {copy.refine}
                </button>
              )}
              <button
                type="button"
                className={workspace.secondary}
                disabled={locked || stages.length >= 10}
                onClick={() => openEditor(newStage())}
              >
                <Plus size={17} aria-hidden /> {copy.add}
              </button>
            </div>
          </div>
        </>
      )}

      <dialog
        ref={editor}
        className={styles.stageDialog}
        aria-label={draft?.title || copy.add}
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        onClose={closeEditor}
      >
        {draft && (
          <StageEditor
            key={draft.id}
            initial={draft}
            copy={copy}
            locked={locked}
            error={error === "save"}
            cancelLabel={t("prototypeCancel")}
            onCancel={() => editor.current?.close()}
            onSubmit={storeDraft}
          />
        )}
      </dialog>

      {refining && (
        <form
          className={styles.editor}
          onSubmit={(event) => void generate(event)}
        >
          <label className={fields.field}>
            {copy.refinement}
            <textarea
              name="clarification"
              rows={2}
              value={clarification}
              onChange={(event) => setClarification(event.currentTarget.value)}
              minLength={2}
              maxLength={240}
              required
            />
          </label>
          <button
            type="submit"
            className={workspace.primary}
            disabled={locked || clarification.trim().length < 2}
          >
            {copy.suggest}
          </button>
        </form>
      )}
      {pendingChange && (
        <aside className={styles.proposal} aria-label={copy.revision}>
          <h3>{copy.revision}</h3>
          <p>{pendingChange.stage.objective}</p>
          <p>{pendingChange.stage.body}</p>
          <DemoAiSource
            mode={pendingChange.material.mode}
            fallback={pendingChange.material.fallback}
          />
          <button
            type="button"
            className={workspace.primary}
            disabled={locked}
            onClick={() => void applyRefinement()}
          >
            {copy.apply}
          </button>
        </aside>
      )}
    </section>
  );
}

function StageEditor({
  initial,
  copy,
  locked,
  error,
  cancelLabel,
  onSubmit,
  onCancel,
}: {
  initial: LearningStage;
  copy: Copy;
  locked: boolean;
  error: boolean;
  cancelLabel: string;
  onSubmit: (event: FormEvent, stage: LearningStage) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const labels = useId();
  const textFields = [
    { key: "title", label: copy.formTitle, max: 80, rows: 1, required: true },
    {
      key: "objective",
      label: copy.formObjective,
      max: 180,
      rows: 1,
      required: true,
    },
    {
      key: "body",
      label: copy.formExplanation,
      max: 460,
      rows: 3,
      required: true,
    },
    { key: "task", label: copy.exercise, max: 240, rows: 2, required: false },
    {
      key: "outcome",
      label: copy.expected,
      max: 160,
      rows: 2,
      required: false,
    },
  ] as const;
  return (
    <form
      className={styles.editor}
      onSubmit={(event) => void onSubmit(event, draft)}
    >
      <header className={styles.editHeader}>
        <h3>{initial.title || copy.add}</h3>
        <button
          type="button"
          className={styles.icon}
          aria-label={cancelLabel}
          onClick={onCancel}
          disabled={locked}
        >
          <X size={18} aria-hidden />
        </button>
      </header>
      {error && (
        <p className={styles.notice} role="alert">
          {copy.saveFailed}
        </p>
      )}
      <fieldset disabled={locked} className={styles.editorFields}>
        <div className={styles.editSettings}>
          <label className={fields.field}>
            {copy.category}
            <select
              value={draft.type}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  type: event.currentTarget.value as LearningStage["type"],
                })
              }
            >
              {stageTypes.map((type, index) => (
                <option key={type} value={type}>
                  {copy.labels[index]}
                </option>
              ))}
            </select>
          </label>
          <label className={fields.field}>
            {copy.length}
            <input
              type="number"
              min={1}
              max={60}
              value={Number.isNaN(draft.minutes) ? "" : draft.minutes}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  minutes: event.currentTarget.valueAsNumber,
                })
              }
              required
            />
          </label>
        </div>
        {textFields.map(({ key, label, rows, max, required }) => (
          <label className={fields.field} key={key}>
            <span id={`${labels}-${key}`}>{label}</span>
            {rows === 1 ? (
              <input
                aria-labelledby={`${labels}-${key}`}
                value={draft[key]}
                onChange={(event) =>
                  setDraft({ ...draft, [key]: event.currentTarget.value })
                }
                maxLength={max}
                required={required}
              />
            ) : (
              <textarea
                aria-labelledby={`${labels}-${key}`}
                value={draft[key]}
                onChange={(event) =>
                  setDraft({ ...draft, [key]: event.currentTarget.value })
                }
                rows={rows}
                maxLength={max}
                required={required}
              />
            )}
          </label>
        ))}
      </fieldset>
      <div className={styles.actions}>
        <button type="submit" className={workspace.primary} disabled={locked}>
          {copy.save}
        </button>
      </div>
    </form>
  );
}
