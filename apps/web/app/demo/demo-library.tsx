"use client";

import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  FileText,
  LibraryBig,
  Link2,
  NotebookPen,
  PanelTop,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type {
  BoardObject,
  LibraryItem,
} from "@/src/contracts/learning-workspace";
import { toKazakhstanDateInput } from "@/src/domain/time";
import { useLanguage } from "@/src/i18n/provider";
import {
  DisciplineBanner,
  OpenPages,
  SkillIcon,
  classifyDemoDiscipline,
} from "./demo-art";
import { presentedLessonTitle } from "./demo-lesson-title";
import { offerCalendarLabels } from "./demo-offer-calendar";
import { libraryCopy } from "./demo-library-copy";
import styles from "./demo-library.module.css";
import workspace from "./demo-workspace.module.css";

type Copy = (typeof libraryCopy)["en"];
type LibraryType = LibraryItem["type"];
type LibraryResponse = { items: LibraryItem[] } | { failed: true };
const formats = {
  plan: BookOpen,
  lesson: LibraryBig,
  board: PanelTop,
  notes: NotebookPen,
  resource: Link2,
  explanation: Sparkles,
} as const;

const boardTones: Record<BoardObject["color"], string> = {
  ink: "var(--ink)",
  blue: "var(--accent)",
  mint: "var(--success)",
  ochre: "var(--warn)",
  rose: "var(--danger)",
};

function BoardThumbnail({ objects }: { objects: BoardObject[] }) {
  const bounds = objects.map(({ x, y, width, height, points }) => ({
    left: Math.min(x, ...(points ?? []).map(([px]) => x + px)),
    top: Math.min(y, ...(points ?? []).map(([, py]) => y + py)),
    right: Math.max(x + width, ...(points ?? []).map(([px]) => x + px)),
    bottom: Math.max(y + height, ...(points ?? []).map(([, py]) => y + py)),
  }));
  const left = Math.min(...bounds.map((b) => b.left));
  const top = Math.min(...bounds.map((b) => b.top));
  const width = Math.max(...bounds.map((b) => b.right)) - left;
  const height = Math.max(...bounds.map((b) => b.bottom)) - top;
  const inset = Math.max(10, Math.max(width, height) * 0.06);

  return (
    <svg
      className={styles.boardPreview}
      viewBox={`${left - inset} ${top - inset} ${width + 2 * inset} ${height + 2 * inset}`}
      aria-hidden="true"
      focusable="false"
    >
      {objects.map(
        ({ kind, x, y, width, height, stroke, color, points, text }, index) => {
          const line = boardTones[color];
          const fill = `color-mix(in srgb, ${line} 17%, var(--surface))`;
          return (
            <g key={index} transform={`translate(${x} ${y})`}>
              {(kind === "sticky" || kind === "rectangle") && (
                <rect
                  width={width}
                  height={height}
                  rx={4}
                  fill={fill}
                  stroke={line}
                  strokeWidth={Math.max(1, stroke / 2)}
                />
              )}
              {kind === "ellipse" && (
                <ellipse
                  cx={width / 2}
                  cy={height / 2}
                  rx={width / 2}
                  ry={height / 2}
                  fill={fill}
                  stroke={line}
                  strokeWidth={stroke}
                />
              )}
              {(kind === "pen" || kind === "arrow") && (
                <polyline
                  points={(
                    points ?? [
                      [0, 0],
                      [width, height],
                    ]
                  )
                    .map((point) => point.join(","))
                    .join(" ")}
                  fill="none"
                  stroke={line}
                  strokeWidth={stroke}
                />
              )}
              {text && (
                <text x={6} y={14} fill="var(--ink)" fontSize={12}>
                  {text.slice(0, Math.floor(width / 6))}
                </text>
              )}
            </g>
          );
        },
      )}
    </svg>
  );
}

function MaterialArt({ item, title }: { item: LibraryItem; title: string }) {
  const Icon = formats[item.type];
  if (item.type === "plan") {
    return (
      <div className={styles.planArt} aria-hidden>
        <OpenPages className={styles.paperBook}>
          <DisciplineBanner
            category={classifyDemoDiscipline(item.skill)}
            className={styles.jacket}
          />
          <BookOpen size={21} className={styles.jacketIcon} />
        </OpenPages>
      </div>
    );
  }

  if (item.type === "board" && item.board?.length) {
    return (
      <div className={styles.drawing}>
        <BoardThumbnail objects={item.board} />
      </div>
    );
  }

  if (item.type === "notes" || item.type === "explanation") {
    return (
      <div className={styles.clipping} data-kind={item.type} aria-hidden>
        <Icon size={16} />
        <p>{item.text}</p>
      </div>
    );
  }

  return (
    <div
      className={styles.materialMark}
      data-kind={item.type}
      title={title}
      aria-hidden
    >
      <Icon size={22} />
    </div>
  );
}

function progressText(
  copy: Copy,
  progress: NonNullable<LibraryItem["planProgress"]>,
) {
  return copy.progress
    .replace("{done}", String(progress.done))
    .replace("{total}", String(progress.total));
}

const skillOf = (item: LibraryItem) => presentedLessonTitle(item.skill);
const normalized = (text: string) =>
  text.normalize("NFKC").toLowerCase().trim();

export function DemoLibrary() {
  const { language, translate: t } = useLanguage();
  const copy = libraryCopy[language];
  const [result, setResult] = useState<LibraryResponse | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [skill, setSkill] = useState("");
  const [type, setType] = useState("");
  const [active, setActive] = useState<LibraryItem | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [notice, setNotice] = useState<"removed" | null>(null);
  const [failedRemove, setFailedRemove] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const removalConfirmation = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/demo/study?view=library", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data: { items: LibraryItem[] } = await response.json();
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setResult({ failed: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!active || !dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    close.current?.focus();
  }, [active]);

  useEffect(() => {
    if (confirmRemove) removalConfirmation.current?.focus();
  }, [confirmRemove]);

  const dateLabels = offerCalendarLabels(language);
  const items = result && "items" in result ? result.items : [];
  const availableSkills = [...new Set(items.map(skillOf).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, language),
  );
  const query = normalized(search);
  const found = items.filter((item) => {
    const itemSkill = skillOf(item);
    const description = [
      item.title,
      itemSkill,
      copy.formats[item.type],
      item.text,
      item.goal,
      item.partner,
    ].join(" ");
    return (
      (!type || type === item.type) &&
      (!skill || itemSkill === skill) &&
      normalized(description).includes(query)
    );
  });

  const filtered = Boolean(query || skill || type);
  const resume = items.find(
    (item) => item.href && item.planProgress?.nextStage,
  );
  const saved = items.filter(
    ({ type }) => type === "explanation" || type === "resource",
  );
  const lessonMaterials = items.filter(
    ({ type }) => type !== "explanation" && type !== "resource",
  );
  const recent = lessonMaterials.slice(0, 3);
  const remaining = lessonMaterials.slice(3);
  const shelves = filtered
    ? [{ title: skill || copy.results, items: found }]
    : [
        { title: copy.recent, items: recent },
        { title: copy.saved, items: saved },
        { title: copy.more, items: remaining },
      ];
  const skillCounts = new Map<string, number>();
  for (const item of items) {
    const key = skillOf(item);
    if (key) skillCounts.set(key, (skillCounts.get(key) ?? 0) + 1);
  }

  function titleFor(item: LibraryItem) {
    return item.title || skillOf(item) || copy.untitled;
  }

  function displayPreview(item: LibraryItem, button: HTMLButtonElement) {
    opener.current = button;
    setActive(item);
    setConfirmRemove(false);
    setFailedRemove(false);
    setNotice(null);
  }

  function handleClose() {
    setActive(null);
    setConfirmRemove(false);
    (opener.current?.isConnected
      ? opener.current
      : searchInput.current
    )?.focus();
  }

  async function remove(item: LibraryItem) {
    if (!item.removable || item.type !== "explanation" || removing) return;
    setRemoving(true);
    setFailedRemove(false);
    try {
      const response = await fetch("/api/demo/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", id: item.id }),
      });
      if (!response.ok) throw new Error();
      setResult((previous) =>
        previous && "items" in previous
          ? { items: previous.items.filter(({ id }) => id !== item.id) }
          : previous,
      );
      if (
        skill &&
        items.filter((current) => skillOf(current) === skill).length === 1
      )
        setSkill("");
      setNotice("removed");
      opener.current = null;
      dialog.current?.close();
    } catch {
      setFailedRemove(true);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section className={styles.library} aria-labelledby="demo-library-title">
      <header className={styles.intro}>
        <div>
          <h1 id="demo-library-title">{copy.title}</h1>
          <p>{copy.description}</p>
        </div>
        <DisciplineBanner category="education" className={styles.cover} />
      </header>

      {result === null && (
        <p className={styles.state} role="status">
          {copy.loading}
        </p>
      )}
      {result && "failed" in result && (
        <div className={styles.state}>
          <p role="alert">{copy.unavailable}</p>
          <button
            className={workspace.secondary}
            type="button"
            onClick={() => {
              setResult(null);
              setAttempt((value) => value + 1);
            }}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {result && "items" in result && items.length === 0 && (
        <div className={styles.state}>
          <BookOpen size={30} aria-hidden />
          <h2>{copy.emptyTitle}</h2>
          <p>{copy.empty}</p>
          <Link className={workspace.primary} href="/demo?view=sessions">
            {copy.sessions}
            <ArrowUpRight size={17} aria-hidden />
          </Link>
        </div>
      )}

      {items.length > 0 && (
        <>
          {!filtered && resume?.planProgress?.nextStage && (
            <section className={styles.continue} aria-label={copy.continue}>
              <div className={styles.continueBody}>
                <p>{copy.continue}</p>
                <h2>{titleFor(resume)}</h2>
                {resume.goal && <span>{resume.goal}</span>}
                <span className={styles.completion}>
                  {progressText(copy, resume.planProgress)}
                </span>
                <Link
                  href={`${resume.href}&stage=${encodeURIComponent(resume.planProgress.nextStage)}`}
                  className={workspace.primary}
                >
                  {copy.resume} <ArrowRight size={18} aria-hidden />
                </Link>
              </div>
              <MaterialArt item={resume} title={titleFor(resume)} />
            </section>
          )}
          <div className={styles.filters}>
            <label className={styles.search}>
              <span>{copy.search}</span>
              <span className={styles.field}>
                <Search size={19} aria-hidden />
                <input
                  type="search"
                  ref={searchInput}
                  value={search}
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  placeholder={copy.placeholder}
                />
              </span>
            </label>
            <label>
              <span>{copy.skill}</span>
              <select
                value={skill}
                onChange={(event) => setSkill(event.currentTarget.value)}
              >
                <option value="">{copy.allSkills}</option>
                {availableSkills.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{copy.type}</span>
              <select
                value={type}
                onChange={(event) => setType(event.currentTarget.value)}
              >
                <option value="">{copy.allTypes}</option>
                {(Object.keys(formats) as LibraryType[]).map((format) => (
                  <option key={format} value={format}>
                    {copy.formats[format]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {!filtered && availableSkills.length > 0 && (
            <section
              className={styles.collections}
              aria-label={copy.collections}
            >
              <h2>{copy.collections}</h2>
              <div className={styles.collectionIndex}>
                {availableSkills.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      setSkill(name);
                      searchInput.current?.focus();
                    }}
                  >
                    <SkillIcon skill={name} />
                    <span>{name}</span>
                    <span className={styles.collectionCount} title={copy.type}>
                      {skillCounts.get(name)}
                    </span>
                    <ArrowRight size={15} aria-hidden />
                  </button>
                ))}
              </div>
            </section>
          )}

          {filtered && found.length > 0 && (
            <button
              type="button"
              className={styles.textButton}
              onClick={() => {
                setSearch("");
                setType("");
                setSkill("");
                searchInput.current?.focus();
              }}
            >
              {copy.reset}
            </button>
          )}
          {found.length === 0 ? (
            <div className={styles.state}>
              <p role="status">{copy.noMatch}</p>
              <button
                type="button"
                className={workspace.secondary}
                onClick={() => {
                  setSearch("");
                  setType("");
                  setSkill("");
                  searchInput.current?.focus();
                }}
              >
                {copy.reset}
              </button>
            </div>
          ) : (
            shelves
              .filter(({ items }) => items.length > 0)
              .map(({ title: sectionTitle, items: sectionItems }) => (
                <section
                  className={styles.collection}
                  aria-label={sectionTitle}
                  key={sectionTitle}
                >
                  <h2>{sectionTitle}</h2>
                  <ul className={styles.shelf}>
                    {sectionItems.map((item) => {
                      const Icon = formats[item.type];
                      const title = titleFor(item);
                      const itemSkill = skillOf(item);
                      const external = item.type === "resource";
                      const date = toKazakhstanDateInput(new Date(item.date));
                      return (
                        <li
                          key={item.id}
                          className={styles.item}
                          data-library-kind={item.type}
                        >
                          <MaterialArt item={item} title={title} />
                          <div className={styles.itemBody}>
                            <p className={styles.itemKind}>
                              <Icon size={17} aria-hidden />
                              {copy.formats[item.type]}
                            </p>
                            <h3>{title}</h3>
                            {item.partner && (
                              <p className={styles.meta}>{item.partner}</p>
                            )}
                            {item.goal && (
                              <p className={styles.goalLine}>{item.goal}</p>
                            )}
                            {item.planProgress && (
                              <p className={styles.meta}>
                                {progressText(copy, item.planProgress)}
                              </p>
                            )}
                            {itemSkill &&
                              normalized(title) !== normalized(itemSkill) && (
                                <span className={styles.skill}>
                                  <SkillIcon skill={itemSkill} />
                                  {itemSkill}
                                </span>
                              )}
                            <p className={styles.meta}>
                              <time dateTime={item.date}>
                                {dateLabels.day(new Date(date + "T12:00:00Z"))}
                              </time>
                              {item.source && (
                                <span>{copy.sources[item.source]}</span>
                              )}
                            </p>
                          </div>
                          <div className={styles.itemActions}>
                            {item.text && (
                              <button
                                type="button"
                                className={styles.iconButton}
                                aria-haspopup="dialog"
                                aria-label={`${item.type === "notes" ? copy.preview : copy.read} · ${title}`}
                                title={
                                  item.type === "notes"
                                    ? copy.preview
                                    : copy.read
                                }
                                onClick={(event) =>
                                  displayPreview(item, event.currentTarget)
                                }
                              >
                                <FileText size={20} aria-hidden />
                              </button>
                            )}
                            {item.href && (
                              <Link
                                href={item.href}
                                className={styles.iconButton}
                                target={external ? "_blank" : undefined}
                                rel={
                                  external ? "noopener noreferrer" : undefined
                                }
                                title={external ? copy.external : copy.open}
                                aria-label={`${external ? copy.external : copy.open} · ${title}`}
                              >
                                <ArrowUpRight size={20} aria-hidden />
                              </Link>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
          )}
        </>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          {copy[notice]}
        </p>
      )}

      <dialog
        ref={dialog}
        className={styles.preview}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.currentTarget === event.target && !removing)
            dialog.current?.close();
        }}
        onCancel={(event) => {
          if (removing) event.preventDefault();
        }}
        onClose={handleClose}
      >
        {active && (
          <article className={styles.pages}>
            <div className={styles.previewTop}>
              <span>{copy.formats[active.type]}</span>
              <button
                type="button"
                className={styles.iconButton}
                ref={close}
                aria-label={copy.close}
                disabled={removing}
                onClick={() => dialog.current?.close()}
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            <h2 id={titleId}>{titleFor(active)}</h2>
            {active.source && (
              <p className={styles.source}>{copy.sources[active.source]}</p>
            )}
            <div className={styles.reading}>{active.text}</div>
            {active.type === "explanation" &&
              active.removable &&
              !confirmRemove && (
                <button
                  type="button"
                  className={styles.iconButton}
                  title={copy.remove}
                  aria-label={copy.remove}
                  onClick={() => setConfirmRemove(true)}
                >
                  <Trash2 size={20} aria-hidden />
                </button>
              )}
            {confirmRemove && (
              <div className={styles.confirm}>
                <p>{copy.confirm}</p>
                <button
                  type="button"
                  className={workspace.secondary}
                  ref={removalConfirmation}
                  disabled={removing}
                  onClick={() => void remove(active)}
                >
                  {copy.remove}
                </button>
                <button
                  type="button"
                  className={workspace.secondary}
                  disabled={removing}
                  onClick={() => {
                    setConfirmRemove(false);
                    close.current?.focus();
                  }}
                >
                  {copy.cancel}
                </button>
              </div>
            )}
            {failedRemove && <p role="alert">{copy.failed}</p>}
            {active.type === "notes" && active.href && (
              <Link className={workspace.primary} href={active.href}>
                {copy.open}
                <ArrowUpRight size={17} aria-hidden />
              </Link>
            )}
          </article>
        )}
      </dialog>
    </section>
  );
}
