"use client";

import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  CalendarDays,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { DemoPublicProfile } from "@/src/contracts/demo-profile";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import {
  ArtPortrait,
  DisciplineBanner,
  SkillChip,
  classifyDemoDiscipline,
} from "./demo-art";
import { discoveryCopy, disciplineNames } from "./demo-discovery-copy";
import { cities, days, languages, levels } from "./demo-profile-labels";
import { DemoTrustForm } from "./demo-trust";
import styles from "./demo-discovery.module.css";

const cityLabels = Object.fromEntries(cities);
const languageLabels = Object.fromEntries(languages);
const levelLabels = Object.fromEntries(levels);

function profileDiscipline(profile: DemoPublicProfile) {
  return classifyDemoDiscipline(profile.teachSkills[0]?.name ?? "");
}

export function ProfileBookmark({
  profile,
  disabled,
  pending,
  onToggle,
}: {
  profile: DemoPublicProfile;
  disabled: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations();
  return (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={t("demoCatalogSave") + " · " + profile.displayName}
      title={t(profile.saved ? "prototypeSaved" : "demoCatalogSave")}
      aria-pressed={profile.saved}
      aria-busy={pending}
      disabled={disabled}
      onClick={onToggle}
    >
      <Bookmark
        aria-hidden="true"
        size={21}
        fill={profile.saved ? "currentColor" : "none"}
      />
    </button>
  );
}

function RehearsalLabel({ profile }: { profile: DemoPublicProfile }) {
  const t = useTranslations();
  if (!profile.synthetic) return null;
  return (
    <span className={styles.sample}>
      {t(
        profile.bookable
          ? "demoCatalogRehearsalPartner"
          : "demoCatalogBrowseOnly",
      )}
    </span>
  );
}

function SkillGroups({
  profile,
  detailed = false,
}: {
  profile: DemoPublicProfile;
  detailed?: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const copy = discoveryCopy[language];
  const groups = [
    { label: copy.teaches, tone: "offer", items: profile.teachSkills },
    { label: copy.goals, tone: "learn", items: profile.learnSkills },
  ] as const;
  return (
    <dl className={detailed ? styles.profileSkills : styles.cardSkills}>
      {groups.map(({ label, tone, items }) => (
        <div key={tone}>
          <dt>{label}</dt>
          <dd>
            <ul>
              {items.map(({ name, level }) => (
                <li key={name}>
                  <SkillChip skill={name} tone={tone} />
                  {detailed && <span>{t(levelLabels[level])}</span>}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function MatchFit({
  profile,
  compact = false,
}: {
  profile: DemoPublicProfile;
  compact?: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const fit = profile.compatibility;
  if (!fit || !fit.learn.length || !fit.teach.length) return null;
  return (
    <div className={styles.fit} data-compact={compact || undefined}>
      {compact ? (
        <p>
          <ArrowLeftRight aria-hidden="true" size={16} /> {fit.learn[0]}{" "}
          <span aria-hidden="true">↔</span> {fit.teach[0]}
        </p>
      ) : (
        <>
          <h2>
            <ArrowLeftRight aria-hidden="true" size={20} />{" "}
            {discoveryCopy[language].exchange}
          </h2>
          <dl>
            <div>
              <dt>{t("demoSessionYouLearn")}</dt>
              <dd>{fit.learn.join(", ")}</dd>
            </div>
            <div>
              <dt>{t("demoSessionYouTeach")}</dt>
              <dd>{fit.teach.join(", ")}</dd>
            </div>
          </dl>
        </>
      )}
    </div>
  );
}

export function CatalogPerson({
  profile,
  bookmark,
  offer,
  profileLink,
}: {
  profile: DemoPublicProfile;
  bookmark?: ReactNode;
  offer?: ReactNode;
  profileLink: ReactNode;
}) {
  const { language, translate: t } = useLanguage();
  const discipline = profileDiscipline(profile);
  const firstWindow = days.flatMap(([day, label]) =>
    profile.availability
      .filter((window) => window.day === day)
      .map((window) => ({ ...window, label })),
  )[0];
  const format = new Intl.NumberFormat(intlLocale[language], {
    maximumFractionDigits: 1,
  });
  return (
    <article className={styles.card}>
      <div className={styles.cardBanner}>
        <DisciplineBanner category={profile.banner ?? discipline} />
        {bookmark && <div className={styles.bookmarkSlot}>{bookmark}</div>}
      </div>
      <div className={styles.cardBody}>
        <div className={styles.cardIdentity}>
          <ArtPortrait
            name={profile.displayName}
            synthetic={profile.synthetic}
            size="lg"
            className={styles.cardAvatar}
          />
          <div>
            <h2>{profile.displayName}</h2>
            <p>
              {disciplineNames[language][discipline]}{" "}
              <span aria-hidden="true">·</span> {t(cityLabels[profile.city])}
            </p>
          </div>
        </div>
        <RehearsalLabel profile={profile} />
        {profile.bio && <p className={styles.cardBio}>{profile.bio}</p>}
        <SkillGroups profile={profile} />
        <MatchFit profile={profile} compact />
        <div className={styles.cardSignals}>
          {firstWindow && (
            <span>
              <CalendarDays size={17} aria-hidden="true" />{" "}
              {t(firstWindow.label)}{" "}
              <span>
                {firstWindow.start}–{firstWindow.end}
              </span>
            </span>
          )}
          {profile.reputation && (
            <span>
              <Star size={17} aria-hidden="true" />{" "}
              {format.format(profile.reputation.usefulness)}/5{" "}
              <span>
                · {t("demoProfileReviewCount")} {profile.reputation.count}
              </span>
            </span>
          )}
        </div>
        <footer className={styles.cardActions}>
          {offer}
          {profileLink}
        </footer>
      </div>
    </article>
  );
}

function ProfileMenu({ profileId }: { profileId: string }) {
  const { language } = useLanguage();
  const summary = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (
        menu.current?.open &&
        event.target instanceof Node &&
        !menu.current.contains(event.target)
      )
        menu.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  return (
    <details
      ref={menu}
      className={styles.moreMenu}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.preventDefault();
        event.currentTarget.open = false;
        summary.current?.focus();
      }}
    >
      <summary
        ref={summary}
        className={styles.iconButton}
        aria-label={discoveryCopy[language].more}
      >
        <MoreHorizontal size={21} aria-hidden="true" />
      </summary>
      <div className={styles.moreContent}>
        <DemoTrustForm profileId={profileId} />
      </div>
    </details>
  );
}

function Availability({
  availability,
}: {
  availability: DemoPublicProfile["availability"];
}) {
  const { language, translate: t } = useLanguage();
  return (
    <section
      className={styles.profileSection}
      aria-labelledby="discovery-availability"
    >
      <h2 id="discovery-availability">
        <CalendarDays aria-hidden="true" size={19} />{" "}
        {t("demoProfileAvailability")}
      </h2>
      <p className={styles.meta}>{t("demoProfileTimeZone")}</p>
      {availability.length ? (
        <ol className={styles.schedule}>
          {days.map(([day, label]) => {
            const windows = availability
              .filter((item) => item.day === day)
              .sort((a, b) => a.start.localeCompare(b.start));
            return (
              <li key={day} data-available={Boolean(windows.length)}>
                <span>{t(label)}</span>
                <div className={styles.scheduleTrack} aria-hidden="true">
                  {windows.map(({ start, end }) => {
                    const [startHours, startMinutes] = start
                      .split(":")
                      .map(Number);
                    const [endHours, endMinutes] = end.split(":").map(Number);
                    return (
                      <span
                        key={start}
                        style={
                          {
                            "--window-start":
                              ((startHours * 60 + startMinutes) / 1440) * 100 +
                              "%",
                            "--window-length":
                              (((endHours - startHours) * 60 +
                                endMinutes -
                                startMinutes) /
                                1440) *
                                100 +
                              "%",
                          } as CSSProperties
                        }
                      />
                    );
                  })}
                </div>
                <span className={styles.scheduleHours}>
                  {windows
                    .map(({ start, end }) => start + "–" + end)
                    .join(" / ") || "—"}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={styles.meta}>{discoveryCopy[language].scheduleEmpty}</p>
      )}
    </section>
  );
}

function Reputation({ profile }: { profile: DemoPublicProfile }) {
  const { language, translate: t } = useLanguage();
  const copy = discoveryCopy[language];
  const format = new Intl.NumberFormat(intlLocale[language], {
    maximumFractionDigits: 1,
  });
  const metrics = profile.reputation
    ? [
        [
          t("demoFeedbackUseful"),
          format.format(profile.reputation.usefulness) + "/5",
        ],
        [
          t("demoFeedbackTrust"),
          format.format(profile.reputation.trust) + "/5",
        ],
        [t("demoProfileReviewCount"), format.format(profile.reputation.count)],
      ]
    : [];
  if (profile.completedExchanges !== undefined)
    metrics.push([copy.completed, format.format(profile.completedExchanges)]);

  return (
    <section
      className={styles.profileSection}
      aria-labelledby="discovery-reputation"
    >
      <h2 id="discovery-reputation">{t("demoProfileReputation")}</h2>
      {!profile.reputation && (
        <p className={styles.meta}>{copy.reviewsEmpty}</p>
      )}
      {metrics.length > 0 && (
        <dl className={styles.metrics}>
          {metrics.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!!profile.verifiedSkills?.length && (
        <div className={styles.verified}>
          <BadgeCheck size={20} aria-hidden="true" />
          <p>
            <strong>{copy.verified}</strong> {profile.verifiedSkills.join(", ")}
          </p>
        </div>
      )}
    </section>
  );
}

export function CatalogPublicProfile({
  profile,
  bookmark,
  offer,
  canReport,
}: {
  profile: DemoPublicProfile;
  bookmark?: ReactNode;
  offer?: ReactNode;
  canReport: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const copy = discoveryCopy[language];
  const discipline = profileDiscipline(profile);
  return (
    <article className={styles.profile}>
      <header className={styles.profileHero}>
        <div className={styles.profileBanner}>
          <DisciplineBanner category={profile.banner ?? discipline} />
        </div>
        <div className={styles.profileIdentity}>
          <ArtPortrait
            name={profile.displayName}
            synthetic={profile.synthetic}
            size="lg"
            className={styles.profileAvatar}
          />
          <div className={styles.byline}>
            <h1 id="demo-catalog-title">{profile.displayName}</h1>
            <p>{disciplineNames[language][discipline]}</p>
            <p className={styles.place}>
              <MapPin aria-hidden="true" size={16} />{" "}
              {t(cityLabels[profile.city])}
              {profile.university && " · " + profile.university}
            </p>
            <RehearsalLabel profile={profile} />
          </div>
          <div className={styles.profileActions}>
            {offer}
            <div className={styles.profileIcons}>
              {bookmark}
              {profile.messageExchangeId && (
                <Link
                  className={styles.iconButton}
                  href={
                    "/demo?" +
                    new URLSearchParams({
                      view: "messages",
                      exchange: profile.messageExchangeId,
                    })
                  }
                  aria-label={copy.message}
                  title={copy.message}
                >
                  <MessageCircle size={21} aria-hidden="true" />
                </Link>
              )}
              {canReport && <ProfileMenu profileId={profile.id} />}
            </div>
          </div>
        </div>
      </header>

      <MatchFit profile={profile} />
      <div className={styles.profileColumns}>
        <div>
          <section
            className={styles.profileSection}
            aria-label={t("demoCatalogAbout")}
          >
            <h2>{t("demoCatalogAbout")}</h2>
            <p>{profile.bio || copy.aboutEmpty}</p>
            <p className={styles.meta}>
              {t("demoProfileLanguages")} ·{" "}
              {profile.languages
                .map((language) => t(languageLabels[language]))
                .join(", ")}
            </p>
          </section>
          <section
            className={styles.profileSection}
            aria-labelledby="discovery-skills"
          >
            <h2 id="discovery-skills">{copy.skills}</h2>
            <SkillGroups profile={profile} detailed />
          </section>
          <section
            className={styles.profileSection}
            aria-labelledby="discovery-projects"
          >
            <h2 id="discovery-projects">{copy.portfolio}</h2>
            {profile.portfolio?.length ? (
              <ul className={styles.projects}>
                {profile.portfolio.map(({ title, url }, index) => (
                  <li key={url + ":" + index}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {title}
                      <ArrowUpRight aria-hidden="true" size={18} />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.meta}>{copy.portfolioEmpty}</p>
            )}
          </section>
        </div>
        <div>
          <Availability availability={profile.availability} />
          <Reputation profile={profile} />
        </div>
      </div>
    </article>
  );
}

export function ViewProfileLink({
  children,
  href,
  onClick,
}: {
  children: ReactNode;
  href: string;
  onClick: () => void;
}) {
  return (
    <Link className={styles.textAction} href={href} onClick={onClick}>
      {children}
      <ArrowRight aria-hidden="true" size={17} />
    </Link>
  );
}
