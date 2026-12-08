"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DemoMatchCandidate } from "@/src/contracts/demo-match";
import { useTranslations } from "@/src/i18n/provider";
import { MatchDirections } from "./demo-match";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-match.module.css";

type OfferState = {
  query: string;
  attempt: number;
} & (
  | { status: "ready"; candidate: DemoMatchCandidate }
  | { status: "unavailable" | "error" }
);

export function DemoOfferPreview({
  partnerId,
  skill,
  matchId,
}: {
  partnerId: string;
  skill: string;
  matchId: string;
}) {
  const t = useTranslations();
  const query = new URLSearchParams({
    partner: partnerId,
    skill,
    match: matchId,
  }).toString();
  const hasSelection = Boolean(partnerId && skill.trim() && matchId);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<OfferState>();
  const current =
    response?.query === query && response.attempt === attempt
      ? response
      : undefined;

  useEffect(() => {
    if (!hasSelection) return;
    const controller = new AbortController();

    async function load() {
      try {
        const result = await fetch(`/api/demo/offer-preview?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!result.ok) {
          if (!controller.signal.aborted) {
            setResponse({
              query,
              attempt,
              status: result.status >= 500 ? "error" : "unavailable",
            });
          }
          return;
        }
        const { candidate } = (await result.json()) as {
          candidate: DemoMatchCandidate;
        };
        if (!controller.signal.aborted) {
          setResponse({ query, attempt, status: "ready", candidate });
        }
      } catch {
        if (!controller.signal.aborted)
          setResponse({ query, attempt, status: "error" });
      }
    }

    void load();
    return () => controller.abort();
  }, [query, hasSelection, attempt]);

  return (
    <section className={fields.screen} aria-labelledby="demo-offer-title">
      <header className={workspace.lead}>
        <h1 id="demo-offer-title">{t("demoOfferTitle")}</h1>
        <Link className={workspace.secondary} href="/demo?view=match">
          {t("demoOfferBack")}
        </Link>
      </header>

      {(!hasSelection || current?.status === "unavailable") && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoOfferUnavailable")}</p>
        </div>
      )}
      {hasSelection && !current && (
        <div className={workspace.panel}>
          <p role="status">{t("loading")}</p>
        </div>
      )}
      {hasSelection && current?.status === "error" && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoOfferError")}</p>
          <button
            type="button"
            className={workspace.secondary}
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}
      {hasSelection && current?.status === "ready" && (
        <article className={workspace.panel}>
          <div className={styles.headingText}>
            <p className={styles.mode}>
              {t(
                current.candidate.kind === "SWAP"
                  ? "demoMatchSwap"
                  : "demoMatchLesson",
              )}
            </p>
            <h2>{current.candidate.name}</h2>
          </div>
          <MatchDirections candidate={current.candidate} />
          <p>
            {t(
              current.candidate.kind === "SWAP"
                ? "demoOfferSwapDetails"
                : "demoOfferLessonDetails",
            )}
          </p>
          <p className={fields.hint}>{t("demoOfferDraftNotice")}</p>
        </article>
      )}
    </section>
  );
}
