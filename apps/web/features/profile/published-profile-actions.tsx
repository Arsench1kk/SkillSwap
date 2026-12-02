"use client";

import Link from "next/link";
import { ReportForm } from "@/app/report/[token]/report-form";
import { authClient } from "@/src/lib/auth-client";
import { useTranslations } from "@/src/i18n/provider";

export function PublishedProfileActions({ publicId }: { publicId: string }) {
  const { data } = authClient.useSession();
  const t = useTranslations();

  const role = data?.user?.activeRole;
  if (!role) return null;
  return (
    <>
      {role === "learner" && (
        <Link
          className="public-button"
          href={`/prototype?mentor=${encodeURIComponent(publicId)}`}
        >
          {t("prototypeDescribeTask")}
        </Link>
      )}
      <details className="status-details">
        <summary className="public-button public-button-secondary">
          {t("profileReportAction")}
        </summary>
        <p className="public-copy">{t("reportIntro")}</p>
        <ReportForm publicId={publicId} />
      </details>
    </>
  );
}
