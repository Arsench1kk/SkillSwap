"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { LearnerStatusView } from "@/app/request/[token]/status-view";
import type { LearnerStatusPageData } from "@/domain/learner-status";
import { useTranslations } from "@/src/i18n/provider";
import styles from "@/app/prototype/prototype.module.css";

type StatusPage = Omit<LearnerStatusPageData, "token">;

export function AccountRequestDetail({
  requestId,
  onBack,
}: {
  requestId: string;
  onBack: () => void;
}) {
  const t = useTranslations();
  const [result, setResult] = useState<StatusPage | "unavailable" | "error">();
  const [attempt, setAttempt] = useState(0);
  const endpoint = `/api/account/requests/${encodeURIComponent(requestId)}`;

  function refresh() {
    setResult(undefined);
    setAttempt((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, {
          signal: controller.signal,
          cache: "no-store",
        });
        if ([401, 403, 404].includes(response.status)) {
          if (!controller.signal.aborted) setResult("unavailable");
          return;
        }
        if (!response.ok) throw new Error();
        const data = (await response.json()) as { page: StatusPage };
        if (!controller.signal.aborted) setResult(data.page);
      } catch {
        if (!controller.signal.aborted) setResult("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, attempt]);

  return (
    <section className={styles.formScreen}>
      <button className={styles.backLink} onClick={onBack}>
        <ArrowLeft aria-hidden="true" size={16} /> {t("prototypeNavRequests")}
      </button>
      {result === undefined ? (
        <p role="status">{t("prototypeRequestsLoading")}</p>
      ) : result === "unavailable" ? (
        <p role="alert">{t("accountRequestUnavailable")}</p>
      ) : result === "error" ? (
        <div className={styles.formNotice} role="alert">
          <p>{t("prototypeRequestsLoadError")}</p>
          <button className={styles.secondaryButton} onClick={refresh}>
            {t("prototypeRetry")}
          </button>
        </div>
      ) : (
        <LearnerStatusView
          page={result}
          account={{ endpoint, onUpdated: refresh }}
        />
      )}
    </section>
  );
}
