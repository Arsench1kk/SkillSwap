"use client";

import Image from "next/image";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  demoDisciplines,
  demoProfileInput,
  maxAvailabilityWindowsPerDay,
  profileSkillKey,
  type DemoDiscipline,
  type DemoProfileInput,
  type DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import { useLanguage } from "@/src/i18n/provider";
import { DisciplineBanner, SkillIcon } from "./demo-art";
import { discoveryCopy, disciplineNames } from "./demo-discovery-copy";
import { days, levels } from "./demo-profile-labels";
import { studioCopy } from "./profile-studio-copy";
import profile from "./demo-profiles.module.css";
import styles from "./demo-profile-studio.module.css";
import workspace from "./demo-workspace.module.css";

type Banner = DemoDiscipline | "pearl" | "trust" | "";
type Skill = DemoProfileInput["teachSkills"][number];
type Window = DemoProfileInput["availability"][number];
type Row<T> = T & { rowKey: string };

const commonSkills = [
  "Figma",
  "Python",
  "Swift",
  "SQL",
  "Excel",
  "JavaScript",
  "TypeScript",
  "React",
  "Kotlin",
  "HTML",
];

export function StudioCover({
  design,
  category,
  image,
}: {
  design?: Banner;
  category: DemoDiscipline;
  image?: string;
}) {
  if (image || design === "trust" || design === "pearl") {
    return (
      <Image
        src={
          image ??
          (design === "trust"
            ? "/pearl/satin-pearl.webp"
            : "/pearl/koi-pond.webp")
        }
        alt=""
        fill
        sizes="(min-width: 1024px) 720px, 100vw"
        unoptimized
      />
    );
  }
  return <DisciplineBanner category={design || category} />;
}

export function BannerGallery({
  current,
  category,
  onSelect,
}: {
  current?: Banner;
  category: DemoDiscipline;
  onSelect: (design: Banner) => void;
}) {
  const { language } = useLanguage();
  const copy = studioCopy[language];
  const gallery = useRef<HTMLDialogElement>(null);
  const title = useId();
  const designs = ["", "pearl", "trust", ...demoDisciplines] as const;

  return (
    <>
      <button
        type="button"
        className={styles.coverAction}
        onClick={() => gallery.current?.showModal()}
      >
        <Pencil size={17} aria-hidden="true" />
        {copy.gallery}
      </button>
      <dialog
        ref={gallery}
        className={styles.studioDialog}
        aria-labelledby={title}
      >
        <div className={styles.dialogHeader}>
          <h2 id={title}>{copy.gallery}</h2>
          <button
            type="button"
            className={styles.iconAction}
            aria-label={copy.close}
            onClick={() => gallery.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.gallery}>
          {designs.map((design) => {
            const selected = design === current;
            const label = !design
              ? discoveryCopy[language].bannerAuto
              : design === "pearl"
                ? "Pearl Flow"
                : design === "trust"
                  ? "Circle of Trust"
                  : disciplineNames[language][design];
            return (
              <button
                type="button"
                key={design}
                className={styles.galleryChoice}
                aria-pressed={selected}
                onClick={() => onSelect(design)}
              >
                <span className={styles.galleryImage}>
                  <StudioCover design={design} category={category} />
                  {selected && (
                    <span className={styles.galleryCheck}>
                      <Check size={16} aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div className={styles.dialogFoot}>
          <button
            type="button"
            className={workspace.primary}
            onClick={() => gallery.current?.close()}
          >
            {copy.done}
          </button>
        </div>
      </dialog>
    </>
  );
}

export function StudioSkills({
  kind,
  rows,
  onChange,
  addRowKey,
  heading,
  emptyLabel,
}: {
  kind: "teach" | "learn";
  rows: Row<Skill>[];
  onChange: (rows: Row<Skill>[]) => void;
  addRowKey: () => string;
  heading?: string;
  emptyLabel?: string;
}) {
  const { language, translate: t } = useLanguage();
  const copy = studioCopy[language];
  const title = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<Row<Skill> | null>(null);
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<{ key: string; names: string[] }>();
  const [error, setError] = useState(false);
  const teaching = kind === "teach";
  const label = t(teaching ? "demoProfileAddTeach" : "demoProfileAddLearn");
  const queryKey = profileSkillKey(query);
  const choices = [
    ...new Map(
      [
        ...commonSkills,
        ...(catalog?.key === queryKey ? catalog.names : []),
      ].map((name) => [profileSkillKey(name), name]),
    ).values(),
  ]
    .filter(
      (name) =>
        profileSkillKey(name).includes(queryKey) &&
        !rows.some(
          (row) =>
            row.rowKey !== editing?.rowKey &&
            profileSkillKey(row.name) === profileSkillKey(name),
        ),
    )
    .slice(0, 8);

  useEffect(() => {
    if (!editing || editing.name || queryKey.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: queryKey });
      void fetch(`/api/demo/catalog?${params}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) return;
          const { profiles } = (await response.json()) as {
            profiles: DemoPublicProfile[];
          };
          if (controller.signal.aborted) return;
          const names = profiles.flatMap(({ teachSkills, learnSkills }) =>
            [...teachSkills, ...learnSkills].map(({ name }) => name),
          );
          setCatalog({ key: queryKey, names });
        })
        .catch(() => {});
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [editing, queryKey]);

  function open(row?: Row<Skill>) {
    setEditing(
      row ? { ...row } : { rowKey: addRowKey(), name: "", level: "beginner" },
    );
    setQuery("");
    setError(false);
    modal.current?.showModal();
  }

  function save() {
    if (!editing) return;
    const name = editing.name.trim();
    if (
      !name ||
      rows.some(
        (row) =>
          row.rowKey !== editing.rowKey &&
          profileSkillKey(row.name) === profileSkillKey(name),
      )
    ) {
      setError(true);
      return;
    }
    const updated = { ...editing, name };
    onChange(
      rows.some(({ rowKey }) => rowKey === editing.rowKey)
        ? rows.map((row) => (row.rowKey === editing.rowKey ? updated : row))
        : [...rows, updated],
    );
    modal.current?.close();
  }

  return (
    <section className={styles.editGroup} aria-labelledby={title}>
      <div className={styles.sectionTop}>
        <h3 id={title}>
          {heading ?? t(teaching ? "demoLandingTeaches" : "demoLandingLearns")}
        </h3>
        {rows.length < 5 && (
          <button
            type="button"
            className={styles.iconAction}
            aria-label={label}
            title={label}
            onClick={() => open()}
          >
            <Plus size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      {!rows.length && emptyLabel && <p>{emptyLabel}</p>}
      <ul className={styles.skillList}>
        {rows.map((row) => (
          <li key={row.rowKey} className={styles.skillEntry}>
            <span className={styles.skillMark}>
              <SkillIcon skill={row.name} />
            </span>
            <span>
              <strong>{row.name}</strong>
              <small>
                {t(levels.find(([level]) => level === row.level)![1])}
              </small>
            </span>
            <button
              type="button"
              className={styles.iconAction}
              aria-label={`${copy.edit} ${row.name}`}
              onClick={() => open(row)}
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={modal}
        className={styles.studioDialog}
        aria-label={
          editing && rows.some(({ rowKey }) => rowKey === editing.rowKey)
            ? copy.editSkill
            : label
        }
        onClose={() => {
          setEditing(null);
          setError(false);
        }}
      >
        <div className={styles.dialogHeader}>
          <h2>
            {editing && rows.some(({ rowKey }) => rowKey === editing.rowKey)
              ? copy.editSkill
              : label}
          </h2>
          <button
            type="button"
            className={styles.iconAction}
            aria-label={copy.close}
            onClick={() => modal.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {editing &&
          (editing.name ||
          rows.some(({ rowKey }) => rowKey === editing.rowKey) ? (
            <div className={styles.dialogFields}>
              <label className={profile.field}>
                {t(
                  teaching ? "demoProfileTeachSkill" : "demoProfileLearnSkill",
                )}
                <input
                  maxLength={50}
                  value={editing.name}
                  onChange={(event) => {
                    setEditing({ ...editing, name: event.currentTarget.value });
                    setError(false);
                  }}
                />
              </label>
              <label className={profile.field}>
                {t("demoProfileLevel")}
                <select
                  value={editing.level}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      level: event.currentTarget.value as Skill["level"],
                    })
                  }
                >
                  {levels.map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              {error && (
                <p role="alert" className={profile.error}>
                  {t(
                    editing.name.trim()
                      ? "demoProfileSkillDuplicate"
                      : "demoProfileSkillRequired",
                  )}
                </p>
              )}
              <div className={styles.dialogFoot}>
                {rows.length > 1 &&
                  rows.some(({ rowKey }) => rowKey === editing.rowKey) && (
                    <button
                      type="button"
                      className={styles.iconAction}
                      aria-label={t("demoProfileRemove")}
                      onClick={() => {
                        onChange(
                          rows.filter(
                            ({ rowKey }) => rowKey !== editing.rowKey,
                          ),
                        );
                        modal.current?.close();
                      }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                <button
                  type="button"
                  className={workspace.primary}
                  onClick={save}
                >
                  {copy.done}
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.dialogFields}>
              <label className={profile.field}>
                {copy.searchSkill}
                <span className={styles.search}>
                  <Search size={18} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    maxLength={50}
                    onChange={(event) => setQuery(event.currentTarget.value)}
                  />
                </span>
              </label>
              <ul className={styles.skillList}>
                {choices.map((skill) => (
                  <li key={skill}>
                    <button
                      type="button"
                      className={styles.skillChoice}
                      onClick={() => setEditing({ ...editing, name: skill })}
                    >
                      <SkillIcon skill={skill} /> {skill}
                    </button>
                  </li>
                ))}
              </ul>
              {query.trim() &&
                !choices.some(
                  (choice) => profileSkillKey(choice) === queryKey,
                ) &&
                !rows.some(
                  ({ name }) => profileSkillKey(name) === queryKey,
                ) && (
                  <button
                    type="button"
                    className={workspace.secondary}
                    onClick={() =>
                      setEditing({ ...editing, name: query.trim() })
                    }
                  >
                    <Plus size={17} aria-hidden="true" /> {query.trim()}
                  </button>
                )}
              {query.trim() &&
                rows.some(({ name }) => profileSkillKey(name) === queryKey) && (
                  <p className={profile.hint}>
                    {t("demoProfileSkillDuplicate")}
                  </p>
                )}
            </div>
          ))}
      </dialog>
    </section>
  );
}

const minimumMinutes = 8 * 60;
const maximumMinutes = 22 * 60;
const absoluteEnd = 23 * 60 + 59;
const timeMarks = [480, 660, 840, 1020, 1200, 1320];
const dateOffsets = [0, 1, 2, 3, 4, 5, 6];

function minutes(time: string) {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}

function asTime(value: number) {
  return `${Math.floor(value / 60)
    .toString()
    .padStart(2, "0")}:${(value % 60).toString().padStart(2, "0")}`;
}

export function StudioAvailability({
  rows,
  onChange,
  addRowKey,
}: {
  rows: Row<Window>[];
  onChange: (rows: Row<Window>[]) => void;
  addRowKey: () => string;
}) {
  const { language, translate: t } = useLanguage();
  const copy = studioCopy[language];
  const [day, setDay] = useState<Window["day"]>(rows[0]?.day ?? "mon");
  const [editing, setEditing] = useState<Row<Window> | null>(null);
  const [error, setError] = useState<
    | "demoProfileWindowOrder"
    | "demoProfileWindowOverlap"
    | "demoProfileWindowDayLimit"
  >();
  const modal = useRef<HTMLDialogElement>(null);
  const title = useId();
  const selectedWindows = rows.filter((row) => row.day === day);
  const fullDay = (selected: Window["day"]) =>
    rows.filter((row) => row.day === selected).length >=
    maxAvailabilityWindowsPerDay;
  const allMinutes = rows
    .flatMap(({ start, end }) => [minutes(start), minutes(end)])
    .filter(Number.isFinite);
  const earliest = Math.min(minimumMinutes, ...allMinutes);
  const latest = Math.max(maximumMinutes, ...allMinutes);
  const range = latest - earliest;
  const windowLabel = (row: Window) =>
    `${t(days.find(([value]) => value === row.day)![1])} ${row.start}–${row.end}`;
  const dayLabel = (value: Window["day"]) =>
    t(days.find(([code]) => code === value)![1]);
  const weekdays = new Intl.DateTimeFormat(language, {
    weekday: "short",
    timeZone: "UTC",
  });

  function open(selected: Window["day"], row?: Row<Window>, at = 17 * 60) {
    const start = Math.min(at, absoluteEnd - 30);
    setDay(selected);
    setError(undefined);
    setEditing(
      row ?? {
        rowKey: addRowKey(),
        day: selected,
        start: asTime(start),
        end: asTime(Math.min(start + 60, absoluteEnd)),
      },
    );
    modal.current?.showModal();
  }

  function save() {
    if (!editing) return;
    if (!editing.start || !editing.end || editing.start >= editing.end) {
      setError("demoProfileWindowOrder");
      return;
    }
    if (
      rows.filter(
        (row) => row.day === editing.day && row.rowKey !== editing.rowKey,
      ).length >= maxAvailabilityWindowsPerDay
    ) {
      setError("demoProfileWindowDayLimit");
      return;
    }
    const next = rows.some(({ rowKey }) => rowKey === editing.rowKey)
      ? rows.map((row) => (row.rowKey === editing.rowKey ? editing : row))
      : [...rows, editing];
    if (
      !demoProfileInput.shape.availability.safeParse(
        next.map(({ day, start, end }) => ({ day, start, end })),
      ).success
    ) {
      setError("demoProfileWindowOverlap");
      return;
    }
    onChange(next);
    setDay(editing.day);
    modal.current?.close();
  }

  return (
    <div className={styles.availability}>
      <div className={styles.weekGrid}>
        <div className={styles.timeAxis} aria-hidden="true">
          {timeMarks.map((value) => (
            <span
              key={value}
              style={{ left: `${((value - earliest) / range) * 100}%` }}
            >
              {asTime(value)}
            </span>
          ))}
        </div>
        {days.map(([value, label]) => (
          <div className={styles.dayTrack} key={value}>
            <span>{t(label)}</span>
            <div className={styles.track}>
              <button
                type="button"
                className={styles.gridAdd}
                aria-label={`${t("demoProfileAddWindow")} · ${t(label)}`}
                disabled={fullDay(value)}
                onClick={(event) => {
                  const bounds = event.currentTarget.getBoundingClientRect();
                  const at = event.detail
                    ? Math.round(
                        (earliest +
                          ((event.clientX - bounds.left) / bounds.width) *
                            range) /
                          30,
                      ) * 30
                    : 17 * 60;
                  open(value, undefined, at);
                }}
              />
              {rows
                .filter((row) => row.day === value)
                .map((row) => (
                  <button
                    type="button"
                    key={row.rowKey}
                    className={styles.timelineWindow}
                    aria-label={`${copy.edit} ${windowLabel(row)}`}
                    title={windowLabel(row)}
                    style={{
                      left: `${((minutes(row.start) - earliest) / range) * 100}%`,
                      width: `${((minutes(row.end) - minutes(row.start)) / range) * 100}%`,
                    }}
                    onClick={() => open(value, row)}
                  >
                    <span>{row.start}</span>
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
      <div
        className={styles.dayChooser}
        role="group"
        aria-label={t("demoProfileDay")}
      >
        {days.map(([value, label], index) => (
          <button
            key={value}
            type="button"
            className={styles.dayButton}
            aria-label={t(label)}
            aria-pressed={day === value}
            data-has-window={rows.some((row) => row.day === value)}
            onClick={() => setDay(value)}
          >
            {weekdays.format(
              new Date(Date.UTC(2026, 0, 5 + dateOffsets[index])),
            )}
          </button>
        ))}
      </div>
      <div className={styles.dayWindows}>
        <div className={styles.sectionTop}>
          <h3>{dayLabel(day)}</h3>
        </div>
        {selectedWindows.length === 0 && (
          <p className={profile.hint}>{copy.noWindows}</p>
        )}
        <ul className={styles.skillList}>
          {selectedWindows
            .sort((a, b) => a.start.localeCompare(b.start))
            .map((row) => (
              <li key={row.rowKey}>
                <button
                  type="button"
                  className={styles.skillChoice}
                  aria-label={`${copy.edit} ${windowLabel(row)}`}
                  onClick={() => open(day, row)}
                >
                  <span>
                    {row.start}–{row.end}
                  </span>
                  <Pencil size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
        </ul>
        <button
          type="button"
          className={styles.iconAction}
          disabled={fullDay(day)}
          onClick={() => open(day)}
        >
          <Plus size={20} aria-hidden="true" />
          {t("demoProfileAddWindow")}
        </button>
        {fullDay(day) && (
          <p className={profile.hint}>{t("demoProfileWindowDayLimit")}</p>
        )}
      </div>
      <dialog
        className={styles.studioDialog}
        ref={modal}
        aria-labelledby={title}
      >
        <div className={styles.dialogHeader}>
          <h2 id={title}>
            {editing && rows.some(({ rowKey }) => rowKey === editing.rowKey)
              ? copy.editWindow
              : t("demoProfileAddWindow")}
          </h2>
          <button
            type="button"
            className={styles.iconAction}
            aria-label={copy.close}
            onClick={() => modal.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {editing && (
          <div className={styles.dialogFields}>
            <label className={profile.field}>
              {t("demoProfileDay")}
              <select
                value={editing.day}
                onChange={(event) => {
                  setEditing({
                    ...editing,
                    day: event.currentTarget.value as Window["day"],
                  });
                  setError(undefined);
                }}
              >
                {days.map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.timeFields}>
              {(["start", "end"] as const).map((field) => (
                <label className={profile.field} key={field}>
                  {t(field === "start" ? "demoProfileStart" : "demoProfileEnd")}
                  <input
                    type="time"
                    value={editing[field]}
                    onChange={(event) => {
                      setEditing({
                        ...editing,
                        [field]: event.currentTarget.value,
                      });
                      setError(undefined);
                    }}
                  />
                </label>
              ))}
            </div>
            {error && (
              <p className={profile.error} role="alert">
                {t(error)}
              </p>
            )}
            <div className={styles.dialogFoot}>
              {rows.length > 1 &&
                rows.some(({ rowKey }) => rowKey === editing.rowKey) && (
                  <button
                    type="button"
                    className={styles.iconAction}
                    aria-label={t("demoProfileRemove")}
                    onClick={() => {
                      onChange(
                        rows.filter(({ rowKey }) => rowKey !== editing.rowKey),
                      );
                      modal.current?.close();
                    }}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                )}
              <button
                type="button"
                className={workspace.primary}
                onClick={save}
              >
                {copy.done}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
