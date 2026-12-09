"use client";

import { BadgeCheck, CalendarDays, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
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
  initialQuery = "",
  profileId = "",
  matchId = "",
  matchedSkill = "",
}: {
  signedIn: boolean;
  initialQuery?: string;
  profileId?: string;
  matchId?: string;
  matchedSkill?: string;
}) {
  const t = useTranslations();
  const [draft, setDraft] = useState(() => ({
    ...emptyFilters,
    q: initialQuery.trim().slice(0, 100),
  }));
  const [filters, setFilters] = useState(draft);
  const [response, setResponse] = useState<SearchResult>();
  const [showFilters, setShowFilters] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const mutationInFlight = useRef(false);

  const profiles =
    response?.filters === filters && response.signedIn === signedIn
      ? response.profiles
      : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (profileId) params.set("profile", profileId);
    if (filters.q) params.set("q", filters.q);
    if (filters.city) params.set("city", filters.city);
    if (filters.language) params.set("language", filters.language);
    if (filters.side) params.set("side", filters.side);
    if (signedIn && filters.saved) params.set("saved", "1");
    if (signedIn && filters.mutual) params.set("mutual", "1");
    if (filters.day) params.set("day", filters.day);
    if (filters.category) params.set("category", filters.category);
    if (filters.sort !== "name") params.set("sort", filters.sort);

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

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError(false);
    setFilters({ ...draft, q: draft.q.trim() });
  }

  function clear() {
    setSaveError(false);
    setDraft(emptyFilters);
    setFilters({ ...emptyFilters });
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
          <Link className={workspace.secondary} href="/demo?view=explore">
            {t("demoWorkspaceExplore")}
          </Link>
        )}
        <h1 id="demo-catalog-title">
          {profileId
            ? (profiles?.[0]?.displayName ?? t("demoProfilePartnerTitle"))
            : t("demoWorkspaceExplore")}
        </h1>
        {!profileId && <p>{t("demoCatalogIntro")}</p>}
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
                  setDraft(next);
                  setFilters(next);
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
              className={`${workspace.panel} ${styles.personRow}`}
            >
              <ProfileCard
                profile={profile}
                signedIn={signedIn}
                expanded={Boolean(profileId)}
                disableSave={saving !== null}
                saving={saving === profile.id}
                onToggleSaved={() => void toggleSaved(profile)}
              />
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
      <details
        className={`${workspace.profileDetails} ${styles.personDetails}`}
        open={expanded || undefined}
      >
        <summary>{t("demoWorkspaceProfile")}</summary>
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
      </details>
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
