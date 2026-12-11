"use client";

import {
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
import type { LibraryItem } from "@/src/contracts/learning-workspace";
import { toKazakhstanDateInput } from "@/src/domain/time";
import { useLanguage } from "@/src/i18n/provider";
import {
  DisciplineBanner,
  SkillIcon,
  classifyDemoDiscipline,
} from "./demo-art";
import { presentedLessonTitle } from "./demo-lesson-title";
import { offerCalendarLabels } from "./demo-offer-calendar";
import { libraryCopy } from "./demo-library-copy";
import styles from "./demo-library.module.css";
import workspace from "./demo-workspace.module.css";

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
    const description = `${item.title ?? ""} ${itemSkill} ${copy.formats[item.type]} ${item.text ?? ""}`;
    return (
      (!type || type === item.type) &&
      (!skill || itemSkill === skill) &&
      normalized(description).includes(query)
    );
  });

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
            <ul className={styles.shelf}>
              {found.map((item) => {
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
                    <DisciplineBanner
                      category={
                        itemSkill
                          ? classifyDemoDiscipline(itemSkill)
                          : "education"
                      }
                      className={styles.jacket}
                    />
                    <div className={styles.itemBody}>
                      <p className={styles.itemKind}>
                        <Icon size={17} aria-hidden />
                        {copy.formats[item.type]}
                      </p>
                      <h2>{title}</h2>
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
                            item.type === "notes" ? copy.preview : copy.read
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
                          rel={external ? "noopener noreferrer" : undefined}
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
