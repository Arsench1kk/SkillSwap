import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { Translator } from "@/src/i18n/translate";
import { getServerTranslator } from "@/src/i18n/server";
import { getRatingPage } from "@/domain/rating-page";
import { PublicPageLoading } from "@/components/public-page-loading";
import { RatingForm } from "./rating-form";

export default function RatingRoute({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <RatingContent params={params} />
    </Suspense>
  );
}

async function RatingContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { t } = await getServerTranslator();
  const { token } = await params;
  const page = await getRatingPage(token);
  if (page.state === "expired")
    return (
      <main className="public-page">
        <div className="public-content">
          <Link className="public-brand" href="/">
            {t("brand")}
          </Link>
          <section className="public-panel">
            <h1 className="public-title">{t("requestExpiredTitle")}</h1>
            <p className="public-copy">{t("expiredLinkText")}</p>
          </section>
        </div>
      </main>
    );
  return (
    <main className="public-page">
      <div className="public-content">
        <Link className="public-brand" href="/">
          {t("brand")}
        </Link>
        <section className="public-panel">
          <h1 className="public-title">
            {page.state === "skipped"
              ? t("ratingSkippedTitle")
              : t("ratingTitle")}
          </h1>
          {page.state === "submitted" ? (
            <p className="public-copy" role="status">
              {t("ratingThanks")}
            </p>
          ) : page.state === "skipped" ? (
            <p className="public-copy" role="status">
              {t("ratingSkippedText")}
            </p>
          ) : page.state === "partial_expired" ? (
            <section className="status-details" aria-live="polite">
              <p className="public-copy">{t("ratingPartialExpiredText")}</p>
              <RatingSummary
                t={t}
                unblocked={page.unblocked}
                oneLineOutcome={page.oneLineOutcome}
                trust={page.trust}
              />
            </section>
          ) : page.state === "partial" ? (
            <>
              <p className="public-copy" role="status">
                {t("ratingPartialText")}
              </p>
              <RatingForm
                token={token}
                initial={{
                  unblocked: page.unblocked,
                  oneLineOutcome: page.oneLineOutcome,
                  trust: page.trust,
                }}
              />
            </>
          ) : (
            <RatingForm token={token} />
          )}
          <Link
            className="public-text-link status-report-link"
            href={`/report/${encodeURIComponent(token)}`}
          >
            {t("sessionReport")}
          </Link>
        </section>
      </div>
    </main>
  );
}

function RatingSummary({
  t,
  unblocked,
  oneLineOutcome,
  trust,
}: {
  t: Translator;
  unblocked: number | null;
  oneLineOutcome: string | null;
  trust: number | null;
}) {
  return (
    <dl className="status-facts">
      {unblocked !== null && (
        <div>
          <dt>{t("ratingUnblocked")}</dt>
          <dd>{unblocked}</dd>
        </div>
      )}
      {oneLineOutcome !== null && (
        <div>
          <dt>{t("ratingOutcome")}</dt>
          <dd>{oneLineOutcome}</dd>
        </div>
      )}
      {trust !== null && (
        <div>
          <dt>{t("ratingTrust")}</dt>
          <dd>{trust}</dd>
        </div>
      )}
    </dl>
  );
}
