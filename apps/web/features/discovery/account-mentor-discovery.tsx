"use client";

import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import styles from "@/app/prototype/prototype.module.css";
import type { MentorProfileCity } from "@/src/contracts/mentor-profile";
import { mentorCities } from "@/src/contracts/mentor-profile";
import { useTranslations } from "@/src/i18n/provider";
import type { PublishedMentorProfile } from "@/src/services/profile/published-mentor-profiles";
import discoveryStyles from "./account-mentor-discovery.module.css";

type Filters = { q: string; city: MentorProfileCity | "" };
type SearchQuery = Filters & { page: number };
type Page = { profiles: PublishedMentorProfile[]; hasMore: boolean };
type SearchResult = { search: SearchQuery; result: Page | null };

const emptyFilters: Filters = { q: "", city: "" };
const cityLabels = {
  almaty: "prototypeAlmaty",
  astana: "prototypeAstana",
} as const;
const maxPage = 1000;

export function AccountMentorDiscovery({
  onNewRequest,
}: {
  onNewRequest: () => void;
}) {
  const t = useTranslations();
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [search, setSearch] = useState<SearchQuery>({
    ...emptyFilters,
    page: 1,
  });
  const [response, setResponse] = useState<SearchResult | null>(null);
  const result = response?.search === search ? response.result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(search.page) });
    if (search.q) params.set("q", search.q);
    if (search.city) params.set("city", search.city);
    async function load() {
      try {
        const response = await fetch(`/api/account/mentors?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const result = (await response.json()) as Page;
        if (!controller.signal.aborted) setResponse({ search, result });
      } catch {
        if (!controller.signal.aborted) setResponse({ search, result: null });
      }
    }
    void load();
    return () => controller.abort();
  }, [search]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch({ ...filters, q: filters.q.trim(), page: 1 });
  }

  function clear() {
    setFilters(emptyFilters);
    setSearch({ ...emptyFilters, page: 1 });
  }

  const isFilteredPage = Boolean(search.q || search.city || search.page > 1);
  const canGoBack = search.page > 1 && result !== undefined;
  const canAdvance = Boolean(result?.hasMore && search.page < maxPage);

  return (
    <section aria-labelledby="mentor-discovery-title">
      <div className={styles.screenHeading}>
        <h1 id="mentor-discovery-title">{t("prototypeFindMentor")}</h1>
      </div>
      <form
        className={discoveryStyles.filters}
        role="search"
        aria-labelledby="mentor-discovery-title"
        onSubmit={submit}
      >
        <label className={styles.fieldLabel}>
          {t("mentorDiscoverySearchLabel")}
          <input
            type="search"
            value={filters.q}
            maxLength={100}
            onChange={(event) =>
              setFilters({ ...filters, q: event.currentTarget.value })
            }
          />
        </label>
        <label className={styles.fieldLabel}>
          {t("mentorProfileCity")}
          <select
            value={filters.city}
            onChange={(event) => {
              const value = event.currentTarget.value;
              const city = mentorCities.find((city) => city === value) ?? "";
              setFilters({ ...filters, city });
            }}
          >
            <option value="">{t("mentorDiscoveryAllCities")}</option>
            {mentorCities.map((city) => (
              <option key={city} value={city}>
                {t(cityLabels[city])}
              </option>
            ))}
          </select>
        </label>
        <button className={styles.primaryButton} type="submit">
          <Search aria-hidden="true" size={16} /> {t("prototypeShortcutSearch")}
        </button>
      </form>

      {result === undefined && (
        <p className={discoveryStyles.status} role="status">
          {t("loading")}
        </p>
      )}
      <div aria-busy={result === undefined}>
        {result === null && (
          <div className={styles.emptyState}>
            <p role="alert">{t("mentorDiscoveryError")}</p>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => setSearch({ ...search })}
            >
              {t("prototypeRetry")}
            </button>
          </div>
        )}
        {result?.profiles.length === 0 && (
          <div className={styles.emptyState}>
            <h2>
              {t(
                isFilteredPage
                  ? "mentorDiscoveryNoResults"
                  : "prototypeNoMentorsYet",
              )}
            </h2>
            {!isFilteredPage && <p>{t("prototypeNoMentorsYetText")}</p>}
            {isFilteredPage ? (
              <button
                className={styles.secondaryButton}
                type="button"
                onClick={clear}
              >
                {t("prototypeClearFilters")}
              </button>
            ) : (
              <button
                className={styles.primaryButton}
                type="button"
                onClick={onNewRequest}
              >
                {t("prototypeDescribeTask")}{" "}
                <ArrowRight aria-hidden="true" size={16} />
              </button>
            )}
          </div>
        )}
        {result && result.profiles.length > 0 && (
          <ul className={discoveryStyles.results} role="list">
            {result.profiles.map((profile) => (
              <li key={profile.publicId}>
                <h2>
                  <Link
                    className={discoveryStyles.profileLink}
                    href={`/mentor/profile/${profile.publicId}`}
                    prefetch={false}
                  >
                    {profile.displayName}{" "}
                    <ArrowRight aria-hidden="true" size={16} />
                  </Link>
                </h2>
                <p className={discoveryStyles.city}>
                  {t(cityLabels[profile.city])}
                </p>
                <dl className={styles.mentorSkills}>
                  <dt>{t("mentorProfileVerifiedSkills")}</dt>
                  <dd>
                    <ul>
                      {profile.skills.map((skill) => (
                        <li key={skill}>{skill}</li>
                      ))}
                    </ul>
                  </dd>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(search.page > 1 || canAdvance || response?.result?.hasMore) && (
        <div className={discoveryStyles.pagination}>
          <button
            className={styles.secondaryButton}
            type="button"
            aria-disabled={!canGoBack}
            onClick={() => {
              if (canGoBack) setSearch({ ...search, page: search.page - 1 });
            }}
          >
            {t("mentorDiscoveryPrevious")}
          </button>
          <button
            className={styles.secondaryButton}
            type="button"
            aria-disabled={!canAdvance}
            onClick={() => {
              if (canAdvance) setSearch({ ...search, page: search.page + 1 });
            }}
          >
            {t("mentorDiscoveryNext")}
          </button>
        </div>
      )}
    </section>
  );
}
