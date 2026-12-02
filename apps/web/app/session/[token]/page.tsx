import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getServerTranslator } from "@/src/i18n/server";
import { getSessionPage } from "@/domain/session-page";
import { PublicPageLoading } from "@/components/public-page-loading";
import { SessionActions } from "./session-actions";

export default function SessionRoute({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <SessionContent params={params} />
    </Suspense>
  );
}

async function SessionContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { locale, t } = await getServerTranslator();
  const { token } = await params;
  const page = await getSessionPage(token, undefined, locale);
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
            {page.canReport && (
              <Link
                className="public-text-link status-report-link"
                href={`/report/${encodeURIComponent(token)}`}
              >
                {t("sessionReport")}
              </Link>
            )}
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
        <article className="public-panel">
          <h1 className="public-title">{t("sessionTitle")}</h1>
          <p className="session-task">{page.task}</p>
          <p className="public-copy">
            {page.startsAt ?? t("sessionTimePending")}
          </p>
          {page.completionState === "cancelled" ? (
            <p className="privacy-review-note">
              {t("requestSessionCancelledTitle")}
            </p>
          ) : (
            <>
              {!page.meetUrl && (
                <p className="privacy-review-note">{t("sessionMeetMissing")}</p>
              )}
              <section className="status-details">
                <h2 className="public-section-title">
                  {t("sessionPlanTitle")}
                </h2>
                <ol className="session-plan">
                  <li>{t("sessionStepOne")}</li>
                  <li>{t("sessionStepTwo")}</li>
                  <li>{t("sessionStepThree")}</li>
                  <li>{t("sessionStepFour")}</li>
                </ol>
              </section>
              <section className="status-details">
                <h2 className="public-section-title">
                  {t("sessionRulesTitle")}
                </h2>
                <ul className="session-rules">
                  <li>{t("sessionRuleOnTime")}</li>
                  <li>{t("sessionRulePrivacy")}</li>
                </ul>
              </section>
              <SessionActions
                token={token}
                canCancel={page.canCancel ?? false}
                meetUrl={page.meetUrl}
              />
            </>
          )}
          <Link
            className="public-text-link status-report-link"
            href={`/report/${encodeURIComponent(token)}`}
          >
            {t("sessionReport")}
          </Link>
        </article>
      </div>
    </main>
  );
}
