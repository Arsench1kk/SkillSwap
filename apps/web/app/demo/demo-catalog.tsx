"use client";

import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Compass,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoMatchResult } from "@/src/contracts/demo-match";
import {
  demoDisciplines,
  type DemoDiscipline,
  type DemoProfileInput,
  type DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import { useLanguage } from "@/src/i18n/provider";
import { DisciplineIcon } from "./demo-art";
import { discoveryCopy, disciplineNames } from "./demo-discovery-copy";
import {
  CatalogPerson,
  CatalogPublicProfile,
  ProfileBookmark,
  ViewProfileLink,
} from "./demo-discovery-profile";
import styles from "./demo-discovery.module.css";
import { cities, days, languages } from "./demo-profile-labels";

type Filters = {
  q: string;
  city: DemoProfileInput["city"] | "";
  language: DemoProfileInput["languages"][number] | "";
  side: "" | "teach" | "learn";
  saved: boolean;
  mutual: boolean;
  day: string;
  category: DemoDiscipline | "";
  sort: "name" | "reviews";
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
  return "/demo?" + query;
}

function bookmarkScroll(href: string) {
  try {
    sessionStorage.setItem(
      "skillswap:explore-scroll",
      JSON.stringify({ href, y: window.scrollY }),
    );
  } catch {
    // Search URL and the browser's own history still work without storage.
  }
}

function restoreScroll(href: string) {
  try {
    const position = JSON.parse(
      sessionStorage.getItem("skillswap:explore-scroll") ?? "null",
    ) as { href: string; y: number } | null;
    if (position?.href === href) {
      sessionStorage.removeItem("skillswap:explore-scroll");
      window.scrollTo({ top: position.y, behavior: "instant" });
    }
  } catch {
    // Storage may be blocked.
  }
}

type SearchResult = {
  filters: Filters;
  signedIn: boolean;
  profiles: DemoPublicProfile[] | null;
};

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
  const { language, translate: t } = useLanguage();
  const copy = discoveryCopy[language];
  const names = disciplineNames[language];
  const query = useSearchParams();
  const [draft, setDraft] = useState<Filters>(() => ({
    q: (query.get("q") ?? "").trim().slice(0, 100),
    city: cities.find(([city]) => city === query.get("city"))?.[0] ?? "",
    language:
      languages.find(([value]) => value === query.get("language"))?.[0] ?? "",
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
      demoDisciplines.find((category) => category === query.get("category")) ??
      "",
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
  const searchHref = exploreHref(filters);
  const profiles =
    response?.filters === filters && response.signedIn === signedIn
      ? response.profiles
      : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const params = profileId
      ? new URLSearchParams({ profile: profileId })
      : new URL(searchHref, window.location.origin).searchParams;
    params.delete("view");

    async function load() {
      try {
        const query = params.toString();
        const result = await fetch(
          query ? "/api/demo/catalog?" + query : "/api/demo/catalog",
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
  }, [filters, signedIn, profileId, searchHref]);

  const renderedCatalog = !profileId && Array.isArray(profiles);
  useEffect(() => {
    if (!renderedCatalog) return;
    const frame = requestAnimationFrame(() => restoreScroll(searchHref));
    return () => cancelAnimationFrame(frame);
  }, [renderedCatalog, searchHref]);

  function applyFilters(next: Filters) {
    setSaveError(false);
    setDraft(next);
    setFilters(next);
    const href = exploreHref(next);
    if (window.location.pathname + window.location.search !== href)
      window.history.pushState(null, "", href);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilters({ ...draft, q: draft.q.trim() });
  }

  function clear() {
    applyFilters({ ...emptyFilters });
  }

  // Applied filters stay visible even when the filter panel is closed.
  const labelOf = <T extends string>(
    list: readonly (readonly [T, Parameters<typeof t>[0]])[],
    value: string,
  ) => {
    const entry = list.find(([key]) => key === value);
    return entry ? t(entry[1]) : value;
  };
  const activeFilters: [keyof Filters, string][] = [];
  if (filters.q) activeFilters.push(["q", `“${filters.q}”`]);
  if (filters.category)
    activeFilters.push(["category", names[filters.category]]);
  if (filters.side)
    activeFilters.push([
      "side",
      filters.side === "teach" ? copy.teaches : copy.goals,
    ]);
  if (filters.city) activeFilters.push(["city", labelOf(cities, filters.city)]);
  if (filters.language)
    activeFilters.push(["language", labelOf(languages, filters.language)]);
  if (filters.day) activeFilters.push(["day", labelOf(days, filters.day)]);
  if (filters.saved) activeFilters.push(["saved", copy.saved]);
  if (filters.mutual)
    activeFilters.push(["mutual", t("demoCatalogMutualOnly")]);
  if (filters.sort === "reviews")
    activeFilters.push(["sort", t("demoCatalogReviewCountOrder")]);

  function removeFilter(key: keyof Filters) {
    applyFilters(Object.assign({}, filters, { [key]: emptyFilters[key] }));
  }

  async function toggleSaved(profile: DemoPublicProfile) {
    if (!signedIn || mutationInFlight.current) return;
    const saved = !profile.saved;
    mutationInFlight.current = true;
    setSaving(profile.id);
    setSaveError(false);
    try {
      const result = await fetch(
        "/api/demo/catalog/" + encodeURIComponent(profile.id) + "/save",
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

  function bookmark(profile: DemoPublicProfile) {
    if (!signedIn || !profile.canSave) return undefined;
    return (
      <ProfileBookmark
        profile={profile}
        disabled={saving !== null}
        pending={saving === profile.id}
        onToggle={() => void toggleSaved(profile)}
      />
    );
  }

  const returnPath = matchId ? query.get("return") : null;
  const matchReturn = returnPath?.startsWith("/demo?")
    ? new URLSearchParams(returnPath.slice(6))
    : null;
  const resuming =
    matchReturn?.get("view") === "match" && matchReturn.get("resume") === "1";
  const matchQuery = resuming
    ? (matchReturn.get("q") ?? "")
    : matchedSkill || filters.q;
  const matchHref =
    "/demo?" +
    new URLSearchParams({
      view: "match",
      ...(resuming && { resume: "1" }),
      ...(matchQuery && { q: matchQuery.slice(0, 100) }),
    });

  return (
    <section className={styles.screen} aria-labelledby="demo-catalog-title">
      {profileId ? (
        <div className={styles.backRow}>
          <Link
            className={styles.control}
            href={matchId ? matchHref : searchHref}
            scroll={Boolean(matchId)}
          >
            <ArrowLeft size={20} aria-hidden="true" />
            {matchId ? copy.matchBack : t("demoCatalogBack")}
          </Link>
          {!profiles?.length && (
            <h1 id="demo-catalog-title">{t("demoProfilePartnerTitle")}</h1>
          )}
        </div>
      ) : (
        <header className={styles.intro}>
          <div>
            <h1 id="demo-catalog-title">{t("demoWorkspaceExplore")}</h1>
            <p>{t("demoCatalogIntro")}</p>
          </div>
          {signedIn && (
            <Link
              className={styles.aiEntry}
              href={matchHref}
              aria-labelledby="demo-explore-ai-title"
              aria-describedby="demo-explore-ai-description"
            >
              <Image src="/pearl/koi-a.svg" width={38} height={38} alt="" />
              <span>
                <strong id="demo-explore-ai-title">
                  {t("demoMatchTitle")}
                </strong>
                <small id="demo-explore-ai-description">{copy.ai}</small>
              </span>
              <ArrowRight aria-hidden="true" size={19} />
            </Link>
          )}
        </header>
      )}

      {!profileId && (
        <form className={styles.search} role="search" onSubmit={search}>
          <fieldset className={styles.searchFields} disabled={saving !== null}>
            <div className={styles.searchBar}>
              <label className={styles.searchInput}>
                <span className={styles.visuallyHidden}>
                  {t("mentorDiscoverySearchLabel")}
                </span>
                <Search size={20} aria-hidden="true" />
                <input
                  type="search"
                  value={draft.q}
                  maxLength={100}
                  placeholder={copy.searchPlaceholder}
                  onChange={(event) =>
                    setDraft({ ...draft, q: event.target.value })
                  }
                />
              </label>
              <button type="submit" className={styles.primary}>
                {t("demoCatalogSearch")}
              </button>
              <button
                type="button"
                className={styles.control}
                aria-expanded={showFilters}
                aria-controls="demo-catalog-filters"
                onClick={() => setShowFilters((shown) => !shown)}
              >
                <SlidersHorizontal size={18} aria-hidden="true" />{" "}
                {t("demoCatalogFilters")}
              </button>
              {signedIn && (
                <button
                  type="button"
                  className={styles.control}
                  aria-pressed={filters.saved}
                  onClick={() =>
                    applyFilters({ ...draft, saved: !filters.saved })
                  }
                >
                  <Bookmark size={18} aria-hidden="true" /> {copy.saved}
                </button>
              )}
            </div>

            <div
              id="demo-catalog-filters"
              className={styles.filters}
              hidden={!showFilters}
            >
              <div className={styles.filterGrid}>
                <label>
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
                <label>
                  {t("demoProfileLanguages")}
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
                <label>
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
                    <option value="teach">{copy.teaches}</option>
                    <option value="learn">{copy.goals}</option>
                  </select>
                </label>
                <label>
                  {t("demoCatalogCategory")}
                  <select
                    value={draft.category}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        category: event.target.value as Filters["category"],
                      })
                    }
                  >
                    <option value="">{copy.all}</option>
                    {demoDisciplines.map((value) => (
                      <option key={value} value={value}>
                        {names[value]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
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
                <label>
                  {t("demoCatalogSort")}
                  <select
                    value={draft.sort}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        sort:
                          event.target.value === "reviews" ? "reviews" : "name",
                      })
                    }
                  >
                    <option value="name">{t("demoCatalogNameOrder")}</option>
                    <option value="reviews">
                      {t("demoCatalogReviewCountOrder")}
                    </option>
                  </select>
                </label>
              </div>
              <div className={styles.filterFooter}>
                {signedIn && (
                  <div className={styles.filterToggles}>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft.saved}
                        onChange={(event) =>
                          setDraft({ ...draft, saved: event.target.checked })
                        }
                      />
                      {t("demoCatalogSavedOnly")}
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft.mutual}
                        onChange={(event) =>
                          setDraft({ ...draft, mutual: event.target.checked })
                        }
                      />
                      {t("demoCatalogMutualOnly")}
                    </label>
                  </div>
                )}
                <div className={styles.filterActions}>
                  <button
                    type="button"
                    className={styles.textAction}
                    onClick={clear}
                  >
                    {copy.reset}
                  </button>
                  <button type="submit" className={styles.primary}>
                    {copy.apply}
                  </button>
                </div>
              </div>
            </div>

            <div
              className={styles.categories}
              role="group"
              aria-label={t("demoCatalogCategory")}
            >
              <button
                type="button"
                className={styles.category}
                aria-pressed={!filters.category}
                onClick={() => applyFilters({ ...draft, category: "" })}
              >
                {copy.all}
              </button>
              {demoDisciplines.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={styles.category}
                  aria-pressed={filters.category === value}
                  onClick={() => applyFilters({ ...draft, category: value })}
                >
                  <DisciplineIcon category={value} size={17} /> {names[value]}
                </button>
              ))}
            </div>
          </fieldset>
        </form>
      )}

      {!profileId && (activeFilters.length > 0 || !!profiles?.length) && (
        <div className={styles.activeBar}>
          {!!profiles?.length && (
            <p className={styles.resultCount} role="status">
              {copy.resultCount.replace("{count}", String(profiles.length))}
            </p>
          )}
          {activeFilters.length > 0 && (
            <ul
              className={styles.activeFilters}
              aria-label={copy.activeFilters}
            >
              {activeFilters.map(([key, label]) => (
                <li key={key}>
                  <button
                    type="button"
                    className={`${styles.control} ${styles.activeChip}`}
                    disabled={saving !== null}
                    aria-label={`${copy.removeFilter}: ${label}`}
                    onClick={() => removeFilter(key)}
                  >
                    {label}
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
              {activeFilters.length > 1 && (
                <li>
                  <button
                    type="button"
                    className={styles.textAction}
                    disabled={saving !== null}
                    onClick={clear}
                  >
                    {copy.resetAll}
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {saveError && (
        <p className={styles.stateError} role="alert">
          {t("demoCatalogSaveError")}
        </p>
      )}

      {profiles === undefined && (
        <div className={styles.loading} role="status">
          <span className={styles.visuallyHidden}>{t("loading")}</span>
          <span aria-hidden="true" />
          {!profileId && <span aria-hidden="true" />}
        </div>
      )}
      {profiles === null && (
        <div className={styles.state}>
          <p role="alert">{t("demoCatalogError")}</p>
          <button
            type="button"
            className={styles.control}
            onClick={() => setFilters({ ...filters })}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {profiles?.length === 0 && (
        <div className={styles.state}>
          <Compass size={30} aria-hidden="true" />
          <p role="status">
            {t(
              profileId
                ? "demoProfilePartnerUnavailable"
                : filters.saved
                  ? "demoCatalogEmptySaved"
                  : "demoCatalogEmpty",
            )}
          </p>
          {!profileId && (
            <>
              <p>{copy.noResults}</p>
              <div className={styles.stateActions}>
                <button
                  type="button"
                  className={styles.control}
                  onClick={clear}
                >
                  {copy.reset}
                </button>
                {signedIn && filters.q && (
                  <Link
                    className={styles.control}
                    href={
                      "/demo?" +
                      new URLSearchParams({
                        view: "match",
                        q: filters.q.slice(0, 100),
                      })
                    }
                  >
                    {copy.askAi}
                    <ArrowRight aria-hidden="true" size={17} />
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {!!profiles?.length &&
        (profileId ? (
          <CatalogPublicProfile
            profile={profiles[0]}
            bookmark={bookmark(profiles[0])}
            offer={
              signedIn && profiles[0].bookable && profiles[0].canSave ? (
                <ProposalAction
                  profile={profiles[0]}
                  matchId={matchId}
                  matchedSkill={matchedSkill}
                />
              ) : undefined
            }
            canReport={signedIn && profiles[0].canSave}
          />
        ) : (
          <section aria-label={copy.listTitle}>
            <ul className={styles.catalogGrid}>
              {profiles.map((profile) => (
                <li key={profile.id}>
                  <CatalogPerson
                    profile={profile}
                    bookmark={bookmark(profile)}
                    offer={
                      signedIn && profile.bookable && profile.canSave ? (
                        <ProposalAction profile={profile} />
                      ) : undefined
                    }
                    profileLink={
                      <ViewProfileLink
                        href={exploreHref(filters, profile.id)}
                        onClick={() => bookmarkScroll(searchHref)}
                      >
                        {t("demoWorkspaceProfile")}
                      </ViewProfileLink>
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
    </section>
  );
}

function ProposalAction({
  profile,
  matchId,
  matchedSkill,
}: {
  profile: DemoPublicProfile;
  matchId?: string;
  matchedSkill?: string;
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const copy = discoveryCopy[language];
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);
  const skill =
    (matchId && matchedSkill) ||
    profile.compatibility?.learn[0] ||
    profile.teachSkills[0]?.name;
  if (!skill) return null;

  function offerHref(match: string) {
    return (
      "/demo?" +
      new URLSearchParams({ view: "offer", partner: profile.id, match, skill })
    );
  }

  async function propose(goal: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(false);
    try {
      const response = await fetch("/api/demo/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal,
          skill: goal,
          partner: profile.id,
          mode: "local",
          locale: language,
        }),
      });
      if (!response.ok) throw new Error();
      const result = (await response.json()) as DemoMatchResult;
      if (
        !result.candidates.some(
          (candidate) => candidate.id === profile.id && candidate.bookable,
        )
      )
        throw new Error();
      router.push(offerHref(result.id));
    } catch {
      setError(true);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className={styles.proposal}>
      {matchId && matchedSkill ? (
        <Link className={styles.primary} href={offerHref(matchId)}>
          {copy.offer}
          <ArrowRight aria-hidden="true" size={17} />
        </Link>
      ) : (
        <button
          type="button"
          className={styles.primary}
          disabled={pending}
          onClick={() => void propose(skill)}
        >
          {pending ? copy.offering : copy.offer}
          <ArrowRight aria-hidden="true" size={17} />
        </button>
      )}
      {error && <p role="alert">{copy.offerError}</p>}
    </div>
  );
}
