"use client";

import { useSearchParams } from "next/navigation";
import { ArtPortrait } from "./demo-art";
import { DemoMedal } from "./demo-medal";
import { medalsCopy } from "./demo-rewards";
import { medalIds, type MedalAward } from "@/src/contracts/demo-achievements";
import { ProfileCrop } from "./profile-crop";
import {
  BannerGallery,
  StudioAvailability,
  StudioCover,
  StudioSkills,
} from "./profile-studio-controls";
import { studioCopy } from "./profile-studio-copy";
import { UnsavedGuard } from "./use-unsaved-guard";
import studio from "./demo-profile-studio.module.css";
import { ArrowRight, Check, Coins, LayoutGrid, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  demoDisciplines,
  demoProfileInput,
  profileSkillKey,
  type DemoProfile,
  type DemoProfileInput,
} from "@/src/contracts/demo-profile";
import { useLanguage } from "@/src/i18n/provider";
import { demoPolishCopy } from "../demo-polish-copy";
import {
  DisciplineBanner,
  SkillChip,
  classifyDemoDiscipline,
} from "./demo-art";
import { discoveryCopy, disciplineNames } from "./demo-discovery-copy";
import art from "./demo-discovery.module.css";
import type { DemoWalletSnapshot } from "./demo-wallet";
import polish from "./demo-onboarding.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-profiles.module.css";
import { cities, days, languages, levels } from "./demo-profile-labels";

type Skill = DemoProfileInput["teachSkills"][number];
type Window = DemoProfileInput["availability"][number];
type SkillDraft = Skill & { rowKey: string };
type WindowDraft = Window & { rowKey: string };
type PortfolioDraft = NonNullable<DemoProfileInput["portfolio"]>[number] & {
  rowKey: string;
};
type Draft = Omit<
  DemoProfileInput,
  "teachSkills" | "learnSkills" | "availability" | "portfolio"
> & {
  teachSkills: SkillDraft[];
  learnSkills: SkillDraft[];
  availability: WindowDraft[];
  portfolio: PortfolioDraft[];
};
type SaveStatus = "idle" | "saving" | "saved" | "invalid" | "error";

const suggestedSkills = ["Figma", "Python", "SQL", "Excel"] as const;

const emptySkill: Skill = { name: "", level: "beginner" };
const emptyWindow: Window = { day: "mon", start: "", end: "" };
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
    banner: profile?.banner,
    bannerTheme: profile?.bannerTheme,
    avatarImage: profile?.avatarImage,
    bannerImage: profile?.bannerImage,
    showcase: profile?.showcase,
    portfolioHidden: profile?.portfolioHidden,
    achievementsHidden: profile?.achievementsHidden,
    portfolio: withRowKeys(profile?.portfolio ?? [], "project"),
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
  const { language, translate: t } = useLanguage();
  const copy = demoPolishCopy[language];
  const profileCopy = discoveryCopy[language];
  const studioLabels = studioCopy[language];
  const parameters = useSearchParams();
  const [earned, setEarned] = useState<MedalAward[]>([]);
  useEffect(() => {
    if (!initialProfile) return;
    const controller = new AbortController();
    void fetch("/api/demo/rewards", { signal: controller.signal })
      .then(async (response) => {
        if (response.ok) {
          const result = await response.json();
          if (!controller.signal.aborted) setEarned(result.medals);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [initialProfile]);

  const welcome = !initialProfile
    ? wallet?.history.find(
        ({ kind, availableDelta }) => kind === "welcome" && availableDelta > 0,
      )
    : undefined;
  const [draft, setDraft] = useState(() => initialDraft(initialProfile));
  const projectSkills = new Map(
    [...draft.teachSkills, ...draft.learnSkills]
      .map(({ name }) => name.trim())
      .filter(Boolean)
      .map((name) => [profileSkillKey(name), name]),
  );
  const open = parameters.get("section");
  const [step, setStep] = useState(
    initialProfile
      ? open === "skills"
        ? 1
        : open === "availability"
          ? 2
          : open === "portfolio"
            ? 3
            : open === "showcase"
              ? 4
              : 0
      : 0,
  );
  const studioSteps = [
    ...steps.map((label) => t(label)),
    profileCopy.portfolio,
    studioLabels.showcase,
  ];
  const [status, setStatus] = useState<SaveStatus>("idle");
  const dirty = Boolean(
    initialProfile &&
    status !== "saved" &&
    JSON.stringify(draft) !== JSON.stringify(initialDraft(initialProfile)),
  );

  const [stepError, setStepError] = useState<
    | "demoProfileNameRequired"
    | "demoProfileLanguagesRequired"
    | "demoProfileSkillRequired"
    | "demoProfileWindowOrder"
    | "demoProfileWindowOverlap"
    | "demoProfileSkillDuplicate"
    | "portfolio"
    | null
  >(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const appearance = useRef<HTMLDetailsElement>(null);
  const rowCount = useRef(0);
  const inFlight = useRef(false);

  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);

  function update<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setStepError(null);
    setStatus("idle");
  }

  function updateProject(
    rowKey: string,
    changes: Partial<Omit<PortfolioDraft, "rowKey">>,
  ) {
    update(
      "portfolio",
      draft.portfolio.map((project) =>
        project.rowKey === rowKey ? { ...project, ...changes } : project,
      ),
    );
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
    if ((initialProfile || step === 0) && !draft.displayName.trim()) {
      setStep(0);
      setStepError("demoProfileNameRequired");
      return;
    }
    if ((initialProfile || step === 0) && !draft.languages.length) {
      setStep(0);
      setStepError("demoProfileLanguagesRequired");
      return;
    }
    const portfolio = draft.portfolio
      .map(({ title, url, description, skill }) => ({
        title: title.trim(),
        url: url.trim(),
        description: description?.trim() || undefined,
        skill: skill ? projectSkills.get(profileSkillKey(skill)) : undefined,
      }))
      .filter(({ title, url, description, skill }) =>
        Boolean(title || url || description || skill),
      );
    if (
      (initialProfile || step === 0) &&
      !demoProfileInput.shape.portfolio.safeParse(portfolio).success
    ) {
      if (initialProfile) setStep(3);
      if (appearance.current) appearance.current.open = true;
      setStepError("portfolio");
      return;
    }
    if (
      (initialProfile || step === 1) &&
      [...draft.teachSkills, ...draft.learnSkills].some(
        ({ name }) => !name.trim(),
      )
    ) {
      setStep(1);
      setStepError("demoProfileSkillRequired");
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
    if (
      (initialProfile || step === 1) &&
      (!demoProfileInput.shape.teachSkills.safeParse(teachSkills).success ||
        !demoProfileInput.shape.learnSkills.safeParse(learnSkills).success)
    ) {
      setStep(1);
      setStepError("demoProfileSkillDuplicate");
      return;
    }
    if (!initialProfile && step < steps.length - 1) {
      moveStep(step + 1);
      return;
    }
    if (draft.availability.some(({ start, end }) => start >= end)) {
      setStep(2);
      setStepError("demoProfileWindowOrder");
      return;
    }

    const availability = draft.availability.map(({ day, start, end }) => ({
      day,
      start,
      end,
    }));
    if (!demoProfileInput.shape.availability.safeParse(availability).success) {
      setStep(2);
      setStepError("demoProfileWindowOverlap");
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
      portfolio: portfolio.length ? portfolio : undefined,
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
      <header className={initialProfile ? studio.studioTitle : workspace.lead}>
        <h1 id="demo-profile-title">
          {initialProfile ? studioLabels.title : t("demoProfileOnboard")}
        </h1>
        {!initialProfile && <p>{t("demoProfileIntro")}</p>}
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
      {initialProfile ? (
        <nav className={studio.profileTabs} aria-label={studioLabels.title}>
          {studioSteps.map((label, index) => (
            <button
              type="button"
              key={label}
              onClick={() => moveStep(index)}
              aria-current={step === index ? "step" : undefined}
            >
              {label}
            </button>
          ))}
        </nav>
      ) : (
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
      )}
      <UnsavedGuard dirty={dirty} warning={studioLabels.unsaved} />
      <div
        className={initialProfile ? studio.studioFields : undefined}
        data-studio-step={initialProfile ? step : undefined}
      >
        <form
          className={workspace.panel}
          onSubmit={(event) => void submit(event)}
          aria-busy={status === "saving"}
        >
          <h2 className={styles.stepTitle} ref={heading} tabIndex={-1}>
            {!initialProfile && (
              <span className={styles.stepCount}>
                {t("demoProfileStep")} {step + 1}/{steps.length}
              </span>
            )}
            {initialProfile ? studioSteps[step] : t(steps[step])}
          </h2>

          <fieldset className={styles.fields} disabled={status === "saving"}>
            {step === 0 && (
              <>
                <div className={styles.fieldGrid}>
                  <label className={styles.field}>
                    {t("prototypeDisplayName")}
                    <input
                      required
                      value={draft.displayName}
                      maxLength={80}
                      onChange={(event) =>
                        update("displayName", event.target.value)
                      }
                    />
                  </label>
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
                <fieldset className={styles.optionGroup}>
                  <legend>{t("demoProfileLanguages")}</legend>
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
                </fieldset>
                {!initialProfile && (
                  <details className={art.appearance} ref={appearance}>
                    <summary>{profileCopy.appearance}</summary>
                    <div className={art.appearanceFields}>
                      <label className={styles.field}>
                        {profileCopy.banner}
                        <select
                          value={draft.bannerTheme ?? draft.banner ?? ""}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            update(
                              "bannerTheme",
                              value === "pearl" || value === "trust"
                                ? value
                                : undefined,
                            );
                            update(
                              "banner",
                              demoDisciplines.find(
                                (category) => category === value,
                              ),
                            );
                            if (value) update("bannerImage", undefined);
                          }}
                        >
                          <option value="">{profileCopy.bannerAuto}</option>
                          {initialProfile && (
                            <>
                              <option value="pearl">Pearl Flow</option>
                              <option value="trust">Circle of Trust</option>
                            </>
                          )}
                          {demoDisciplines.map((category) => (
                            <option key={category} value={category}>
                              {disciplineNames[language][category]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className={art.bannerPreview}>
                        <DisciplineBanner
                          category={
                            draft.banner ??
                            classifyDemoDiscipline(
                              draft.teachSkills[0]?.name ?? "",
                            )
                          }
                        />
                      </div>
                      {draft.portfolio.map((project, index) => (
                        <fieldset
                          className={art.projectEditor}
                          key={project.rowKey}
                        >
                          <legend>
                            {profileCopy.project} {index + 1}
                          </legend>
                          <label className={styles.field}>
                            {profileCopy.title}
                            <input
                              value={project.title}
                              maxLength={80}
                              onChange={(event) =>
                                updateProject(project.rowKey, {
                                  title: event.target.value,
                                })
                              }
                            />
                          </label>
                          <label className={styles.field}>
                            {profileCopy.description}
                            <textarea
                              rows={2}
                              value={project.description ?? ""}
                              maxLength={200}
                              onChange={(event) =>
                                updateProject(project.rowKey, {
                                  description: event.target.value,
                                })
                              }
                            />
                          </label>
                          <label className={styles.field}>
                            {profileCopy.relatedSkill}
                            <select
                              value={
                                project.skill &&
                                projectSkills.has(
                                  profileSkillKey(project.skill),
                                )
                                  ? profileSkillKey(project.skill)
                                  : ""
                              }
                              onChange={(event) =>
                                updateProject(project.rowKey, {
                                  skill: projectSkills.get(event.target.value),
                                })
                              }
                            >
                              <option value="">
                                {profileCopy.noRelatedSkill}
                              </option>
                              {[...projectSkills].map(([key, skill]) => (
                                <option key={key} value={key}>
                                  {skill}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className={styles.field}>
                            {profileCopy.url}
                            <input
                              type="url"
                              value={project.url}
                              maxLength={240}
                              spellCheck={false}
                              onChange={(event) =>
                                updateProject(project.rowKey, {
                                  url: event.target.value,
                                })
                              }
                            />
                          </label>
                          <button
                            type="button"
                            className={workspace.secondary}
                            onClick={() =>
                              update(
                                "portfolio",
                                draft.portfolio.filter(
                                  (row) => row.rowKey !== project.rowKey,
                                ),
                              )
                            }
                          >
                            {t("demoProfileRemove")} {index + 1}
                          </button>
                          <div className={styles.actions}>
                            {[
                              ["↑", -1],
                              ["↓", 1],
                            ].map(([glyph, offset]) => (
                              <button
                                type="button"
                                key={glyph}
                                className={workspace.secondary}
                                aria-label={`${profileCopy.project} ${index + 1} ${glyph}`}
                                disabled={
                                  index + Number(offset) < 0 ||
                                  index + Number(offset) >=
                                    draft.portfolio.length
                                }
                                onClick={() => {
                                  const destination = index + Number(offset),
                                    projects = [...draft.portfolio];
                                  [projects[index], projects[destination]] = [
                                    projects[destination],
                                    projects[index],
                                  ];
                                  update("portfolio", projects);
                                }}
                              >
                                {glyph}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                      ))}
                      {draft.portfolio.length < 3 && (
                        <button
                          type="button"
                          className={workspace.secondary}
                          onClick={() =>
                            update("portfolio", [
                              ...draft.portfolio,
                              { title: "", url: "", rowKey: addRowKey() },
                            ])
                          }
                        >
                          {profileCopy.addProject}
                        </button>
                      )}
                    </div>
                  </details>
                )}
              </>
            )}

            {initialProfile && step === 3 && (
              <div className={studio.editGroup}>
                {draft.portfolio.map((project, index) => (
                  <fieldset className={studio.projectEdit} key={project.rowKey}>
                    <legend>
                      {profileCopy.project} {index + 1}
                    </legend>
                    <span className={studio.projectMark}>
                      <LayoutGrid size={23} aria-hidden="true" />
                      {project.skill && <SkillChip skill={project.skill} />}
                    </span>
                    <label className={styles.field}>
                      {profileCopy.title}
                      <input
                        value={project.title}
                        maxLength={80}
                        onChange={(event) =>
                          updateProject(project.rowKey, {
                            title: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label className={styles.field}>
                      {profileCopy.description}
                      <textarea
                        rows={2}
                        value={project.description ?? ""}
                        maxLength={200}
                        onChange={(event) =>
                          updateProject(project.rowKey, {
                            description: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label className={styles.field}>
                      {profileCopy.relatedSkill}
                      <select
                        value={
                          project.skill &&
                          projectSkills.has(profileSkillKey(project.skill))
                            ? profileSkillKey(project.skill)
                            : ""
                        }
                        onChange={(event) =>
                          updateProject(project.rowKey, {
                            skill: projectSkills.get(event.target.value),
                          })
                        }
                      >
                        <option value="">{profileCopy.noRelatedSkill}</option>
                        {[...projectSkills].map(([key, skill]) => (
                          <option key={key} value={key}>
                            {skill}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={styles.field}>
                      {profileCopy.url}
                      <input
                        type="url"
                        value={project.url}
                        maxLength={240}
                        spellCheck={false}
                        onChange={(event) =>
                          updateProject(project.rowKey, {
                            url: event.target.value,
                          })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className={workspace.secondary}
                      onClick={() =>
                        update(
                          "portfolio",
                          draft.portfolio.filter(
                            (row) => row.rowKey !== project.rowKey,
                          ),
                        )
                      }
                    >
                      {t("demoProfileRemove")} {index + 1}
                    </button>
                    <div className={styles.actions}>
                      {[
                        ["↑", -1],
                        ["↓", 1],
                      ].map(([glyph, offset]) => (
                        <button
                          type="button"
                          key={glyph}
                          className={workspace.secondary}
                          aria-label={`${profileCopy.project} ${index + 1} ${glyph}`}
                          disabled={
                            index + Number(offset) < 0 ||
                            index + Number(offset) >= draft.portfolio.length
                          }
                          onClick={() => {
                            const destination = index + Number(offset),
                              projects = [...draft.portfolio];
                            [projects[index], projects[destination]] = [
                              projects[destination],
                              projects[index],
                            ];
                            update("portfolio", projects);
                          }}
                        >
                          {glyph}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
                {draft.portfolio.length < 3 && (
                  <button
                    type="button"
                    className={workspace.secondary}
                    onClick={() =>
                      update("portfolio", [
                        ...draft.portfolio,
                        { title: "", url: "", rowKey: addRowKey() },
                      ])
                    }
                  >
                    {profileCopy.addProject}
                  </button>
                )}

                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={draft.portfolioHidden ?? false}
                    onChange={(event) =>
                      update("portfolioHidden", event.currentTarget.checked)
                    }
                  />
                  {studioLabels.hidePortfolio}
                </label>
              </div>
            )}
            {initialProfile && step === 4 && (
              <fieldset className={studio.editGroup}>
                {earned.length === 0 && (
                  <p className={styles.hint}>{profileCopy.achievementsEmpty}</p>
                )}
                <ul className={studio.showcase}>
                  {earned.map(({ id }) => (
                    <li key={id}>
                      <label>
                        <DemoMedal id={id} size={48} />
                        <span>
                          {medalsCopy[language].names[medalIds.indexOf(id)]}
                        </span>
                        <input
                          type="checkbox"
                          checked={draft.showcase?.includes(id) ?? false}
                          onChange={(event) =>
                            update(
                              "showcase",
                              event.currentTarget.checked
                                ? [...(draft.showcase ?? []), id]
                                : draft.showcase?.filter(
                                    (current) => current !== id,
                                  ),
                            )
                          }
                        />
                      </label>
                    </li>
                  ))}
                </ul>
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={draft.achievementsHidden ?? false}
                    onChange={(event) =>
                      update("achievementsHidden", event.currentTarget.checked)
                    }
                  />{" "}
                  {studioLabels.hideMedals}
                </label>
              </fieldset>
            )}

            {step === 1 && (
              <>
                {(["teach", "learn"] as const).map((kind) => {
                  const field =
                    kind === "teach" ? "teachSkills" : "learnSkills";
                  const Editor = initialProfile ? StudioSkills : SkillRows;
                  return (
                    <Editor
                      key={kind}
                      kind={kind}
                      rows={draft[field]}
                      onChange={(rows) => update(field, rows)}
                      addRowKey={addRowKey}
                    />
                  );
                })}
              </>
            )}

            {step === 2 && (
              <>
                <p className={styles.hint}>{t("demoProfileTimeZone")}</p>
                {initialProfile ? (
                  <StudioAvailability
                    rows={draft.availability}
                    onChange={(rows) => update("availability", rows)}
                    addRowKey={addRowKey}
                  />
                ) : (
                  <>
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
                                        day: event.target
                                          .value as Window["day"],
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
                          <label className={styles.field} key={field}>
                            {t(
                              field === "start"
                                ? "demoProfileStart"
                                : "demoProfileEnd",
                            )}{" "}
                            {index + 1}
                            <input
                              required
                              type="time"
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
                          </label>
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
                  </>
                )}
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={draft.visible}
                    onChange={(event) =>
                      update("visible", event.target.checked)
                    }
                    aria-describedby="demo-profile-visibility-hint"
                  />
                  {t("prototypePublicProfile")}
                </label>
                <p id="demo-profile-visibility-hint" className={styles.hint}>
                  {t("demoProfileVisibilityHint")}
                </p>
              </>
            )}

            {stepError && (
              <p className={styles.error} role="alert">
                {stepError === "portfolio"
                  ? profileCopy.projectError
                  : t(stepError)}
              </p>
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
              {initialProfile && (
                <Link className={workspace.secondary} href="/demo?view=me">
                  {studioLabels.cancel}
                </Link>
              )}
              {!initialProfile && step > 0 && (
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
                    : !initialProfile && step < steps.length - 1
                      ? "demoProfileContinue"
                      : "demoProfileSave",
                )}
              </button>
            </div>
          </fieldset>
        </form>
        {initialProfile && (
          <aside className={studio.preview} aria-label={studioLabels.preview}>
            <div className={studio.cover}>
              <StudioCover
                design={draft.bannerTheme ?? draft.banner}
                category={classifyDemoDiscipline(
                  draft.teachSkills[0]?.name ?? "",
                )}
                image={draft.bannerImage}
              />
              <div className={studio.coverTools}>
                <BannerGallery
                  current={
                    draft.bannerImage
                      ? undefined
                      : (draft.bannerTheme ?? draft.banner ?? "")
                  }
                  category={classifyDemoDiscipline(
                    draft.teachSkills[0]?.name ?? "",
                  )}
                  onSelect={(design) => {
                    setDraft((current) => ({
                      ...current,
                      bannerTheme:
                        design === "pearl" || design === "trust"
                          ? design
                          : undefined,
                      banner: demoDisciplines.find(
                        (category) => category === design,
                      ),
                      bannerImage: undefined,
                    }));
                    setStatus("idle");
                  }}
                />
                <ProfileCrop
                  kind="banner"
                  current={draft.bannerImage}
                  onChange={(image) => update("bannerImage", image)}
                />
              </div>
            </div>
            <header>
              <div className={studio.avatarTools}>
                <ArtPortrait
                  name={draft.displayName || initialProfile.displayName}
                  size="lg"
                  synthetic={initialProfile.synthetic}
                  image={draft.avatarImage}
                />
                <ProfileCrop
                  kind="avatar"
                  current={draft.avatarImage}
                  onChange={(image) => update("avatarImage", image)}
                />
              </div>
              <div className={studio.previewIdentity}>
                <p>{studioLabels.preview}</p>
                <h2>{draft.displayName}</h2>
                <p>
                  {[
                    draft.university,
                    t(cities.find(([city]) => city === draft.city)![1]),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                className={studio.iconAction}
                title={studioSteps[0]}
                aria-label={studioSteps[0]}
                onClick={() => moveStep(0)}
              >
                <Pencil size={18} aria-hidden="true" />
              </button>
            </header>
            <div className={studio.previewBody}>
              {draft.bio && <p>{draft.bio}</p>}
              {(["teach", "learn"] as const).map((kind) => {
                const rows =
                  kind === "teach" ? draft.teachSkills : draft.learnSkills;
                return (
                  <div className={studio.previewSkillGroup} key={kind}>
                    <span>
                      {t(
                        kind === "teach"
                          ? "demoLandingTeaches"
                          : "demoLandingLearns",
                      )}
                    </span>
                    <span>
                      {rows.map(
                        ({ rowKey, name }) =>
                          name && (
                            <SkillChip
                              key={rowKey}
                              skill={name}
                              tone={kind === "teach" ? "offer" : "learn"}
                            />
                          ),
                      )}
                    </span>
                  </div>
                );
              })}
              {step === 2 &&
                draft.availability.map((item) => (
                  <p key={item.rowKey} className={styles.hint}>
                    {t(days.find(([day]) => item.day === day)![1])} ·{" "}
                    {item.start}–{item.end}
                  </p>
                ))}
              {step === 3 &&
                !draft.portfolioHidden &&
                draft.portfolio
                  .filter(({ title }) => title)
                  .map(({ title, description, rowKey }) => (
                    <p key={rowKey}>
                      <strong>{title}</strong>
                      {description && <small>{description}</small>}
                    </p>
                  ))}
              {step === 4 && !draft.achievementsHidden && (
                <ul className={studio.showcase}>
                  {earned
                    .filter(({ id }) => draft.showcase?.includes(id))
                    .map(({ id }) => (
                      <li key={id}>
                        <DemoMedal id={id} size={44} />
                        <small>
                          {medalsCopy[language].names[medalIds.indexOf(id)]}
                        </small>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}

function SkillRows({
  kind,
  rows,
  onChange,
  addRowKey,
}: {
  kind: "teach" | "learn";
  rows: SkillDraft[];
  onChange: (rows: SkillDraft[]) => void;
  addRowKey: () => string;
}) {
  const { language, translate: t } = useLanguage();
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
            <label className={styles.field}>
              {t(teaching ? "demoProfileTeachSkill" : "demoProfileLearnSkill")}{" "}
              {index + 1}
              <input
                required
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
            </label>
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
