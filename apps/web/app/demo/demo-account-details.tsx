"use client";

import { useSearchParams } from "next/navigation";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Eye,
  Globe,
  LayoutPanelLeft,
  LogOut,
  MessageCircle,
  Sparkles,
  UserRound,
} from "lucide-react";
import { PreferenceFields } from "./demo-preferences";
import settingsStyles from "./demo-activity.module.css";
import Image from "next/image";
import { Pencil } from "lucide-react";
import { studioCopy } from "./profile-studio-copy";
import studio from "./demo-profile-studio.module.css";
import { DisciplineBanner, classifyDemoDiscipline } from "./demo-art";
import { DemoNoticePreferences } from "./demo-notifications";
import { DemoMessageSettings } from "./demo-message-settings";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  LockKeyhole,
} from "lucide-react";
import { useEffect, useState } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SkillCoinMark } from "@/components/pearl/primitives";
import type { DemoMatchCandidate } from "@/src/contracts/demo-match";
import type { DemoProfile } from "@/src/contracts/demo-profile";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { DemoHomeActivity } from "./demo-home-activity";
import { days } from "./demo-profile-labels";
import { DemoTrustForm } from "./demo-trust";
import { ArtPortrait, SkillChip } from "./demo-art";
import home from "./demo-home.module.css";
import styles from "./demo-workspace.module.css";

type HomeData = {
  recommendations: (DemoMatchCandidate & {
    synthetic: boolean;
    avatarUrl?: string;
  })[];
  reputation: { count: number; trust: number; usefulness: number } | null;
  verified: string[];
};

function useHomeData() {
  const [result, setResult] = useState<HomeData | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/demo/home", { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data: HomeData = await response.json();
        if (!abort.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setResult("error");
      });
    return () => abort.abort();
  }, [attempt]);
  return {
    result,
    retry: () => {
      setResult(null);
      setAttempt((current) => current + 1);
    },
  };
}

export function DemoRecommendations() {
  const t = useTranslations();
  const { result, retry } = useHomeData();
  return (
    <section
      className={home.recommendationSection}
      aria-labelledby="recommendations-title"
    >
      <header className={home.sectionHeading}>
        <h2 id="recommendations-title">{t("demoHomeRecommendations")}</h2>
        <Link className={home.textAction} href="/demo?view=explore">
          {t("demoWorkspaceExplore")}{" "}
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </header>
      {result === null && <p role="status">{t("loading")}</p>}
      {result === "error" && (
        <p role="alert">
          {t("demoMatchError")}{" "}
          <button type="button" className={styles.secondary} onClick={retry}>
            {t("prototypeRetry")}
          </button>
        </p>
      )}
      {result &&
        result !== "error" &&
        (result.recommendations.length ? (
          <ul className={home.recommendations}>
            {result.recommendations.map((candidate) => (
              <li key={candidate.id}>
                <Link
                  className={home.recommendationCard}
                  href={
                    "/demo?view=explore&profile=" +
                    encodeURIComponent(candidate.id)
                  }
                >
                  <ArtPortrait
                    name={candidate.name}
                    synthetic={candidate.synthetic}
                    image={candidate.avatarUrl}
                    size="md"
                  />
                  <div>
                    <h3>{candidate.name}</h3>
                    <p>
                      {t(
                        candidate.city === "almaty"
                          ? "prototypeAlmaty"
                          : "prototypeAstana",
                      )}
                      {candidate.synthetic && (
                        <>
                          {" "}
                          ·{" "}
                          {t(
                            candidate.bookable
                              ? "demoCatalogRehearsalPartner"
                              : "demoCatalogBrowseOnly",
                          )}
                        </>
                      )}
                    </p>
                    <div className={home.recommendedSkills}>
                      <span aria-label={t("demoWorkspaceYouLearn")}>
                        <SkillChip skill={candidate.learn} tone="learn" />
                      </span>
                      {candidate.teach && (
                        <span aria-label={t("demoWorkspaceYouTeach")}>
                          <SkillChip skill={candidate.teach} tone="offer" />
                        </span>
                      )}
                    </div>
                  </div>
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("demoHomeNoRecommendations")}</p>
        ))}
    </section>
  );
}

export function DemoRewardShortcut() {
  const t = useTranslations();
  const [ready, setReady] = useState<boolean>();
  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/demo/rewards", { signal: abort.signal })
      .then(async (response) => {
        if (response.ok && !abort.signal.aborted)
          setReady((await response.json()).feedback.status === "eligible");
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  return (
    <section className={home.rewards} aria-labelledby="home-rewards-title">
      <SkillCoinMark size={24} />
      <div>
        <h2 id="home-rewards-title">{t("demoRewardTitle")}</h2>
        <p>{t(ready ? "demoHomeRewardReady" : "demoHomeRewardProgress")}</p>
      </div>
      <Link className={home.textAction} href="/demo?view=rewards">
        {t("demoHomeEarn")} <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function DemoOwnProfile({ profile }: { profile: DemoProfile }) {
  const { language, translate: t } = useLanguage();
  const copy = studioCopy[language];
  const { result, retry } = useHomeData();
  const data = result !== "error" ? result : null;
  return (
    <>
      <header className={`${styles.lead} ${styles.accountHero}`}>
        <div className={studio.cover}>
          {profile.bannerImage || profile.bannerTheme ? (
            <Image
              src={
                profile.bannerImage ??
                (profile.bannerTheme === "trust"
                  ? "/pearl/satin-pearl.webp"
                  : "/pearl/koi-pond.webp")
              }
              alt=""
              fill
              sizes="100vw"
              unoptimized
            />
          ) : (
            <DisciplineBanner
              category={
                profile.banner ??
                classifyDemoDiscipline(profile.teachSkills[0]?.name ?? "")
              }
            />
          )}
        </div>
        <div className={styles.partner}>
          <ArtPortrait
            name={profile.displayName}
            synthetic={profile.synthetic}
            image={profile.avatarImage}
            size="lg"
          />
          <div>
            <h1>{profile.displayName}</h1>
            <p>
              {t(
                profile.city === "astana"
                  ? "prototypeAstana"
                  : "prototypeAlmaty",
              )}
              {profile.university && ` · ${profile.university}`}
            </p>
          </div>
        </div>
        {profile.synthetic && (
          <p className={styles.subtle}>{t("demoCatalogSample")}</p>
        )}
        {profile.bio && <p>{profile.bio}</p>}
        <Link href="/demo?view=profile" className={styles.primary}>
          <Pencil size={18} aria-hidden /> {t("demoProfileEdit")}
        </Link>
        {profile.visible ? (
          <Link
            href={`/demo?view=explore&profile=${profile.id}`}
            className={styles.secondary}
          >
            {copy.view}
          </Link>
        ) : (
          <p>{copy.profileUnavailable}</p>
        )}
      </header>
      <div className={styles.homeGrid}>
        <section className={styles.panel}>
          <h2>{t("demoLandingTeaches")}</h2>
          <Link
            href="/demo?view=profile&section=skills"
            className={styles.secondary}
          >
            {t("demoProfileSkills")}
          </Link>
          <ul className={styles.skillList}>
            {profile.teachSkills.map(({ name, level }) => (
              <li key={name}>
                <strong>{name}</strong>
                <span>{t(skillLevels[level])}</span>
                {data?.verified.includes(name) && (
                  <span className={styles.verified}>
                    <BadgeCheck size={16} aria-hidden="true" />{" "}
                    {t("demoTrustVerified")}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <DemoTrustForm skills={profile.teachSkills.map(({ name }) => name)} />
        </section>
        <section className={styles.panel}>
          <h2>{t("demoHomeGoals")}</h2>
          <ul className={styles.skillList}>
            {profile.learnSkills.map(({ name, level }) => (
              <li key={name}>
                <strong>{name}</strong>
                <span>{t(skillLevels[level])}</span>
              </li>
            ))}
          </ul>
          <h2>
            <CalendarDays size={18} aria-hidden="true" />{" "}
            {t("demoCatalogAvailability")}
          </h2>
          <ul>
            {profile.availability.map(({ day, start, end }) => (
              <li key={`${day}-${start}`}>
                {t(days.find(([value]) => value === day)![1])} · {start}–{end}
              </li>
            ))}
          </ul>
          <p className={styles.subtle}>{t("demoMatchLocalTime")}</p>
          <Link
            href="/demo?view=profile&section=availability"
            className={styles.secondary}
          >
            {t("demoProfileAvailability")}
          </Link>
        </section>
      </div>
      {Boolean(profile.portfolio?.length) && (
        <section className={styles.panel}>
          <h2>{studioCopy[language].publicPreview}</h2>
          <ul>
            {profile.portfolio?.map((item) => (
              <li key={item.url}>
                <Link href={item.url} rel="noreferrer" target="_blank">
                  {item.title}
                </Link>
                <p>{item.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={styles.panel}>
        <h2>{t("demoProfileReputation")}</h2>
        {result === null && <p role="status">{t("loading")}</p>}
        {result === "error" && (
          <button className={styles.secondary} type="button" onClick={retry}>
            {t("prototypeRetry")}
          </button>
        )}
        {data &&
          (data.reputation ? (
            <p>
              {t("demoFeedbackUseful")} {data.reputation.usefulness}/5 ·{" "}
              {t("demoFeedbackTrust")} {data.reputation.trust}/5 ·{" "}
              {t("demoProfileReviewCount")} {data.reputation.count}
            </p>
          ) : (
            <p>{t("demoCatalogUnreviewed")}</p>
          ))}
      </section>
      <DemoHomeActivity />
    </>
  );
}

const skillLevels = {
  beginner: "demoProfileBeginner",
  intermediate: "demoProfileIntermediate",
  advanced: "demoProfileAdvanced",
} as const;

export function DemoSettings({
  profile,
  name,
  pending,
  onSignOut,
}: {
  profile: DemoProfile | null;
  name?: string;
  pending: boolean;
  onSignOut: () => void;
}) {
  const { language, translate: t } = useLanguage();
  const copy = studioCopy[language];
  const section = useSearchParams().get("section");
  const selected = [
    "appearance",
    "language",
    "notifications",
    "companion",
    "messages",
    "privacy",
    "security",
  ].find((name) => name === section);
  const person = profile?.displayName ?? name;
  const visibility = profile
    ? t(profile.visible ? "demoSettingsVisible" : "demoSettingsHidden")
    : undefined;
  const sections = [
    [
      copy.personal,
      [
        {
          key: "profile",
          label: t("prototypeNavProfile"),
          icon: UserRound,
          href: "/demo?view=me",
        },
        { key: "appearance", label: copy.appearance, icon: LayoutPanelLeft },
        { key: "language", label: t("languageLabel"), icon: Globe },
        {
          key: "availability",
          label: t("demoProfileAvailability"),
          icon: CalendarDays,
          href: "/demo?view=profile&section=availability",
        },
      ],
    ],
    [
      copy.preferences,
      [
        { key: "notifications", label: t("demoInboxTitle"), icon: Bell },
        { key: "companion", label: copy.ai, icon: Sparkles },
        { key: "messages", label: t("demoMessageTitle"), icon: MessageCircle },
        { key: "privacy", label: t("demoSettingsPrivacy"), icon: Eye },
      ],
    ],
    [
      copy.account,
      [
        { key: "security", label: copy.security, icon: LockKeyhole },
        {
          key: "help",
          label: t("prototypeHelpTitle"),
          icon: CircleHelp,
          href: "/#questions",
        },
      ],
    ],
  ] as const;
  return (
    <section
      className={settingsStyles.settings}
      data-settings-selected={Boolean(selected)}
      aria-labelledby="settings-title"
    >
      <header>
        <h1 id="settings-title">{t("demoSettings")}</h1>
      </header>
      <div className={settingsStyles.settingsBody}>
        <nav aria-label={t("demoSettings")}>
          {sections.map(([title, items]) => (
            <section key={title}>
              <h2>{title}</h2>
              <ul>
                {items.map((item) => (
                  <li key={item.key}>
                    <Link
                      aria-current={selected === item.key ? "page" : undefined}
                      href={
                        "href" in item
                          ? item.href
                          : `/demo?view=settings&section=${item.key}`
                      }
                    >
                      <item.icon size={19} aria-hidden />
                      <span>{item.label}</span>
                      <ChevronRight size={16} aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <button
            className={settingsStyles.signOut}
            disabled={pending}
            onClick={onSignOut}
            type="button"
          >
            <LogOut size={18} aria-hidden /> {t("prototypeSignOut")}
          </button>
        </nav>
        <div className={settingsStyles.settingContent}>
          {selected && (
            <Link
              className={settingsStyles.settingsBack}
              href="/demo?view=settings"
            >
              <ChevronLeft size={18} aria-hidden /> {t("demoSettings")}
            </Link>
          )}
          {!selected && (
            <section className={settingsStyles.preferences}>
              <h2>{t("demoSettingsAccount")}</h2>
              {person && (
                <div className={settingsStyles.accountIdentity}>
                  <ArtPortrait
                    name={person}
                    image={profile?.avatarImage}
                    synthetic={profile?.synthetic}
                    size="lg"
                  />
                  <div>
                    <strong>{person}</strong>
                    {visibility && <p>{visibility}</p>}
                  </div>
                </div>
              )}
              <div className={settingsStyles.actions}>
                <Link
                  className={styles.secondary}
                  href={profile ? "/demo?view=me" : "/demo?view=profile"}
                >
                  {t(
                    profile
                      ? "prototypeNavProfile"
                      : "demoWorkspaceStartProfile",
                  )}
                </Link>
              </div>
            </section>
          )}
          {selected === "appearance" && (
            <PreferenceFields section="appearance" />
          )}
          {selected === "companion" && <PreferenceFields section="companion" />}
          {selected === "notifications" && <DemoNoticePreferences />}
          {selected === "messages" && <DemoMessageSettings />}
          {selected === "language" && (
            <section className={settingsStyles.preferences}>
              <h2>{t("languageLabel")}</h2>
              <LanguageSwitcher />
            </section>
          )}
          {selected === "security" && (
            <section className={settingsStyles.preferences}>
              <h2>{copy.security}</h2>
              <p>{person}</p>
              <div className={settingsStyles.actions}>
                <Link
                  className={styles.secondary}
                  href="/forgot-password?entry=demo"
                >
                  {t("authForgotTitle")}
                </Link>
              </div>
            </section>
          )}
          {selected === "privacy" && (
            <section className={settingsStyles.preferences}>
              <h2>{t("demoSettingsPrivacy")}</h2>
              {visibility && <p>{visibility}</p>}
              <div className={settingsStyles.actions}>
                <Link href="/demo?view=profile" className={styles.secondary}>
                  {t(
                    profile
                      ? "demoSettingsSetVisibility"
                      : "demoWorkspaceStartProfile",
                  )}
                </Link>
                <Link href="/privacy" className={styles.textAction}>
                  {t("prototypePrivacy")}
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
