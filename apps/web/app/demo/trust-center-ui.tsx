"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Inbox,
  ListChecks,
  Search,
} from "lucide-react";
import Link from "next/link";
import { PearlBadge, PearlButton } from "@/components/pearl/primitives";
import { intlLocale, type Locale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import type {
  DemoDispute,
  DemoSettlementParty,
} from "@/src/contracts/demo-exchanges";
import { trustCopy } from "./trust-center-copy";
import css from "./trust-center.module.css";

export type TrustReview = {
  id: string;
  kind: "skill" | "report";
  subject: string;
  state: "pending" | "approved" | "dismissed";
  profileName: string;
  createdAt?: string;
  resolvedAt?: string;
  note?: string;
  reviewer?: string;
  source?: "profile" | "message";
  profileAvatarUrl?: string;
  synthetic?: boolean;
  canReview?: boolean;
  skillLevel?: "beginner" | "intermediate" | "advanced";
  portfolio?: { title: string; url: string; description?: string }[];
};

export type TrustDispute = DemoDispute;
export type TrustLedger = DemoSettlementParty;

export function trustHref(
  section: "overview" | "disputes" | "profiles" | "reports" | "history",
  id?: string,
) {
  const params = new URLSearchParams({
    view: section === "disputes" ? "disputes" : "trust",
  });
  if (section !== "overview" && section !== "disputes")
    params.set("section", section);
  if (id) params.set("case", id);
  return "/demo?" + params;
}

export function formatTrustTime(value: string | undefined, language: Locale) {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return new Intl.DateTimeFormat(intlLocale[language], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Almaty",
  }).format(new Date(value));
}

export function TrustTime({ value }: { value?: string }) {
  const { language } = useLanguage();
  const date = formatTrustTime(value, language);
  return date && value ? <time dateTime={value}>{date}</time> : null;
}

export function useTrustData<T>(endpoint: string | null, poll = true) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    endpoint: string;
    data?: T;
    error?: "denied" | "unavailable" | "missing";
  }>();
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    const url = endpoint;
    let pending = false;

    async function load() {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          const error =
            response.status === 403 || response.status === 401
              ? "denied"
              : response.status === 404
                ? "missing"
                : "unavailable";
          if (!controller.signal.aborted)
            setResult((previous) => ({
              endpoint: url,
              error,
              data:
                error === "unavailable" && previous?.endpoint === url
                  ? previous.data
                  : undefined,
            }));
          return;
        }
        const data = (await response.json()) as T;
        if (!controller.signal.aborted) setResult({ endpoint: url, data });
      } catch {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            endpoint: url,
            error: "unavailable",
            data: previous?.endpoint === url ? previous.data : undefined,
          }));
      } finally {
        pending = false;
      }
    }

    void load();
    const interval = poll ? window.setInterval(load, 12_000) : undefined;
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      if (interval !== undefined) window.clearInterval(interval);
      document.removeEventListener("visibilitychange", load);
    };
  }, [endpoint, poll, attempt]);

  const current = result?.endpoint === endpoint ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    refresh: () => setAttempt((value) => value + 1),
  };
}

export function TrustHeading({
  title,
  description,
  aside,
}: {
  title: string;
  description: string;
  aside?: ReactNode;
}) {
  return (
    <header className={css.heading}>
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {aside}
    </header>
  );
}

export function TrustState({
  state,
  title,
  description,
  retry,
}: {
  state: "loading" | "empty" | "error";
  title: string;
  description?: string;
  retry?: () => void;
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  return (
    <div
      className={css.state}
      data-state={state}
      role={state === "error" ? "alert" : "status"}
    >
      {state !== "loading" && (
        <span className={css.stateIcon}>
          {state === "empty" ? (
            <Inbox size={22} aria-hidden />
          ) : (
            <ListChecks size={22} aria-hidden />
          )}
        </span>
      )}
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {retry && (
        <PearlButton variant="secondary" onClick={retry}>
          {copy.retry}
        </PearlButton>
      )}
    </div>
  );
}

export function TrustLoadState({
  error,
  refresh,
}: {
  error?: "denied" | "unavailable" | "missing";
  refresh: () => void;
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  if (error === "denied")
    return <TrustState state="error" title={copy.accessDenied} />;
  if (error === "missing")
    return <TrustState state="error" title={copy.unavailableItem} />;
  if (error === "unavailable")
    return (
      <TrustState state="error" title={copy.unavailable} retry={refresh} />
    );
  return <TrustState state="loading" title={copy.loading} />;
}

export function TrustFilter<T extends string>({
  query,
  onQuery,
  status,
  onStatus,
  options,
}: {
  query: string;
  onQuery: (value: string) => void;
  status: T;
  onStatus: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
}) {
  const { language } = useLanguage();
  const copy = trustCopy[language];
  return (
    <div className={css.filters}>
      <label className={css.search}>
        <Search size={18} aria-hidden />
        <input
          type="search"
          aria-label={copy.search}
          placeholder={copy.search}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      <label className={css.statusFilter}>
        <span className={css.sr}>{copy.status}</span>
        <select
          aria-label={copy.status}
          value={status}
          onChange={(event) => {
            const option = options.find(
              ({ value }) => value === event.target.value,
            );
            if (option) onStatus(option.value);
          }}
        >
          {options.map(({ value, label }) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function TrustQueueItem({
  href,
  title,
  detail,
  excerpt,
  date,
  mark,
  selected,
  status,
  tone,
}: {
  href: string;
  title: string;
  detail: string;
  excerpt?: string;
  date?: string;
  mark: ReactNode;
  selected: boolean;
  status: string;
  tone: "success" | "warning" | "neutral";
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={selected ? "page" : undefined}
        className={css.queueRow}
        prefetch={false}
      >
        <div className={css.rowMark}>{mark}</div>
        <div className={css.rowText}>
          <strong>{title}</strong>
          <span>{detail}</span>
          {excerpt && <span className={css.queueExcerpt}>{excerpt}</span>}
          <div className={css.rowMeta}>
            <PearlBadge tone={tone}>{status}</PearlBadge>
            <TrustTime value={date} />
          </div>
        </div>
        <ChevronRight aria-hidden size={17} className={css.rowArrow} />
      </Link>
    </li>
  );
}

export function TrustBack({ href }: { href: string }) {
  const { language } = useLanguage();
  return (
    <Link className={css.back} href={href}>
      <ArrowLeft size={17} aria-hidden />
      {trustCopy[language].back}
    </Link>
  );
}
