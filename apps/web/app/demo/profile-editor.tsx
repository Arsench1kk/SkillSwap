"use client";

import { ArrowRight, Check, Coins } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  demoProfileInput,
  type DemoProfile,
  type DemoProfileInput,
} from "@/src/contracts/demo-profile";
import { useLanguage } from "@/src/i18n/provider";
import { demoPolishCopy } from "../demo-polish-copy";
import type { DemoWalletSnapshot } from "./demo-wallet";
import polish from "./demo-onboarding.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-profiles.module.css";
import { cities, days, languages, levels } from "./demo-profile-labels";
import { useOnboardingCopy } from "./demo-onboarding-copy";

type Skill = DemoProfileInput["teachSkills"][number];
type Window = DemoProfileInput["availability"][number];
type SkillDraft = Skill & { rowKey: string };
type WindowDraft = Window & { rowKey: string };
type Draft = Omit<
  DemoProfileInput,
  "teachSkills" | "learnSkills" | "availability"
> & {
  teachSkills: SkillDraft[];
  learnSkills: SkillDraft[];
  availability: WindowDraft[];
};
type SaveStatus = "idle" | "saving" | "saved" | "invalid" | "error";
type StepErrorKey =
  | "demoProfileNameRequired"
  | "demoProfileLanguagesRequired"
  | "demoProfileSkillRequired"
  | "demoProfileWindowRequired"
  | "demoProfileWindowOrder"
  | "demoProfileWindowOverlap"
  | "demoProfileSkillDuplicate";
/** A validation message and the id of the control it belongs to. */
type StepError = { key: StepErrorKey; target: string };

const suggestedSkills = ["Figma", "Python", "SQL", "Excel"] as const;

const emptySkill: Skill = { name: "", level: "beginner" };
const emptyWindow: Window = { day: "mon", start: "", end: "" };
const nameId = "demo-profile-name";
const languagesId = "demo-profile-languages";
const skillId = (rowKey: string) => `demo-profile-skill-${rowKey}`;
const windowId = (rowKey: string, field: "start" | "end") =>
  `demo-profile-window-${rowKey}-${field}`;
const errorId = (target: string) => `${target}-error`;

function firstDuplicate(rows: SkillDraft[]) {
  const seen = new Set<string>();
  return rows.find(({ name }) => {
    const key = name.trim().toLowerCase();
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
}

function firstOverlap(rows: WindowDraft[]) {
  return rows.find(({ day, start, end }, index) =>
    rows
      .slice(0, index)
      .some(
        (other) => other.day === day && other.end > start && end > other.start,
      ),
  );
}

/** Visible marker; the control's own `required` attribute is announced. */
function RequiredMark() {
  const t = useOnboardingCopy();
  return (
    <span className={polish.required} aria-hidden="true">
      {t("demoProfileRequiredMark")}
    </span>
  );
}

function FieldError({
  error,
  target,
}: {
  error: StepError | null;
  target: string;
}) {
  const t = useOnboardingCopy();
  if (error?.target !== target) return null;
  return (
    <p id={errorId(target)} className={polish.fieldError}>
      {t(error.key)}
    </p>
  );
}

function invalidProps(error: StepError | null, target: string) {
  return error?.target === target
    ? { "aria-invalid": true as const, "aria-describedby": errorId(target) }
    : {};
}

const steps = [
  "demoProfileIdentity",
  "demoProfileSkills",
  "demoProfileAvailability",
] as const;

function withRowKeys<T extends object>(rows: T[], prefix: string) {
  return rows.map((row, index) => ({ ...row, rowKey: `${prefix}-${index}` }));
}

function initialDraft(profile: DemoProfile | null): Draft {
  return {
    displayName: profile?.displayName ?? "",
    city: profile?.city ?? "almaty",
    university: profile?.university ?? "",
    bio: profile?.bio ?? "",
    languages: profile?.languages ?? [],
    teachSkills: withRowKeys(profile?.teachSkills ?? [emptySkill], "teach"),
    learnSkills: withRowKeys(profile?.learnSkills ?? [emptySkill], "learn"),
    availability: withRowKeys(profile?.availability ?? [emptyWindow], "window"),
    visible: profile?.visible ?? false,
  };
}

export function DemoProfileEditor({
  initialProfile,
  onSaved,
  wallet,
}: {
  initialProfile: DemoProfile | null;
  onSaved?: (profile: DemoProfile) => void;
  wallet?: DemoWalletSnapshot;
}) {
  const { language } = useLanguage();
  const t = useOnboardingCopy();
  const copy = demoPolishCopy[language];
  const welcome = !initialProfile
    ? wallet?.history.find(
        ({ kind, availableDelta }) => kind === "welcome" && availableDelta > 0,
      )
    : undefined;
  const [draft, setDraft] = useState(() => initialDraft(initialProfile));
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [stepError, setStepError] = useState<StepError | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const rowCount = useRef(0);
  const inFlight = useRef(false);

  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!stepError) return;
    const target = document.getElementById(stepError.target);
    (target?.querySelector<HTMLElement>("input") ?? target)?.focus();
  }, [stepError]);

  function update<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setStepError(null);
    setStatus("idle");
  }

  function addRowKey() {
    rowCount.current += 1;
    return `added-${rowCount.current}`;
  }

  function moveStep(next: number) {
    setStep(next);
    setStatus("idle");
    setStepError(null);
    if (next === 0) heading.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    if (step === 0 && !draft.displayName.trim()) {
      setStepError({ key: "demoProfileNameRequired", target: nameId });
      return;
    }
    if (step === 0 && !draft.languages.length) {
      setStepError({
        key: "demoProfileLanguagesRequired",
        target: languagesId,
      });
      return;
    }
    const blankSkill = [...draft.teachSkills, ...draft.learnSkills].find(
      ({ name }) => !name.trim(),
    );
    if (step === 1 && blankSkill) {
      setStepError({
        key: "demoProfileSkillRequired",
        target: skillId(blankSkill.rowKey),
      });
      return;
    }
    const teachSkills = draft.teachSkills.map(({ name, level }) => ({
      name: name.trim(),
      level,
    }));
    const learnSkills = draft.learnSkills.map(({ name, level }) => ({
      name: name.trim(),
      level,
    }));
    const duplicate =
      firstDuplicate(draft.teachSkills) ?? firstDuplicate(draft.learnSkills);
    if (step === 1 && duplicate) {
      setStepError({
        key: "demoProfileSkillDuplicate",
        target: skillId(duplicate.rowKey),
      });
      return;
    }
    if (step < steps.length - 1) {
      moveStep(step + 1);
      return;
    }
    const missingTime = draft.availability.find(
      ({ start, end }) => !start || !end,
    );
    if (missingTime) {
      setStepError({
        key: "demoProfileWindowRequired",
        target: windowId(
          missingTime.rowKey,
          missingTime.start ? "end" : "start",
        ),
      });
      return;
    }
    const outOfOrder = draft.availability.find(
      ({ start, end }) => start >= end,
    );
    if (outOfOrder) {
      setStepError({
        key: "demoProfileWindowOrder",
        target: windowId(outOfOrder.rowKey, "end"),
      });
      return;
    }
    const overlap = firstOverlap(draft.availability);
    if (overlap) {
      setStepError({
        key: "demoProfileWindowOverlap",
        target: windowId(overlap.rowKey, "start"),
      });
      return;
    }

    const availability = draft.availability.map(({ day, start, end }) => ({
      day,
      start,
      end,
    }));
    if (
      !demoProfileInput.shape.teachSkills.safeParse(teachSkills).success ||
      !demoProfileInput.shape.learnSkills.safeParse(learnSkills).success ||
      !demoProfileInput.shape.availability.safeParse(availability).success
    ) {
      setStatus("invalid");
      return;
    }

    const body: DemoProfileInput = {
      ...draft,
      displayName: draft.displayName.trim(),
      university: draft.university.trim(),
      bio: draft.bio.trim(),
      teachSkills,
      learnSkills,
      availability,
    };
    inFlight.current = true;
    setStatus("saving");
    try {
      const response = await fetch("/api/demo/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 400) {
        setStatus("invalid");
        return;
      }
      if (!response.ok) {
        setStatus("error");
        return;
      }
      const { profile } = (await response.json()) as { profile: DemoProfile };
      setStatus("saved");
      onSaved?.(profile);
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <section className={styles.screen} aria-labelledby="demo-profile-title">
      <header className={workspace.lead}>
        <h1 id="demo-profile-title">
          {t(initialProfile ? "demoProfileEdit" : "demoProfileOnboard")}
        </h1>
        <p>{t("demoProfileIntro")}</p>
        {welcome && (
          <aside className={polish.credit}>
            <span className={polish.creditIcon} aria-hidden="true">
              <Coins size={20} />
            </span>
            <div>
              <strong>
                {copy.welcome.replace(
                  "{coins}",
                  String(welcome.availableDelta),
                )}
              </strong>
              <p>{copy.welcomeDescription}</p>
            </div>
            <Link className={workspace.secondary} href="/demo?view=wallet">
              {t("demoWalletTitle")} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </aside>
        )}
      </header>
      <ol className={polish.steps} aria-label={t("demoProfileStep")}>
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={step === index ? "step" : undefined}
            className={polish.step}
            data-completed={index < step}
          >
            <span className={polish.stepMarker} aria-hidden="true">
              {index < step ? <Check size={14} /> : index + 1}
            </span>
            {t(label)}
          </li>
        ))}
      </ol>
      <form
        className={workspace.panel}
        onSubmit={(event) => void submit(event)}
        aria-busy={status === "saving"}
        noValidate
      >
        <h2 className={styles.stepTitle} ref={heading} tabIndex={-1}>
          <span className={styles.stepCount}>
            {t("demoProfileStep")} {step + 1}/{steps.length}
          </span>
          {t(steps[step])}
        </h2>
        <p className={styles.hint}>{t("demoProfileRequiredNote")}</p>

        <fieldset className={styles.fields} disabled={status === "saving"}>
          {step === 0 && (
            <>
              <div className={styles.fieldGrid}>
                <div className={styles.field}>
                  <label className={polish.label} htmlFor={nameId}>
                    {t("prototypeDisplayName")}
                    <RequiredMark />
                  </label>
                  <input
                    id={nameId}
                    required
                    value={draft.displayName}
                    maxLength={80}
                    autoComplete="name"
                    {...invalidProps(stepError, nameId)}
                    onChange={(event) =>
                      update("displayName", event.target.value)
                    }
                  />
                  <FieldError error={stepError} target={nameId} />
                </div>
                <label className={styles.field}>
                  {t("mentorProfileCity")}
                  <select
                    value={draft.city}
                    onChange={(event) =>
                      update("city", event.target.value as Draft["city"])
                    }
                  >
                    {cities.map(([value, label]) => (
                      <option value={value} key={value}>
                        {t(label)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <fieldset
                className={styles.optionGroup}
                id={languagesId}
                aria-describedby={
                  stepError?.target === languagesId
                    ? errorId(languagesId)
                    : undefined
                }
              >
                <legend className={polish.label}>
                  {t("demoProfileLanguages")}
                  <RequiredMark />
                </legend>
                <div className={styles.options}>
                  {languages.map(([value, label]) => (
                    <label className={styles.checkbox} key={value}>
                      <input
                        type="checkbox"
                        checked={draft.languages.includes(value)}
                        onChange={(event) =>
                          update(
                            "languages",
                            event.target.checked
                              ? [...draft.languages, value]
                              : draft.languages.filter(
                                  (language) => language !== value,
                                ),
                          )
                        }
                      />
                      {t(label)}
                    </label>
                  ))}
                </div>
                <FieldError error={stepError} target={languagesId} />
              </fieldset>
              <fieldset className={polish.optional}>
                <legend>{t("demoProfileOptionalDetails")}</legend>
                <div className={styles.fields}>
                  <label className={styles.field}>
                    {t("demoProfileUniversity")}
                    <input
                      value={draft.university}
                      maxLength={120}
                      onChange={(event) =>
                        update("university", event.target.value)
                      }
                    />
                  </label>
                  <label className={styles.field}>
                    {t("demoProfileBio")}
                    <textarea
                      value={draft.bio}
                      rows={3}
                      maxLength={320}
                      onChange={(event) => update("bio", event.target.value)}
                    />
                  </label>
                </div>
              </fieldset>
            </>
          )}

          {step === 1 && (
            <>
              <SkillRows
                kind="teach"
                rows={draft.teachSkills}
                onChange={(rows) => update("teachSkills", rows)}
                addRowKey={addRowKey}
                error={stepError}
              />
              <SkillRows
                kind="learn"
                rows={draft.learnSkills}
                onChange={(rows) => update("learnSkills", rows)}
                addRowKey={addRowKey}
                error={stepError}
              />
            </>
          )}

          {step === 2 && (
            <>
              <p className={styles.hint}>{t("demoProfileTimeZone")}</p>
              {draft.availability.map((window, index) => (
                <div className={styles.windowRow} key={window.rowKey}>
                  <label className={styles.field}>
                    {t("demoProfileDay")} {index + 1}
                    <select
                      value={window.day}
                      onChange={(event) =>
                        update(
                          "availability",
                          draft.availability.map((row) =>
                            row.rowKey === window.rowKey
                              ? {
                                  ...row,
                                  day: event.target.value as Window["day"],
                                }
                              : row,
                          ),
                        )
                      }
                    >
                      {days.map(([value, label]) => (
                        <option value={value} key={value}>
                          {t(label)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(["start", "end"] as const).map((field) => (
                    <div className={styles.field} key={field}>
                      <label
                        className={polish.label}
                        htmlFor={windowId(window.rowKey, field)}
                      >
                        {t(
                          field === "start"
                            ? "demoProfileStart"
                            : "demoProfileEnd",
                        )}{" "}
                        {index + 1}
                        <RequiredMark />
                      </label>
                      <input
                        id={windowId(window.rowKey, field)}
                        required
                        type="time"
                        {...invalidProps(
                          stepError,
                          windowId(window.rowKey, field),
                        )}
                        value={window[field]}
                        onChange={(event) =>
                          update(
                            "availability",
                            draft.availability.map((row) =>
                              row.rowKey === window.rowKey
                                ? { ...row, [field]: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                      <FieldError
                        error={stepError}
                        target={windowId(window.rowKey, field)}
                      />
                    </div>
                  ))}
                  {draft.availability.length > 1 && (
                    <button
                      type="button"
                      className={workspace.secondary}
                      onClick={() =>
                        update(
                          "availability",
                          draft.availability.filter(
                            (row) => row.rowKey !== window.rowKey,
                          ),
                        )
                      }
                    >
                      {t("demoProfileRemove")} {index + 1}
                    </button>
                  )}
                </div>
              ))}
              {draft.availability.length < 3 && (
                <button
                  type="button"
                  className={workspace.secondary}
                  onClick={() =>
                    update("availability", [
                      ...draft.availability,
                      { ...emptyWindow, rowKey: addRowKey() },
                    ])
                  }
                >
                  {t("demoProfileAddWindow")}
                </button>
              )}
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={draft.visible}
                  onChange={(event) => update("visible", event.target.checked)}
                  aria-describedby="demo-profile-visibility-hint"
                />
                {t("prototypePublicProfile")}
              </label>
              <p id="demo-profile-visibility-hint" className={styles.hint}>
                {t("demoProfileVisibilityHint")}
              </p>
            </>
          )}

          <p className={polish.srOnly} role="alert">
            {stepError ? t(stepError.key) : ""}
          </p>
          {!initialProfile && step === steps.length - 1 && (
            <p className={styles.hint}>{t("demoProfileFinishHint")}</p>
          )}
          {status === "invalid" && (
            <p className={styles.error} role="alert">
              {t("demoProfileInvalid")}
            </p>
          )}
          {status === "error" && (
            <p className={styles.error} role="alert">
              {t("mentorProfileSaveFailed")}
            </p>
          )}
          {status === "saved" && <p role="status">{t("demoProfileSaved")}</p>}
          <div className={styles.actions}>
            {step > 0 && (
              <button
                type="button"
                className={workspace.secondary}
                onClick={() => moveStep(step - 1)}
              >
                {t("demoProfileBack")}
              </button>
            )}
            <button
              type="submit"
              className={workspace.primary}
              disabled={status === "saving"}
            >
              {t(
                status === "saving"
                  ? "demoProfileSaving"
                  : step < steps.length - 1
                    ? "demoProfileContinue"
                    : "demoProfileSave",
              )}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

function SkillRows({
  kind,
  rows,
  onChange,
  addRowKey,
  error,
}: {
  kind: "teach" | "learn";
  rows: SkillDraft[];
  onChange: (rows: SkillDraft[]) => void;
  addRowKey: () => string;
  error: StepError | null;
}) {
  const { language } = useLanguage();
  const t = useOnboardingCopy();
  const copy = demoPolishCopy[language];
  const teaching = kind === "teach";
  const blank = rows.findIndex(({ name }) => !name.trim());

  function addSuggestion(name: string) {
    if (
      rows.some((row) => row.name.trim().toLowerCase() === name.toLowerCase())
    )
      return;
    if (blank >= 0) {
      onChange(
        rows.map((row, index) => (index === blank ? { ...row, name } : row)),
      );
    } else if (rows.length < 5) {
      onChange([...rows, { ...emptySkill, name, rowKey: addRowKey() }]);
    }
  }
  return (
    <fieldset className={styles.optionGroup}>
      <legend>
        {t(teaching ? "demoLandingTeaches" : "demoLandingLearns")}
      </legend>
      <div className={styles.fields}>
        {rows.map((row, index) => (
          <div className={styles.skillRow} key={row.rowKey}>
            <div className={styles.field}>
              <label className={polish.label} htmlFor={skillId(row.rowKey)}>
                {t(
                  teaching ? "demoProfileTeachSkill" : "demoProfileLearnSkill",
                )}{" "}
                {index + 1}
                <RequiredMark />
              </label>
              <input
                id={skillId(row.rowKey)}
                required
                {...invalidProps(error, skillId(row.rowKey))}
                value={row.name}
                maxLength={50}
                onChange={(event) =>
                  onChange(
                    rows.map((skill) =>
                      skill.rowKey === row.rowKey
                        ? { ...skill, name: event.target.value }
                        : skill,
                    ),
                  )
                }
              />
              <FieldError error={error} target={skillId(row.rowKey)} />
            </div>
            <label className={styles.field}>
              {t("demoProfileLevel")} {index + 1}
              <select
                value={row.level}
                onChange={(event) =>
                  onChange(
                    rows.map((skill) =>
                      skill.rowKey === row.rowKey
                        ? {
                            ...skill,
                            level: event.target.value as Skill["level"],
                          }
                        : skill,
                    ),
                  )
                }
              >
                {levels.map(([value, label]) => (
                  <option value={value} key={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
            {rows.length > 1 && (
              <button
                className={workspace.secondary}
                type="button"
                onClick={() =>
                  onChange(rows.filter((skill) => skill.rowKey !== row.rowKey))
                }
              >
                {t("demoProfileRemove")} {index + 1}
              </button>
            )}
          </div>
        ))}
        <div className={polish.suggestions}>
          <p className={styles.hint} id={`demo-profile-${kind}-suggestions`}>
            {copy.suggestions}
          </p>
          <div
            className={styles.actions}
            role="group"
            aria-labelledby={`demo-profile-${kind}-suggestions`}
          >
            {suggestedSkills.map((skill) => {
              const selected = rows.some(
                ({ name }) => name.trim().toLowerCase() === skill.toLowerCase(),
              );
              return (
                <button
                  className={polish.suggestion}
                  key={skill}
                  type="button"
                  disabled={selected || (blank < 0 && rows.length >= 5)}
                  onClick={() => addSuggestion(skill)}
                >
                  {selected && <Check size={15} aria-hidden="true" />}
                  {skill}
                </button>
              );
            })}
          </div>
        </div>
        {rows.length < 5 && (
          <button
            className={workspace.secondary}
            type="button"
            onClick={() =>
              onChange([...rows, { ...emptySkill, rowKey: addRowKey() }])
            }
          >
            {t(teaching ? "demoProfileAddTeach" : "demoProfileAddLearn")}
          </button>
        )}
      </div>
    </fieldset>
  );
}
