"use client";

import { ArrowLeft, ArrowRight, Check, LogOut, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PearlButton, SkillCoinMark } from "@/components/pearl/primitives";
import pearl from "@/components/pearl/pearl.module.css";
import type { DemoOnboardingDraft } from "@/src/contracts/demo-onboarding";
import {
  demoDisciplines,
  demoProfileInput,
  type DemoProfile,
} from "@/src/contracts/demo-profile";
import type { MedalAward } from "@/src/contracts/demo-achievements";
import { intlLocale, type Locale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import {
  ArtPortrait,
  OpenPages,
  SkillChip,
  classifyDemoDiscipline,
} from "./demo-art";
import { firstChapterCopy } from "./demo-first-chapter-copy";
import { DemoMedal } from "./demo-medal";
import { cities, days, languages } from "./demo-profile-labels";
import { medalsCopy } from "./demo-rewards";
import { WalletPearl } from "./demo-wallet-art";
import type { DemoWalletSnapshot } from "./demo-wallet";
import { ProfileCrop } from "./profile-crop";
import {
  BannerGallery,
  StudioAvailability,
  StudioCover,
  StudioSkills,
} from "./profile-studio-controls";
import styles from "./demo-onboarding.module.css";

type DraftProfile = DemoOnboardingDraft["profile"];
type SaveState = "saved" | "saving" | "error" | "idle";
type Phase = DemoOnboardingDraft["step"];

const endpoint = "/api/demo/onboarding";
const headers = { "Content-Type": "application/json" };
const input = demoProfileInput.shape;

function initialDraft(name: string, language: Locale): DemoOnboardingDraft {
  return {
    step: 0,
    profile: {
      displayName: name.slice(0, 80),
      languages: [language],
      university: "",
      bio: "",
      teachSkills: [],
      learnSkills: [],
      availability: [],
      visible: false,
      bannerTheme: "pearl",
    },
  };
}

function validStep({ step, profile }: DemoOnboardingDraft) {
  if (step === 0) {
    return (
      input.displayName.safeParse(profile.displayName).success &&
      input.city.safeParse(profile.city).success &&
      input.languages.safeParse(profile.languages).success
    );
  }
  if (step === 1) {
    return (
      input.teachSkills.safeParse(profile.teachSkills).success &&
      input.learnSkills.safeParse(profile.learnSkills).success
    );
  }
  return input.availability.safeParse(profile.availability).success;
}

const keyedSkills = (items: DraftProfile["teachSkills"]) =>
  items.map((item) => ({ ...item, rowKey: item.name }));
const keyedWindows = (items: DraftProfile["availability"]) =>
  items.map((item) => ({
    ...item,
    rowKey: `${item.day}${item.start}${item.end}`,
  }));

async function json<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<T>;
}

export function DemoFirstChapter({
  accountName,
  onComplete,
  onSignOut,
  signingOut,
}: {
  accountName: string;
  onComplete: (profile: DemoProfile) => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const router = useRouter();
  const { language, translate: t } = useLanguage();
  const copy = firstChapterCopy[language];
  const defaultDraft = useRef(initialDraft(accountName, language));
  const [draft, setDraft] = useState<DemoOnboardingDraft>();
  const [readFailed, setReadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [issue, setIssue] = useState<"incomplete" | "profile">();
  const [working, setWorking] = useState(false);
  const [complete, setComplete] = useState<DemoProfile>();
  const heading = useRef<HTMLHeadingElement>(null);
  const confirmed = useRef("");
  const sending = useRef(false);
  const revision = useRef(0);
  const serial = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    const controller = new AbortController();
    void json<{ draft: DemoOnboardingDraft | null }>(endpoint, {
      signal: controller.signal,
    })
      .then(({ draft: saved }) => {
        if (controller.signal.aborted) return;
        const restored = saved ?? defaultDraft.current;
        confirmed.current = JSON.stringify(restored);
        setDraft(restored);
        if (saved) setSaveState("saved");
      })
      .catch(() => {
        if (!controller.signal.aborted) setReadFailed(true);
      });
    return () => controller.abort();
  }, [retry]);

  const save = useCallback((next: DemoOnboardingDraft) => {
    const snapshot = JSON.stringify(next);
    const writtenRevision = revision.current;
    setSaveState("saving");
    const operation = serial.current.then(async () => {
      if (confirmed.current !== snapshot) {
        await json(endpoint, { method: "PUT", headers, body: snapshot });
        confirmed.current = snapshot;
      }
      if (revision.current === writtenRevision) setSaveState("saved");
    });
    serial.current = operation.catch(() => {
      if (revision.current === writtenRevision) setSaveState("error");
    });
    return operation;
  }, []);

  useEffect(() => {
    if (
      !draft ||
      working ||
      complete ||
      confirmed.current === JSON.stringify(draft)
    )
      return;
    const timer = window.setTimeout(
      () => void save(draft).catch(() => {}),
      400,
    );
    return () => window.clearTimeout(timer);
  }, [draft, working, complete, save]);

  function update(partial: Partial<DraftProfile>) {
    revision.current += 1;
    setSaveState("saving");
    setIssue(undefined);
    setDraft((current) =>
      current
        ? { ...current, profile: { ...current.profile, ...partial } }
        : current,
    );
  }

  function focusHeading() {
    window.requestAnimationFrame(() => {
      heading.current?.focus();
      window.scrollTo({ top: 0 });
    });
  }

  async function move(step: Phase) {
    if (!draft || sending.current) return;
    sending.current = true;
    setWorking(true);
    try {
      const next = { ...draft, step };
      await save(next);
      setIssue(undefined);
      setDraft(next);
      focusHeading();
    } catch {
      // The current step stays open if the new draft could not be stored.
    } finally {
      sending.current = false;
      setWorking(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || sending.current) return;
    if (!validStep(draft)) {
      setIssue("incomplete");
      return;
    }
    if (draft.step === 0) return move(1);
    if (draft.step === 1) return move(2);
    const parsed = demoProfileInput.safeParse(draft.profile);
    if (!parsed.success) {
      setIssue("profile");
      return;
    }
    sending.current = true;
    setWorking(true);
    try {
      await serial.current;
      const { profile } = await json<{ profile: DemoProfile }>(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(parsed.data),
      });
      setIssue(undefined);
      setSaveState("saved");
      setComplete(profile);
      focusHeading();
    } catch (error) {
      if (error instanceof Error && error.message === "400")
        setIssue("profile");
      else setSaveState("error");
    } finally {
      sending.current = false;
      setWorking(false);
    }
  }

  async function signOut() {
    if (sending.current) return;
    sending.current = true;
    setWorking(true);
    try {
      if (!complete && draft && confirmed.current !== JSON.stringify(draft)) {
        await save(draft);
      }
      onSignOut();
    } catch {
      // Keep the editable form so the user can retry saving their latest changes.
    } finally {
      sending.current = false;
      setWorking(false);
    }
  }

  const stage = complete ? 3 : (draft?.step ?? 0);
  return (
    <div className={`${pearl.scope} ${styles.chapter}`}>
      <header className={styles.chapterHeader}>
        <Link href="/" className={styles.wordmark}>
          <Image src="/pearl/koi-a.svg" width={38} height={38} alt="" />
          SkillSwap
        </Link>
        <div className={styles.chapterActions}>
          <LanguageSwitcher />
          <PearlButton
            variant="quiet"
            onClick={() => void signOut()}
            disabled={working}
            busy={signingOut}
            title={t("prototypeSignOut")}
            aria-label={t("prototypeSignOut")}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>{t("prototypeSignOut")}</span>
          </PearlButton>
        </div>
      </header>

      <main className={styles.chapterBody}>
        <div className={styles.chapterProgress}>
          <p>{copy.chapter}</p>
          <ol aria-label={copy.chapter}>
            {copy.steps.map((label, index) => (
              <li
                key={label}
                aria-current={index === stage ? "step" : undefined}
                data-complete={index < stage}
              >
                <span>
                  {index < stage ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                {label}
              </li>
            ))}
          </ol>
        </div>
        {complete ? (
          <ChapterWelcome
            heading={heading}
            onExplore={() => {
              router.replace("/demo");
              onComplete(complete);
            }}
          />
        ) : draft ? (
          <div className={styles.chapterGrid} data-step={draft.step}>
            <section
              className={styles.chapterFormSection}
              aria-labelledby="chapter-title"
            >
              <h1 id="chapter-title" tabIndex={-1} ref={heading}>
                {copy.titles[draft.step]}
              </h1>
              <p className={styles.chapterIntro}>{copy.intros[draft.step]}</p>
              <form noValidate onSubmit={(event) => void submit(event)}>
                <fieldset disabled={working} className={styles.chapterFields}>
                  <legend className={styles.visuallyHidden}>
                    {copy.steps[draft.step]}
                  </legend>
                  {draft.step === 0 && (
                    <Identity profile={draft.profile} update={update} />
                  )}
                  {draft.step === 1 && (
                    <Knowledge profile={draft.profile} update={update} />
                  )}
                  {draft.step === 2 && (
                    <>
                      <p className={styles.timezone}>
                        {t("demoProfileTimeZone")}
                      </p>
                      <StudioAvailability
                        rows={keyedWindows(draft.profile.availability)}
                        addRowKey={() => crypto.randomUUID()}
                        onChange={(rows) =>
                          update({
                            availability: rows.map(({ day, start, end }) => ({
                              day,
                              start,
                              end,
                            })),
                          })
                        }
                      />
                      <div className={styles.privacy}>
                        <label>
                          <input
                            type="checkbox"
                            checked={draft.profile.visible}
                            onChange={(event) =>
                              update({ visible: event.target.checked })
                            }
                          />
                          {copy.visibility}
                        </label>
                        <p>{copy.privacy}</p>
                      </div>
                    </>
                  )}
                </fieldset>
                {issue && (
                  <p role="alert" className={styles.chapterError}>
                    {issue === "profile"
                      ? copy.invalidProfile
                      : copy.invalid[draft.step]}
                  </p>
                )}
                {saveState === "error" && (
                  <div role="alert" className={styles.chapterRetry}>
                    <p>{copy.saveError}</p>
                    <PearlButton
                      variant="secondary"
                      onClick={() => void save(draft).catch(() => {})}
                    >
                      {copy.retry}
                    </PearlButton>
                    <PearlButton
                      variant="quiet"
                      onClick={onSignOut}
                      busy={signingOut}
                    >
                      {copy.leaveUnsaved}
                    </PearlButton>
                  </div>
                )}
                <div className={styles.chapterFooter}>
                  {draft.step > 0 && (
                    <PearlButton
                      variant="quiet"
                      onClick={() => void move(draft.step === 2 ? 1 : 0)}
                      disabled={working}
                    >
                      <ArrowLeft size={18} aria-hidden="true" /> {copy.back}
                    </PearlButton>
                  )}
                  <PearlButton type="submit" busy={working}>
                    {draft.step === 2 ? copy.finish : copy.next}
                    <ArrowRight size={18} aria-hidden="true" />
                  </PearlButton>
                </div>
                <p className={styles.chapterSave} role="status">
                  {saveState === "saving"
                    ? copy.saving
                    : saveState === "saved"
                      ? copy.saved
                      : ""}
                </p>
              </form>
            </section>
            <ChapterPreview
              profile={draft.profile}
              step={draft.step}
              update={update}
            />
          </div>
        ) : readFailed ? (
          <section
            className={styles.chapterFormSection}
            aria-labelledby="chapter-load-failed"
          >
            <h1 id="chapter-load-failed">{copy.chapter}</h1>
            <p role="alert">{copy.loadError}</p>
            <PearlButton
              onClick={() => {
                setReadFailed(false);
                setRetry((value) => value + 1);
              }}
            >
              {copy.retry}
            </PearlButton>
          </section>
        ) : (
          <p className={styles.chapterLoading} role="status">
            {t("loading")}
          </p>
        )}
      </main>
    </div>
  );
}

function Identity({
  profile,
  update,
}: {
  profile: DraftProfile;
  update: (profile: Partial<DraftProfile>) => void;
}) {
  const { language, translate: t } = useLanguage();
  const copy = firstChapterCopy[language];
  return (
    <>
      <label className={styles.chapterField}>
        {t("onboardingName")}
        <input
          autoComplete="name"
          required
          maxLength={80}
          value={profile.displayName}
          onChange={(event) => update({ displayName: event.target.value })}
        />
      </label>
      <label className={styles.chapterField}>
        {copy.city}
        <select
          required
          value={profile.city ?? ""}
          onChange={(event) => {
            const city = cities.find(
              ([value]) => value === event.target.value,
            )?.[0];
            update({ city });
          }}
        >
          <option value="">{copy.chooseCity}</option>
          {cities.map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={styles.chapterLanguages}>
        <legend>{copy.languages}</legend>
        {languages.map(([locale, label]) => (
          <label key={locale}>
            <input
              type="checkbox"
              checked={profile.languages.includes(locale)}
              onChange={(event) =>
                update({
                  languages: event.target.checked
                    ? [...profile.languages, locale]
                    : profile.languages.filter((value) => value !== locale),
                })
              }
            />
            {t(label)}
          </label>
        ))}
      </fieldset>
      <details className={styles.chapterOptional}>
        <summary>{copy.optional}</summary>
        <label className={styles.chapterField}>
          {t("demoProfileUniversity")}
          <input
            maxLength={120}
            value={profile.university}
            onChange={(event) => update({ university: event.target.value })}
          />
        </label>
        <label className={styles.chapterField}>
          {t("demoProfileBio")}
          <textarea
            maxLength={320}
            rows={3}
            value={profile.bio}
            onChange={(event) => update({ bio: event.target.value })}
          />
        </label>
      </details>
    </>
  );
}

function Knowledge({
  profile,
  update,
}: {
  profile: DraftProfile;
  update: (profile: Partial<DraftProfile>) => void;
}) {
  const { language } = useLanguage();
  const copy = firstChapterCopy[language];
  return (
    <>
      <OpenPages className={styles.chapterBook}>
        {(["teach", "learn"] as const).map((kind) => {
          const key = kind === "teach" ? "teachSkills" : "learnSkills";
          return (
            <div className={styles.chapterPage} key={kind}>
              <StudioSkills
                kind={kind}
                rows={keyedSkills(profile[key])}
                addRowKey={() => crypto.randomUUID()}
                onChange={(rows) =>
                  update({
                    [key]: rows.map(({ name, level }) => ({ name, level })),
                  })
                }
                heading={copy[kind]}
                emptyLabel={
                  kind === "teach" ? copy.teachEmpty : copy.learnEmpty
                }
              />
            </div>
          );
        })}
      </OpenPages>
      <p className={styles.chapterHint}>{copy.skillNote}</p>
    </>
  );
}

function ChapterPreview({
  profile,
  step,
  update,
}: {
  profile: DraftProfile;
  step: Phase;
  update: (profile: Partial<DraftProfile>) => void;
}) {
  const { language, translate: t } = useLanguage();
  const copy = firstChapterCopy[language];
  const category = classifyDemoDiscipline(
    profile.teachSkills[0]?.name ?? profile.learnSkills[0]?.name ?? "",
  );
  const design = profile.bannerTheme ?? profile.banner ?? "";
  const city = cities.find(([value]) => value === profile.city);
  return (
    <aside className={styles.chapterPreview} aria-label={copy.live}>
      <div className={styles.previewCover}>
        <StudioCover
          design={design}
          category={category}
          image={profile.bannerImage}
        />
      </div>
      <div className={styles.chapterIdentity}>
        {profile.displayName || profile.avatarImage ? (
          <ArtPortrait
            name={profile.displayName}
            image={profile.avatarImage}
            size="lg"
          />
        ) : (
          <span className={styles.chapterPlaceholder}>
            <UserRound size={28} aria-hidden="true" />
          </span>
        )}
        <div className={styles.chapterPerson}>
          <span>{copy.live}</span>
          <strong>{profile.displayName || copy.nameHint}</strong>
          {city && <span>{t(city[1])}</span>}
        </div>
      </div>
      {step === 0 && (
        <div className={styles.chapterMedia}>
          <ProfileCrop
            kind="avatar"
            current={profile.avatarImage}
            onChange={(avatarImage) => update({ avatarImage })}
          />
          <BannerGallery
            current={design}
            category={category}
            onSelect={(banner) =>
              update({
                bannerTheme:
                  banner === "pearl" || banner === "trust" ? banner : undefined,
                banner: demoDisciplines.find((value) => value === banner),
                bannerImage: undefined,
              })
            }
          />
        </div>
      )}
      {step !== 0 && (
        <div className={styles.previewFacts}>
          {(["teach", "learn"] as const).map((side) => (
            <div key={side}>
              <span>{copy[side]}</span>
              <div>
                {profile[side === "teach" ? "teachSkills" : "learnSkills"]
                  .slice(0, 3)
                  .map(({ name }) => (
                    <SkillChip
                      key={name}
                      skill={name}
                      tone={side === "learn" ? "learn" : "offer"}
                    />
                  ))}
              </div>
            </div>
          ))}
          {step === 2 && (
            <ul>
              {profile.availability.length ? (
                profile.availability.map(({ day, start, end }) => (
                  <li key={`${day}${start}${end}`}>
                    <span>{t(days.find(([value]) => value === day)![1])}</span>{" "}
                    {start}–{end}
                  </li>
                ))
              ) : (
                <li>{copy.noTime}</li>
              )}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}

function ChapterWelcome({
  heading,
  onExplore,
}: {
  heading: React.RefObject<HTMLHeadingElement | null>;
  onExplore: () => void;
}) {
  const { language, translate: t } = useLanguage();
  const copy = firstChapterCopy[language];
  const [wallet, setWallet] = useState<DemoWalletSnapshot>();
  const [chapter, setChapter] = useState(false);
  const [artError, setArtError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    void json<DemoWalletSnapshot>("/api/demo/wallet", { signal })
      .then((data) => {
        if (!signal.aborted) setWallet(data);
      })
      .catch(() => {
        if (!signal.aborted) setArtError(true);
      });
    void json<{ medals: MedalAward[] }>("/api/demo/rewards", { signal })
      .then(({ medals }) => {
        if (!signal.aborted)
          setChapter(medals.some(({ id }) => id === "chapter"));
      })
      .catch(() => {
        if (!signal.aborted) setArtError(true);
      });
    return () => controller.abort();
  }, []);
  const grants =
    wallet &&
    (["welcome", "profile_reward"] as const).flatMap((kind) => {
      const grant = wallet.history.find((entry) => entry.kind === kind);
      return grant ? [grant] : [];
    });
  const format = new Intl.NumberFormat(intlLocale[language]);
  return (
    <section
      className={styles.chapterWelcome}
      aria-labelledby="chapter-welcome"
    >
      <div className={styles.welcomePearl}>
        <WalletPearl title={copy.pearl} pulse={1} />
      </div>
      <div className={styles.welcomeCopy}>
        <h1 id="chapter-welcome" tabIndex={-1} ref={heading}>
          {copy.welcome}
        </h1>
        <p>{copy.welcomeLead}</p>
        {grants?.length ? (
          <dl className={styles.chapterGrants}>
            {grants.map(({ id, kind, availableDelta }) => (
              <div key={id}>
                <dt>
                  {kind === "welcome" ? copy.welcomeWallet : copy.profileWallet}
                </dt>
                <dd>
                  <SkillCoinMark size={16} /> {format.format(availableDelta)} SC
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {chapter && (
          <p className={styles.chapterMedal}>
            <DemoMedal id="chapter" size={52} />
            <span>
              {medalsCopy[language].names[0]} <span aria-hidden="true">·</span>{" "}
              {medalsCopy[language].earned}
            </span>
          </p>
        )}
        {artError && <p role="status">{copy.walletError}</p>}
        {!wallet && !artError && <p role="status">{t("loading")}</p>}
        <PearlButton onClick={onExplore}>
          {copy.explore} <ArrowRight size={18} aria-hidden="true" />
        </PearlButton>
      </div>
    </section>
  );
}
