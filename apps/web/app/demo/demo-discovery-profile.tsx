"use client";

import Image from "next/image";
import { DemoMedal } from "./demo-medal";
import { medalsCopy } from "./demo-rewards";
import { medalIds } from "@/src/contracts/demo-achievements";
import { studioCopy } from "./profile-studio-copy";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  BookOpenCheck,
  CalendarDays,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PanelsTopLeft,
  Presentation,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import {
  profileSkillKey,
  type DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import {
  ArtPortrait,
  DisciplineBanner,
  OpenPages,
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

function hasMutualFit(profile: DemoPublicProfile) {
  return Boolean(
    profile.compatibility?.learn.length && profile.compatibility?.teach.length,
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
  const fit = hasMutualFit(profile) ? profile.compatibility : undefined;
  const groups = [
    {
      label: copy.teaches,
      tone: "offer",
      items: profile.teachSkills,
      matches: fit?.learn,
      direction: t("demoSessionYouLearn"),
      Arrow: ArrowDownLeft,
    },
    {
      label: copy.goals,
      tone: "learn",
      items: profile.learnSkills,
      matches: fit?.teach,
      direction: t("demoSessionYouTeach"),
      Arrow: ArrowUpRight,
    },
  ] as const;
  return (
    <dl className={detailed ? styles.profileSkills : styles.cardSkills}>
      {groups.map(({ label, tone, items, matches, direction, Arrow }) => {
        const matched = new Set(matches?.map(profileSkillKey));
        const ordered = [
          ...items.filter(({ name }) => matched.has(profileSkillKey(name))),
          ...items.filter(({ name }) => !matched.has(profileSkillKey(name))),
        ];
        return (
          <div key={tone} data-group={tone}>
            <dt>{label}</dt>
            <dd>
              <ul>
                {ordered.map(({ name, level }) => {
                  const isMatch = matched.has(profileSkillKey(name));
                  const verified =
                    detailed &&
                    tone === "offer" &&
                    profile.verifiedSkills?.includes(name);
                  return (
                    <li key={name} data-match={isMatch || undefined}>
                      <SkillChip skill={name} tone={tone} />
                      {detailed && (
                        <span className={styles.skillLevel}>
                          {t(levelLabels[level])}
                        </span>
                      )}
                      {verified && (
                        <span
                          className={styles.skillVerified}
                          title={copy.verified}
                        >
                          <BadgeCheck size={17} aria-hidden="true" />
                          <span className={styles.visuallyHidden}>
                            {copy.verified}
                          </span>
                        </span>
                      )}
                      {isMatch && (
                        <span
                          className={styles.skillDirection}
                          title={direction}
                        >
                          <Arrow size={16} aria-hidden="true" />
                          <span
                            className={
                              detailed ? undefined : styles.visuallyHidden
                            }
                          >
                            {direction}
                          </span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function MatchFit({ profile }: { profile: DemoPublicProfile }) {
  const { language } = useLanguage();
  const copy = discoveryCopy[language];
  return (
    <section className={styles.fit} aria-labelledby="discovery-fit">
      <OpenPages className={styles.fitPages}>
        <div className={styles.fitHead}>
          <h2 id="discovery-fit">
            <ArrowLeftRight aria-hidden="true" size={22} />
            {copy.exchange}
          </h2>
          <p>{copy.fitHint}</p>
        </div>
        <SkillGroups profile={profile} detailed />
      </OpenPages>
    </section>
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
        {profile.bannerUrl || profile.bannerTheme ? (
          <Image
            src={
              profile.bannerUrl ??
              (profile.bannerTheme === "trust"
                ? "/pearl/satin-pearl.webp"
                : "/pearl/koi-pond.webp")
            }
            alt=""
            fill
            sizes="100vw"
            style={{ objectFit: "cover" }}
            unoptimized
          />
        ) : (
          <DisciplineBanner category={profile.banner ?? discipline} />
        )}
        {bookmark && <div className={styles.bookmarkSlot}>{bookmark}</div>}
      </div>
      <div className={styles.cardBody}>
        <div className={styles.cardIdentity}>
          <ArtPortrait
            name={profile.displayName}
            image={profile.avatarUrl}
            synthetic={profile.synthetic}
            size="lg"
            className={styles.cardAvatar}
          />
          <div>
            <h2>{profile.displayName}</h2>
            <p>
              <MapPin size={15} aria-hidden="true" />
              {t(cityLabels[profile.city])}
            </p>
          </div>
        </div>
        <RehearsalLabel profile={profile} />
        {profile.bio && <p className={styles.cardBio}>{profile.bio}</p>}
        <div>
          {hasMutualFit(profile) && (
            <p className={styles.fitLabel}>
              <ArrowLeftRight size={17} aria-hidden="true" />
              {discoveryCopy[language].mutualFit}
            </p>
          )}
          <SkillGroups profile={profile} />
        </div>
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
    </section>
  );
}

const achievementMarks = [
  { key: "completedSwap", Icon: ArrowLeftRight },
  { key: "taughtSession", Icon: Presentation },
  { key: "firstLearningSession", Icon: BookOpenCheck },
] as const;

function Achievements({ profile }: { profile: DemoPublicProfile }) {
  const { language } = useLanguage();
  const copy = discoveryCopy[language];
  const earned = achievementMarks.filter(
    ({ key }) => profile.achievements?.[key],
  );

  return (
    <section
      className={styles.profileSection}
      aria-labelledby="discovery-achievements"
    >
      <h2 id="discovery-achievements">{copy.achievements}</h2>
      {earned.length ? (
        <ul className={styles.achievements}>
          {earned.map(({ key, Icon }) => (
            <li key={key} data-achievement={key}>
              <span aria-hidden="true">
                <Icon size={21} strokeWidth={1.7} />
              </span>
              {copy[key]}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.meta}>{copy.achievementsEmpty}</p>
      )}
    </section>
  );
}

function Projects({ profile }: { profile: DemoPublicProfile }) {
  const { language } = useLanguage();
  const copy = discoveryCopy[language];
  return (
    <section
      className={styles.profileSection}
      aria-labelledby="discovery-projects"
    >
      <h2 id="discovery-projects">{copy.portfolio}</h2>
      {profile.portfolio?.length ? (
        <ul className={styles.projects}>
          {profile.portfolio.map(
            ({ title, url, description, skill }, index) => (
              <li key={url + ":" + index}>
                <article className={styles.projectCard}>
                  <div className={styles.projectCover} aria-hidden="true">
                    <OpenPages className={styles.projectPages}>
                      <PanelsTopLeft size={28} strokeWidth={1.4} />
                    </OpenPages>
                  </div>
                  <div className={styles.projectInfo}>
                    <h3>{title}</h3>
                    {description && <p>{description}</p>}
                    {skill && <SkillChip skill={skill} tone="learn" />}
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={copy.openProject + " · " + title}
                    >
                      {copy.openProject}
                      <ArrowUpRight aria-hidden="true" size={17} />
                    </a>
                  </div>
                </article>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className={styles.meta}>{copy.portfolioEmpty}</p>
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
          {profile.bannerUrl || profile.bannerTheme ? (
            <Image
              src={
                profile.bannerUrl ??
                (profile.bannerTheme === "trust"
                  ? "/pearl/satin-pearl.webp"
                  : "/pearl/koi-pond.webp")
              }
              alt=""
              fill
              sizes="100vw"
              style={{ objectFit: "cover" }}
              unoptimized
            />
          ) : (
            <DisciplineBanner category={profile.banner ?? discipline} />
          )}
        </div>
        <div className={styles.profileIdentity}>
          <ArtPortrait
            name={profile.displayName}
            image={profile.avatarUrl}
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
              {((canReport && profile.bookable) ||
                profile.messageExchangeId) && (
                <Link
                  className={styles.iconButton}
                  href={
                    "/demo?" +
                    new URLSearchParams({
                      view: "messages",
                      partner: profile.id,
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

      {hasMutualFit(profile) && <MatchFit profile={profile} />}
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
          {!hasMutualFit(profile) && (
            <section
              className={styles.profileSection}
              aria-labelledby="discovery-skills"
            >
              <h2 id="discovery-skills">{copy.skills}</h2>
              <SkillGroups profile={profile} detailed />
            </section>
          )}
          <Projects profile={profile} />
          {Boolean(profile.medals?.length) && (
            <section className={styles.profileSection}>
              <h2>{studioCopy[language].showcase}</h2>
              <ul className={styles.achievements}>
                {profile.medals?.map(({ id }) => (
                  <li key={id}>
                    <DemoMedal id={id} size={56} />
                    <span>
                      {medalsCopy[language].names[medalIds.indexOf(id)]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div>
          <Availability availability={profile.availability} />
          <Achievements profile={profile} />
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
