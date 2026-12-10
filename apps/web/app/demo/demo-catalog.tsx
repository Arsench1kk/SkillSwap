"use client";

import {
  BadgeCheck,
  CalendarDays,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { MessageKey } from "@/messages/en";
import type {
  DemoProfileInput,
  DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import { useTranslations } from "@/src/i18n/provider";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-profiles.module.css";
import { DemoAvatar } from "./demo-person";
import { DemoTrustForm } from "./demo-trust";
import { cities, days, languages, levels } from "./demo-profile-labels";

type City = DemoProfileInput["city"];
type Language = DemoProfileInput["languages"][number];
type Filters = {
  q: string;
  city: City | "";
  language: Language | "";
  side: "" | "teach" | "learn";
  saved: boolean;
  mutual: boolean;
  day: string;
  category: string;
  sort: string;
};

const emptyFilters: Filters = {
  q: "",
  city: "",
  language: "",
  side: "",
  saved: false,
  mutual: false,
  day: "",
  category: "",
  sort: "name",
};

function exploreHref(filters: Filters, profile?: string) {
  const query = new URLSearchParams({ view: "explore" });
  if (profile) query.set("profile", profile);
  for (const [key, value] of Object.entries(filters)) {
    if (value && !(key === "sort" && value === "name"))
      query.set(key, value === true ? "1" : value);
  }
  return `/demo?${query}`;
}

type SearchResult = {
  filters: Filters;
  signedIn: boolean;
  profiles: DemoPublicProfile[] | null;
};

const categories = [
  ["", "prototypeFilterAll"],
  ["design", "prototypeFilterDesign"],
  ["data", "prototypeFilterData"],
  ["programming", "prototypeFilterCode"],
  ["languages", "demoProfileLanguages"],
] as const;
const cityLabels = Object.fromEntries<MessageKey>(cities);
const dayLabels = Object.fromEntries<MessageKey>(days);
const languageLabels = Object.fromEntries<MessageKey>(languages);
const levelLabels = Object.fromEntries<MessageKey>(levels);

export function DemoCatalog({
  signedIn,
  profileId = "",
  matchId = "",
  matchedSkill = "",
}: {
  signedIn: boolean;
  profileId?: string;
  matchId?: string;
  matchedSkill?: string;
}) {
  const t = useTranslations();
  const query = useSearchParams();
  const [draft, setDraft] = useState<Filters>(() => ({
    q: (query.get("q") ?? "").trim().slice(0, 100),
    city: cities.find(([city]) => city === query.get("city"))?.[0] ?? "",
    language:
      languages.find(([language]) => language === query.get("language"))?.[0] ??
      "",
    side:
      query.get("side") === "teach"
        ? "teach"
        : query.get("side") === "learn"
          ? "learn"
          : "",
    saved: signedIn && query.get("saved") === "1",
    mutual: signedIn && query.get("mutual") === "1",
    day: days.find(([day]) => day === query.get("day"))?.[0] ?? "",
    category:
      categories.find(
        ([category]) => category === query.get("category"),
      )?.[0] ?? (query.get("category") === "other" ? "other" : ""),
    sort: query.get("sort") === "reviews" ? "reviews" : "name",
  }));
  const [filters, setFilters] = useState(draft);
  const [response, setResponse] = useState<SearchResult>();
  const [showFilters, setShowFilters] = useState(() =>
    Boolean(
      draft.city ||
      draft.language ||
      draft.side ||
      draft.saved ||
      draft.mutual ||
      draft.day ||
      draft.sort === "reviews",
    ),
  );
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const mutationInFlight = useRef(false);

  const profiles =
    response?.filters === filters && response.signedIn === signedIn
      ? response.profiles
      : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const params = profileId
      ? new URLSearchParams({ profile: profileId })
      : new URL(exploreHref(filters), window.location.origin).searchParams;
    params.delete("view");

    async function load() {
      try {
        const query = params.toString();
        const result = await fetch(
          query ? `/api/demo/catalog?${query}` : "/api/demo/catalog",
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!result.ok) throw new Error();
        const { profiles } = (await result.json()) as {
          profiles: DemoPublicProfile[];
        };
        if (!controller.signal.aborted)
          setResponse({ filters, signedIn, profiles });
      } catch {
        if (!controller.signal.aborted)
          setResponse({ filters, signedIn, profiles: null });
      }
    }
    void load();
    return () => controller.abort();
  }, [filters, signedIn, profileId]);

  function applyFilters(next: Filters) {
    setSaveError(false);
    setDraft(next);
    setFilters(next);
    const href = exploreHref(next);
    if (`${window.location.pathname}${window.location.search}` !== href)
      window.history.pushState(null, "", href);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilters({ ...draft, q: draft.q.trim() });
  }

  function clear() {
    applyFilters({ ...emptyFilters });
  }

  async function toggleSaved(profile: DemoPublicProfile) {
    if (!signedIn || mutationInFlight.current) return;
    const saved = !profile.saved;
    mutationInFlight.current = true;
    setSaving(profile.id);
    setSaveError(false);
    try {
      const result = await fetch(
        `/api/demo/catalog/${encodeURIComponent(profile.id)}/save`,
        {
          method: saved ? "PUT" : "DELETE",
        },
      );
      if (!result.ok) throw new Error();
      setResponse((current) => {
        if (!current?.profiles || current.filters !== filters) return current;
        const profiles =
          filters.saved && !saved
            ? current.profiles.filter((item) => item.id !== profile.id)
            : current.profiles.map((item) =>
                item.id === profile.id ? { ...item, saved } : item,
              );
        return { ...current, profiles };
      });
    } catch {
      setSaveError(true);
    } finally {
      mutationInFlight.current = false;
      setSaving(null);
    }
  }

  return (
    <section className={styles.screen} aria-labelledby="demo-catalog-title">
      <header className={workspace.lead}>
        {profileId && (
          <Link className={workspace.secondary} href={exploreHref(filters)}>
            {t("demoCatalogBack")}
          </Link>
        )}
        <h1 id="demo-catalog-title">
          {profileId
            ? (profiles?.[0]?.displayName ?? t("demoProfilePartnerTitle"))
            : t("demoWorkspaceExplore")}
        </h1>
        {!profileId && (
          <div className={styles.catalogIntro}>
            <p>{t("demoCatalogIntro")}</p>
            {signedIn && (
              <Link
                className={workspace.secondary}
                href={`/demo?${new URLSearchParams({ view: "match", ...(filters.q && { q: filters.q }) })}`}
              >
                <Search size={18} aria-hidden="true" /> {t("demoMatchTitle")}
              </Link>
            )}
          </div>
        )}
      </header>

      <form
        className={`${workspace.panel} ${styles.catalogSearch}`}
        hidden={Boolean(profileId)}
        role="search"
        onSubmit={search}
      >
        <fieldset className={styles.fields} disabled={saving !== null}>
          <div className={styles.searchLine}>
            <label className={styles.field}>
              {t("mentorDiscoverySearchLabel")}
              <input
                type="search"
                value={draft.q}
                maxLength={100}
                onChange={(event) =>
                  setDraft({ ...draft, q: event.target.value })
                }
              />
            </label>
            <button className={workspace.primary} type="submit">
              {t("demoCatalogSearch")}
            </button>
            <button
              className={workspace.secondary}
              type="button"
              aria-controls="course-search-filters"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
            >
              <SlidersHorizontal size={18} aria-hidden="true" />{" "}
              {t("demoCatalogFilters")}
            </button>
          </div>
          <div
            className={styles.categoryRail}
            aria-label={t("demoCatalogCategory")}
            role="group"
          >
            {categories.map(([category, key]) => (
              <button
                key={category}
                type="button"
                aria-pressed={filters.category === category}
                onClick={() => {
                  const next = { ...draft, category, q: draft.q.trim() };
                  applyFilters(next);
                }}
              >
                {t(key)}
              </button>
            ))}
            <button type="button" onClick={clear}>
              {t("prototypeClearFilters")}
            </button>
          </div>
          <div
            className={styles.filterDisclosure}
            id="course-search-filters"
            hidden={!showFilters}
          >
            <div className={styles.filterGrid}>
              <label className={styles.field}>
                {t("mentorProfileCity")}
                <select
                  value={draft.city}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      city: event.target.value as Filters["city"],
                    })
                  }
                >
                  <option value="">{t("mentorDiscoveryAllCities")}</option>
                  {cities.map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                {t("languageLabel")}
                <select
                  value={draft.language}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      language: event.target.value as Filters["language"],
                    })
                  }
                >
                  <option value="">{t("demoCatalogAllLanguages")}</option>
                  {languages.map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                {t("demoCatalogSkillDirection")}
                <select
                  value={draft.side}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      side: event.target.value as Filters["side"],
                    })
                  }
                >
                  <option value="">{t("demoCatalogAnyDirection")}</option>
                  <option value="teach">{t("demoLandingTeaches")}</option>
                  <option value="learn">{t("demoLandingLearns")}</option>
                </select>
              </label>
              <label className={styles.field}>
                {t("demoCatalogCategory")}
                <select
                  value={draft.category}
                  onChange={(event) =>
                    setDraft({ ...draft, category: event.target.value })
                  }
                >
                  <option value="">{t("demoAnalyticsAll")}</option>
                  <option value="design">{t("prototypeFilterDesign")}</option>
                  <option value="data">{t("prototypeFilterData")}</option>
                  <option value="programming">
                    {t("prototypeFilterCode")}
                  </option>
                  <option value="languages">{t("demoProfileLanguages")}</option>
                  <option value="other">{t("demoAnalyticsOther")}</option>
                </select>
              </label>
              <label className={styles.field}>
                {t("demoCatalogDay")}
                <select
                  value={draft.day}
                  onChange={(event) =>
                    setDraft({ ...draft, day: event.target.value })
                  }
                >
                  <option value="">{t("demoCatalogAnyDay")}</option>
                  {days.map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                {t("demoCatalogSort")}
                <select
                  value={draft.sort}
                  onChange={(event) =>
                    setDraft({ ...draft, sort: event.target.value })
                  }
                >
                  <option value="name">{t("demoCatalogNameOrder")}</option>
                  <option value="reviews">
                    {t("demoCatalogReviewCountOrder")}
                  </option>
                </select>
              </label>
            </div>
            {signedIn && (
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={draft.saved}
                  onChange={(event) =>
                    setDraft({ ...draft, saved: event.target.checked })
                  }
                />
                {t("demoCatalogSavedOnly")}
              </label>
            )}
            {signedIn && (
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={draft.mutual}
                  onChange={(event) =>
                    setDraft({ ...draft, mutual: event.target.checked })
                  }
                />
                {t("demoCatalogMutualOnly")}
              </label>
            )}
          </div>
        </fieldset>
      </form>

      {saveError && (
        <p className={styles.error} role="alert">
          {t("demoCatalogSaveError")}
        </p>
      )}

      {profiles === undefined && (
        <div className={workspace.panel} role="status">
          <p>{t("loading")}</p>
        </div>
      )}
      {profiles === null && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoCatalogError")}</p>
          <button
            type="button"
            className={workspace.secondary}
            onClick={() => setFilters({ ...filters })}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {profiles?.length === 0 && (
        <div className={workspace.panel} role="status">
          <p>
            {t(
              profileId
                ? "demoProfilePartnerUnavailable"
                : signedIn && filters.saved
                  ? "demoCatalogEmptySaved"
                  : "demoCatalogEmpty",
            )}
          </p>
        </div>
      )}
      {Boolean(profiles?.length) && (
        <ul className={styles.peopleList}>
          {profiles?.map((profile) => (
            <li
              key={profile.id}
              className={`${workspace.panel} ${profileId ? styles.publicProfile : styles.personRow}`}
            >
              <ProfileCard
                profile={profile}
                signedIn={signedIn}
                expanded={Boolean(profileId)}
                disableSave={saving !== null}
                saving={saving === profile.id}
                onToggleSaved={() => void toggleSaved(profile)}
              />
              {!profileId && (
                <Link
                  className={workspace.secondary}
                  href={exploreHref(filters, profile.id)}
                >
                  {t("demoWorkspaceProfile")}
                </Link>
              )}
              {profileId &&
                profile.bookable &&
                profile.canSave &&
                signedIn &&
                !matchId && (
                  <Link
                    className={workspace.primary}
                    href={`/demo?${new URLSearchParams({ view: "match", q: profile.teachSkills[0]?.name ?? "" })}`}
                  >
                    {t("demoCatalogMatchSkill")}
                  </Link>
                )}
              {profileId &&
                signedIn &&
                profile.bookable &&
                matchId &&
                matchedSkill && (
                  <Link
                    className={workspace.primary}
                    href={`/demo?${new URLSearchParams({
                      view: "offer",
                      partner: profile.id,
                      match: matchId,
                      skill: matchedSkill,
                    })}`}
                  >
                    {t("demoProfilePartnerOffer")}
                  </Link>
                )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ProfileCard({
  profile,
  signedIn,
  expanded,
  disableSave,
  saving,
  onToggleSaved,
}: {
  profile: DemoPublicProfile;
  signedIn: boolean;
  expanded: boolean;
  disableSave: boolean;
  saving: boolean;
  onToggleSaved: () => void;
}) {
  const t = useTranslations();

  return (
    <>
      <header className={workspace.profileHead}>
        <DemoAvatar
          name={profile.displayName}
          synthetic={profile.synthetic && profile.bookable}
        />
        <div className={styles.profileHeading}>
          {!expanded && <h2>{profile.displayName}</h2>}
          <p className={styles.hint}>{t(cityLabels[profile.city])}</p>
          <p className={styles.hint}>
            {t(
              profile.synthetic
                ? profile.bookable
                  ? "demoCatalogRehearsalPartner"
                  : "demoCatalogBrowseOnly"
                : profile.reputation
                  ? "demoProfileReputation"
                  : "demoCatalogUnreviewed",
            )}
          </p>
          {Boolean(profile.verifiedSkills?.length) && (
            <p className={workspace.verified}>
              <BadgeCheck size={17} aria-hidden="true" />{" "}
              {t("demoTrustVerified")} · {profile.verifiedSkills?.join(", ")}
            </p>
          )}
        </div>
      </header>
      <dl className={`${workspace.commitments} ${styles.personSkills}`}>
        <div>
          <dt>{t("demoLandingTeaches")}</dt>
          <dd>{profile.teachSkills.map(({ name }) => name).join(", ")}</dd>
        </div>
        <div>
          <dt>{t("demoLandingLearns")}</dt>
          <dd>{profile.learnSkills.map(({ name }) => name).join(", ")}</dd>
        </div>
      </dl>
      {!expanded && profile.reputation && (
        <p className={styles.hint}>
          {t("demoFeedbackUseful")} {profile.reputation.usefulness}/5 ·{" "}
          {t("demoProfileReviewCount")} {profile.reputation.count}
        </p>
      )}
      {!expanded && profile.availability.length > 0 && (
        <p className={styles.availability}>
          <CalendarDays size={18} aria-hidden="true" />
          {profile.availability
            .map(
              ({ day, start, end }) => `${t(dayLabels[day])} ${start}–${end}`,
            )
            .join(" · ")}
        </p>
      )}
      {expanded && (
        <section
          className={styles.publicProfileDetails}
          aria-label={t("demoCatalogAbout")}
        >
          {profile.bio && <p>{profile.bio}</p>}
          <dl className={styles.facts}>
            {profile.university && (
              <div>
                <dt>{t("demoProfileUniversityLabel")}</dt>
                <dd>{profile.university}</dd>
              </div>
            )}
            {profile.reputation && (
              <div>
                <dt>{t("demoProfileReputation")}</dt>
                <dd>
                  {t("demoFeedbackUseful")} {profile.reputation.usefulness}/5 ·{" "}
                  {t("demoFeedbackTrust")} {profile.reputation.trust}/5 ·{" "}
                  {t("demoProfileReviewCount")} {profile.reputation.count}
                </dd>
              </div>
            )}
            <div>
              <dt>{t("demoProfileLanguages")}</dt>
              <dd>
                {profile.languages
                  .map((language) => t(languageLabels[language]))
                  .join(", ")}
              </dd>
            </div>
            {(
              [
                ["demoLandingTeaches", profile.teachSkills],
                ["demoLandingLearns", profile.learnSkills],
              ] as const
            ).map(([label, skills]) => (
              <div key={label}>
                <dt>{t(label)}</dt>
                <dd>
                  <ul>
                    {skills.map(({ name, level }) => (
                      <li key={name}>
                        {name} · {t(levelLabels[level])}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
            <div>
              <dt>{t("demoProfileAvailability")}</dt>
              <dd>
                <ul>
                  {profile.availability.map(({ day, start, end }) => (
                    <li key={`${day}-${start}-${end}`}>
                      {t(dayLabels[day])} · {start}–{end}
                    </li>
                  ))}
                </ul>
                <p className={styles.hint}>{t("demoProfileTimeZone")}</p>
              </dd>
            </div>
          </dl>
        </section>
      )}
      {expanded && signedIn && profile.canSave && (
        <DemoTrustForm profileId={profile.id} />
      )}
      {signedIn && profile.canSave && (
        <button
          type="button"
          className={workspace.secondary}
          aria-pressed={profile.saved}
          aria-label={`${t("demoCatalogSave")} · ${profile.displayName}`}
          aria-busy={saving}
          disabled={disableSave}
          onClick={onToggleSaved}
        >
          {t(
            saving
              ? "demoProfileSaving"
              : profile.saved
                ? "prototypeSaved"
                : "demoCatalogSave",
          )}
        </button>
      )}
    </>
  );
}
