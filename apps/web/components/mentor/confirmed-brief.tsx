import type { MentorBriefPageData } from "@/domain/mentor-brief-page";
import type { Translator } from "@/src/i18n/translate";

export function ConfirmedBrief({
  brief,
  t,
}: {
  brief: Pick<
    MentorBriefPageData,
    "confirmedTask" | "confirmedTime" | "showSessionLinkNote"
  >;
  t: Translator;
}) {
  return (
    <>
      <p>{t("briefConfirmed")}</p>
      <dl className="brief-facts">
        {brief.confirmedTask && (
          <div className="brief-fact">
            <dt>{t("briefTask")}</dt>
            <dd>{brief.confirmedTask}</dd>
          </div>
        )}
        <div className="brief-fact">
          <dt>{t("briefTimeBox")}</dt>
          <dd>{t("briefTimeBoxValue")}</dd>
        </div>
        <div className="brief-fact">
          <dt>{t("briefScheduledTime")}</dt>
          <dd>{brief.confirmedTime ?? t("accountSessionTimeUnavailable")}</dd>
        </div>
      </dl>
      {brief.showSessionLinkNote && (
        <p className="brief-next-step">{t("requestConfirmedMessage")}</p>
      )}
    </>
  );
}
