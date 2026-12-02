"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { MentorBriefActions } from "@/app/brief/[token]/mentor-brief-actions";
import styles from "@/app/prototype/prototype.module.css";
import type { MentorBriefPageData } from "@/domain/mentor-brief-page";
import { formatKazakhstanTime } from "@/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import invitationStyles from "./account-invitations.module.css";

type Brief = Omit<MentorBriefPageData, "token">;

type Invitation = {
  id: string;
  taskDescription: string;
  answerBy: string;
  state: Brief["state"];
};

const endpoint = "/api/account/mentor-invitations";
const stateMessage = {
  unanswered: "briefReplyStatus",
  answered: "prototypeStatusTimeProposed",
  confirmed: "prototypeStatusConfirmed",
  declined: "accountInvitationDeclined",
  withdrawn: "briefWithdrawn",
  cancelled: "briefCancelledTitle",
  expired: "accountInvitationUnavailable",
} as const;

type InvitationLoad<T> =
  { state: "loading" | "failed" | "unavailable" } | { state: "ready"; data: T };

function useInvitationData<T>(path: string) {
  const { language } = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const key = `${path}:${language}:${attempt}`;
  const [settled, setSettled] = useState<{
    key: string;
    result: InvitationLoad<T>;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(path, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 404 || response.status === 410) {
          setSettled({ key, result: { state: "unavailable" } });
          return;
        }
        if (!response.ok) throw new Error("Invitations unavailable");
        const data = (await response.json()) as T;
        if (!controller.signal.aborted) {
          setSettled({ key, result: { state: "ready", data } });
        }
      } catch {
        if (!controller.signal.aborted) {
          setSettled({ key, result: { state: "failed" } });
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [key, path]);
  return {
    result:
      settled?.key === key ? settled.result : ({ state: "loading" } as const),
    reload: () => setAttempt((current) => current + 1),
  };
}

export function AccountInvitations() {
  const [selectedId, setSelectedId] = useState<string>();
  const [returnToList, setReturnToList] = useState(false);

  if (selectedId) {
    return (
      <InvitationDetail
        id={selectedId}
        onBack={() => {
          setReturnToList(true);
          setSelectedId(undefined);
        }}
      />
    );
  }

  return <InvitationList focusHeading={returnToList} onOpen={setSelectedId} />;
}

function InvitationList({
  focusHeading,
  onOpen,
}: {
  focusHeading: boolean;
  onOpen: (id: string) => void;
}) {
  const { language, translate: t } = useLanguage();
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { result, reload } = useInvitationData<{
    invitations: Invitation[];
  }>(endpoint);

  useEffect(() => {
    if (focusHeading) titleRef.current?.focus();
  }, [focusHeading]);

  return (
    <section
      className={styles.listScreen}
      aria-labelledby={titleId}
      aria-busy={result.state === "loading"}
    >
      <header className={styles.screenHeading}>
        <h1 id={titleId} ref={titleRef} tabIndex={-1}>
          {t("prototypeNavInvitations")}
        </h1>
      </header>
      {result.state === "ready" ? (
        result.data.invitations.length === 0 ? (
          <div className={styles.emptyState}>
            <h2>{t("prototypeNoInvitations")}</h2>
            <p>{t("prototypeNoInvitationsText")}</p>
          </div>
        ) : (
          <ul className={invitationStyles.list}>
            {result.data.invitations.map((invitation) => {
              const taskId = `${titleId}-${invitation.id}`;
              return (
                <li key={invitation.id} className={invitationStyles.row}>
                  <div className={invitationStyles.summary}>
                    {invitation.taskDescription && (
                      <p>{t(stateMessage[invitation.state])}</p>
                    )}
                    <h2 id={taskId}>
                      {invitation.taskDescription ||
                        t(stateMessage[invitation.state])}
                    </h2>
                    {(invitation.state === "unanswered" ||
                      invitation.state === "answered" ||
                      invitation.state === "declined") && (
                      <p>
                        {t("briefAnswerBy")}{" "}
                        <time dateTime={invitation.answerBy}>
                          {formatKazakhstanTime(
                            new Date(invitation.answerBy),
                            language,
                          )}
                        </time>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    aria-describedby={taskId}
                    onClick={() => onOpen(invitation.id)}
                  >
                    {t("prototypeRequestReviewAction")}
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : result.state === "loading" ? (
        <p role="status">{t("loading")}</p>
      ) : (
        <InvitationLoadError
          onRetry={() => {
            titleRef.current?.focus();
            reload();
          }}
        />
      )}
    </section>
  );
}

function InvitationDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const t = useTranslations();
  const titleId = useId();
  const backRef = useRef<HTMLButtonElement>(null);
  const { result, reload } = useInvitationData<{ brief: Brief }>(
    `${endpoint}/${encodeURIComponent(id)}`,
  );

  useEffect(() => {
    backRef.current?.focus();
  }, []);

  const brief = result.state === "ready" ? result.data.brief : undefined;

  return (
    <section
      className={`brief-content ${invitationStyles.detail}`}
      aria-labelledby={titleId}
      aria-busy={result.state === "loading"}
    >
      <button
        ref={backRef}
        className={`${styles.backLink} ${invitationStyles.back}`}
        type="button"
        onClick={onBack}
      >
        <ArrowLeft size={16} aria-hidden />
        {t("accountInvitationsBack")}
      </button>
      <header className="brief-header">
        <h1 id={titleId}>
          {brief?.state === "confirmed"
            ? t("prototypeStatusConfirmed")
            : brief?.state === "cancelled"
              ? t("briefCancelledTitle")
              : brief?.state === "withdrawn"
                ? t("briefWithdrawn")
                : result.state === "unavailable" || brief?.state === "expired"
                  ? t("accountInvitationUnavailable")
                  : t("briefTitle")}
        </h1>
        {brief?.taskDescription && (
          <div className="brief-task-card">
            <p className="brief-task-label">{t("briefTask")}</p>
            <p className="brief-task">{brief.taskDescription}</p>
          </div>
        )}
      </header>
      {result.state === "loading" && <p role="status">{t("briefLoading")}</p>}
      {result.state === "failed" && (
        <InvitationLoadError
          onRetry={() => {
            backRef.current?.focus();
            reload();
          }}
        />
      )}
      {(result.state === "unavailable" || brief?.state === "expired") && (
        <p>{t("briefExpiredText")}</p>
      )}
      {brief && <InvitationBrief id={id} brief={brief} />}
    </section>
  );
}

function InvitationLoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations();

  return (
    <div className={styles.emptyState}>
      <p role="alert">{t("accountInvitationsLoadError")}</p>
      <button
        className={styles.secondaryButton}
        type="button"
        onClick={onRetry}
      >
        {t("prototypeRetry")}
      </button>
    </div>
  );
}

function InvitationBrief({ id, brief }: { id: string; brief: Brief }) {
  const t = useTranslations();
  const actionTitleId = useId();

  if (brief.state === "expired") return null;
  if (brief.state === "cancelled") return <p>{t("briefCancelledText")}</p>;
  if (brief.state === "withdrawn") return <p>{t("briefNextStep")}</p>;
  if (brief.state === "confirmed") {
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
          {brief.proposedSlot && (
            <div className="brief-fact">
              <dt>{t("briefTimeChoice")}</dt>
              <dd>{brief.proposedSlot}</dd>
            </div>
          )}
        </dl>
        <p className="brief-next-step">{t("requestMatchAcceptedText")}</p>
        <p className="brief-next-step">{t("briefExpiredText")}</p>
      </>
    );
  }

  const facts = [
    [t("briefAlreadyTried"), brief.triedAlready],
    [t("briefDeadline"), brief.deadline],
    [t("briefTimeBox"), t("briefTimeBoxValue")],
    [t("briefGiveBack"), brief.giveBack || t("briefGiveBackMissing")],
  ];

  return (
    <>
      <dl className="brief-facts">
        {facts.map(([label, value]) => (
          <div className="brief-fact" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <aside className="brief-no-show">
        <div>
          <h2>{t("briefNoShowRule")}</h2>
          <p>{t("briefNoShowText")}</p>
        </div>
      </aside>
      <section className="brief-response" aria-labelledby={actionTitleId}>
        <div className="brief-response-heading">
          <div>
            <h2 id={actionTitleId}>{t(stateMessage[brief.state])}</h2>
            <p>
              {t("briefAnswerBy")} {brief.answerBy}
            </p>
          </div>
          {brief.state === "answered" && brief.proposedSlot && (
            <p className="brief-current-slot">
              {t("briefTimeChoice")} <strong>{brief.proposedSlot}</strong>
            </p>
          )}
        </div>
        {brief.state === "answered" && <p>{t("briefAwaitingLearner")}</p>}
        <MentorBriefActions
          briefId={id}
          state={brief.state}
          windows={brief.windows ?? []}
          proposedSlotInput={brief.proposedSlotInput ?? null}
        />
      </section>
      <p className="brief-next-step">{t("briefNextStep")}</p>
    </>
  );
}
