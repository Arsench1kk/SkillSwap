"use client";

import Link from "next/link";
import { Copy, Share2, X } from "lucide-react";
import Image from "next/image";
import qrcode from "qrcode-generator";
import { DemoMedal } from "./demo-medal";
import {
  medalIds,
  type MedalAward,
  type MedalId,
} from "@/src/contracts/demo-achievements";
import { intlLocale } from "@/src/i18n/config";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-rewards.module.css";

type Rewards = {
  medals: MedalAward[];
  showcased: MedalId[];
  available: number;
  reserved: number;
  referralCode: string;
  referrals: {
    invited: number;
    qualified: number;
    paid: number;
    capped: boolean;
  };
  feedback: { status: "locked" | "eligible" | "claimed"; coins: number };
  referral: { coins: number; limit: number; windowDays: number };
  milestones: { published: boolean; agreed: boolean; learned: boolean };
  walletUrl: string;
};

type RewardResult = {
  attempt: number;
  status: "ready" | "error";
  rewards?: Rewards;
};

export const medalsCopy = {
  en: {
    names: [
      "First Chapter",
      "Circle of Trust",
      "First Lesson",
      "Reflection",
      "Knowledge Connector",
      "Shared Canvas",
    ],
    terms: [
      "Complete your learning profile.",
      "Complete your first reciprocal exchange.",
      "Confirm your first peer lesson.",
      "Leave feedback with a specific learning outcome.",
      "Invite someone who confirms their first lesson.",
      "Save a shared board in a confirmed lesson.",
    ],
    title: "SkillSwap Journey",
    sub: "A collection of what you have done and learned together.",
    collection: "Medallion collection",
    next: "Next milestone",
    latest: "Latest achievement",
    beginning: "Your learning journey starts here",
    shown: "On your public profile",
    hidden: "Hidden from your public profile",
    editShowcase: "Arrange your showcase",
    qr: "QR for your invitation link",
    earned: "Earned",
    locked: "To unlock",
    close: "Close",
    invite: "Knowledge grows together",
    share: "Share invitation",
    local: "An invitation using a local address opens only on this device.",
  },
  ru: {
    names: [
      "Первая глава",
      "Круг доверия",
      "Первый урок",
      "Рефлексия",
      "Связующее звено",
      "Общее полотно",
    ],
    terms: [
      "Заполните образовательный профиль.",
      "Завершите первый взаимный обмен.",
      "Подтвердите первый урок.",
      "Оставьте отзыв с конкретным результатом обучения.",
      "Пригласите участника, который подтвердит первый урок.",
      "Сохраните общую доску подтверждённого урока.",
    ],
    title: "Путь SkillSwap",
    sub: "Коллекция того, чему вы научились вместе.",
    collection: "Коллекция медальонов",
    next: "Следующая цель",
    latest: "Недавнее достижение",
    beginning: "Ваш путь начинается здесь",
    shown: "Показан в публичном профиле",
    hidden: "Скрыт в публичном профиле",
    editShowcase: "Настроить витрину",
    qr: "QR-код для ссылки приглашения",
    earned: "Получен",
    locked: "Условие получения",
    close: "Закрыть",
    invite: "Знания растут вместе",
    share: "Поделиться приглашением",
    local:
      "Приглашение с локальным адресом открывается только на этом устройстве.",
  },
  kk: {
    names: [
      "Алғашқы тарау",
      "Сенім шеңбері",
      "Алғашқы сабақ",
      "Ой түю",
      "Білім көпірі",
      "Ортақ тақта",
    ],
    terms: [
      "Оқу профилін толтырыңыз.",
      "Алғашқы өзара алмасуды аяқтаңыз.",
      "Бірінші сабақты растаңыз.",
      "Оқу нәтижесі туралы нақты пікір қалдырыңыз.",
      "Алғашқы сабағын растайтын қатысушыны шақырыңыз.",
      "Расталған сабақтың ортақ тақтасын сақтаңыз.",
    ],
    title: "SkillSwap жолы",
    sub: "Бірге үйренгендеріңіздің жинағы.",
    collection: "Медальондар жинағы",
    next: "Келесі мақсат",
    latest: "Соңғы жетістік",
    beginning: "Оқу жолыңыз осы жерден басталады",
    shown: "Ашық профильде көрсетіледі",
    hidden: "Ашық профильде көрсетілмейді",
    editShowcase: "Жетістіктер көрмесін реттеу",
    qr: "Шақыру сілтемесінің QR коды",
    earned: "Алынды",
    locked: "Алу шарты",
    close: "Жабу",
    invite: "Білім бірге өседі",
    share: "Шақыруды бөлісу",
    local: "Жергілікті мекенжайы бар шақыру осы құрылғыда ғана ашылады.",
  },
} as const;

const feedbackStatuses = {
  locked: "demoRewardLocked",
  eligible: "demoRewardEligible",
  claimed: "demoRewardClaimed",
} as const;

export function DemoRewards() {
  const { language, translate: t } = useLanguage();
  const copy = medalsCopy[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<MedalId>();
  const date = new Intl.DateTimeFormat(intlLocale[language], {
    dateStyle: "long",
    timeZone: "Asia/Almaty",
  });
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RewardResult>();
  const [claimPending, setClaimPending] = useState(false);
  const [claimFailed, setClaimFailed] = useState(false);
  const inFlight = useRef(false);
  const loading = result?.attempt !== attempt;
  const rewards = result?.rewards;
  const earned = new Map(rewards?.medals.map((award) => [award.id, award]));
  const next = medalIds.findIndex((id) => !earned.has(id));
  const latest = rewards?.medals.reduce<MedalAward | undefined>(
    (current, award) =>
      !current || (award.earnedAt ?? "") > (current.earnedAt ?? "")
        ? award
        : current,
    undefined,
  );

  function openMedal(id: MedalId) {
    setSelected(id);
    dialog.current?.showModal();
  }

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch("/api/demo/rewards", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const rewards: Rewards = await response.json();
        if (!controller.signal.aborted)
          setResult({ attempt, status: "ready", rewards });
      } catch {
        if (!controller.signal.aborted) {
          setResult((previous) => ({
            attempt,
            status: "error",
            rewards: previous?.rewards,
          }));
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt]);

  function refresh() {
    setClaimFailed(false);
    setAttempt((value) => value + 1);
  }

  async function claimFeedback() {
    if (inFlight.current || loading || rewards?.feedback.status !== "eligible")
      return;
    inFlight.current = true;
    setClaimPending(true);
    setClaimFailed(false);
    try {
      const response = await fetch("/api/demo/rewards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim_feedback" }),
      });
      if (!response.ok) throw new Error();
      const updated: Rewards = await response.json();
      setResult({ attempt, status: "ready", rewards: updated });
    } catch {
      setClaimFailed(true);
    } finally {
      inFlight.current = false;
      setClaimPending(false);
    }
  }

  return (
    <section className={fields.screen} aria-labelledby="demo-rewards-title">
      <header className={workspace.lead}>
        <h1 id="demo-rewards-title">{copy.title}</h1>
        <p>{copy.sub}</p>
        {rewards && (
          <div className={fields.actions}>
            <Link className={workspace.secondary} href={rewards.walletUrl}>
              {t("demoWalletTitle")}
            </Link>
          </div>
        )}
      </header>

      {loading && (
        <p className={fields.hint} role="status">
          {t("loading")}
        </p>
      )}
      {!loading && result?.status === "error" && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoRewardLoadError")}</p>
          <button
            className={workspace.secondary}
            type="button"
            onClick={refresh}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}

      {rewards && (
        <>
          <section className={styles.journeyMilestone} aria-label={copy.latest}>
            {latest ? (
              <button
                type="button"
                className={styles.featuredMedal}
                onClick={() => openMedal(latest.id)}
              >
                <DemoMedal id={latest.id} size={145} />
                <span>
                  <small>{copy.latest}</small>
                  <strong>{copy.names[medalIds.indexOf(latest.id)]}</strong>
                  {latest.earnedAt && (
                    <time dateTime={latest.earnedAt}>
                      {date.format(new Date(latest.earnedAt))}
                    </time>
                  )}
                </span>
              </button>
            ) : (
              <div className={styles.featuredMedal}>
                <DemoMedal id={medalIds[0]} locked size={136} />
                <strong>{copy.beginning}</strong>
              </div>
            )}
            <div className={styles.nextMilestone}>
              <label>
                <span>
                  {earned.size}/{medalIds.length} · {copy.collection}
                </span>
                <progress max={medalIds.length} value={earned.size} />
              </label>
              {next >= 0 && (
                <>
                  <p>{copy.next}</p>
                  <button
                    type="button"
                    className={workspace.secondary}
                    onClick={() => openMedal(medalIds[next])}
                  >
                    {copy.names[next]}
                  </button>
                </>
              )}
            </div>
          </section>
          <section
            className={styles.medalShelf}
            aria-labelledby="demo-rewards-milestones"
          >
            <header>
              <div>
                <h2 id="demo-rewards-milestones">{copy.collection}</h2>
                <p>
                  {earned.size}/{medalIds.length} · {copy.earned}
                </p>
              </div>
            </header>
            <ul>
              {medalIds.map((id, index) => (
                <li key={id}>
                  <button
                    type="button"
                    data-earned={earned.has(id)}
                    onClick={() => openMedal(id)}
                  >
                    <DemoMedal id={id} locked={!earned.has(id)} />
                    <strong>{copy.names[index]}</strong>
                    <span>{earned.has(id) ? copy.earned : copy.locked}</span>
                  </button>
                </li>
              ))}
            </ul>
            <dialog
              className={styles.medalDialog}
              ref={dialog}
              aria-labelledby="demo-medal-title"
            >
              {selected && (
                <>
                  <button
                    type="button"
                    className={styles.close}
                    aria-label={copy.close}
                    onClick={() => dialog.current?.close()}
                  >
                    <X size={20} aria-hidden />
                  </button>
                  <DemoMedal
                    id={selected}
                    locked={!earned.has(selected)}
                    size={170}
                  />
                  <h2 id="demo-medal-title">
                    {copy.names[medalIds.indexOf(selected)]}
                  </h2>
                  <p>{copy.terms[medalIds.indexOf(selected)]}</p>
                  <p>{earned.has(selected) ? copy.earned : copy.locked}</p>
                  {earned.get(selected)?.earnedAt && (
                    <time
                      dateTime={earned.get(selected)?.earnedAt ?? undefined}
                    >
                      {date.format(new Date(earned.get(selected)!.earnedAt!))}
                    </time>
                  )}
                  {earned.has(selected) && (
                    <div className={styles.showcaseLink}>
                      <p>
                        {rewards.showcased.includes(selected)
                          ? copy.shown
                          : copy.hidden}
                      </p>
                      <Link
                        className={workspace.secondary}
                        href="/demo?view=profile&section=showcase"
                        onClick={() => dialog.current?.close()}
                      >
                        {copy.editShowcase}
                      </Link>
                    </div>
                  )}
                </>
              )}
            </dialog>
          </section>

          <div className={styles.grid}>
            <ReferralPanel key={rewards.referralCode} rewards={rewards} />
            <section
              className={workspace.panel}
              aria-labelledby="demo-rewards-feedback"
              aria-busy={claimPending}
            >
              <div className={styles.panelHeading}>
                <h2 id="demo-rewards-feedback">{t("demoRewardFeedback")}</h2>
                <span className={styles.rewardAmount}>
                  {rewards.feedback.coins} SC
                </span>
              </div>
              <p
                className={styles.state}
                data-state={rewards.feedback.status}
                role="status"
              >
                {t(feedbackStatuses[rewards.feedback.status])}
              </p>
              <p>
                {t(
                  rewards.feedback.status === "claimed"
                    ? "demoRewardFeedbackPaid"
                    : "demoRewardFeedbackTerms",
                )}
              </p>
              {rewards.feedback.status === "eligible" && (
                <button
                  className={`${workspace.primary} ${styles.claim}`}
                  type="button"
                  disabled={claimPending || loading}
                  onClick={() => void claimFeedback()}
                >
                  {t(claimPending ? "demoRewardClaiming" : "demoRewardClaim")}
                </button>
              )}
              {rewards.feedback.status === "locked" && (
                <Link
                  className={workspace.secondary}
                  href="/demo?view=sessions"
                >
                  {t("demoRewardViewSessions")}
                </Link>
              )}
              {claimFailed && (
                <p className={fields.error} role="alert">
                  {t("demoRewardClaimError")}
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}

function ReferralPanel({ rewards }: { rewards: Rewards }) {
  const { language, translate: t } = useLanguage();
  const copy = medalsCopy[language];
  const disclosure = useRef<HTMLDetailsElement>(null);
  const link = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const { referralCode, referrals, referral } = rewards;
  const params = new URLSearchParams({ entry: "demo", ref: referralCode });
  const invite = new URL(`/signup?${params}`, window.location.origin).href;
  const qr = qrcode(0, "M");
  qr.addData(invite);
  qr.make();
  const modules = qr.getModuleCount();
  const squares = Array.from({ length: modules }, (_, row) =>
    Array.from({ length: modules }, (_, col) =>
      qr.isDark(row, col) ? `M${col + 4} ${row + 4}h1v1h-1z` : "",
    ).join(""),
  ).join("");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(
    window.location.hostname,
  );

  async function copyInvite() {
    try {
      if (!navigator.clipboard) throw new Error();
      await navigator.clipboard.writeText(invite);
      setCopyStatus("copied");
    } catch {
      if (disclosure.current) disclosure.current.open = true;
      link.current?.focus();
      link.current?.select();
      setCopyStatus("manual");
    }
  }

  return (
    <section
      className={`${workspace.panel} ${styles.invite}`}
      aria-labelledby="demo-rewards-referrals"
    >
      <div className={styles.panelHeading}>
        <h2 id="demo-rewards-referrals">{t("demoRewardInvite")}</h2>
        <span className={styles.rewardAmount}>{referral.coins} SC</span>
      </div>
      <div className={styles.inviteVisual}>
        <strong>{copy.invite}</strong>
        <Image
          src="/pearl/koi-a.svg"
          alt=""
          width={80}
          height={65}
          unoptimized
        />
        <Image
          src="/pearl/koi-reverse.svg"
          alt=""
          width={68}
          height={55}
          unoptimized
        />
        <svg
          className={styles.inviteQr}
          role="img"
          aria-label={copy.qr}
          viewBox={`0 0 ${modules + 8} ${modules + 8}`}
          shapeRendering="crispEdges"
        >
          <rect width="100%" height="100%" fill="white" />
          <path d={squares} fill="#182b3e" />
        </svg>
      </div>
      <p>{t("demoRewardReferralTerms")}</p>
      <p className={fields.hint}>
        {t("demoRewardReferralLimit")
          .replace("{limit}", String(referral.limit))
          .replace("{days}", String(referral.windowDays))}
      </p>

      <dl className={styles.referralStats}>
        <div>
          <dt>{t("demoRewardInvited")}</dt>
          <dd>{referrals.invited}</dd>
        </div>
        <div>
          <dt>{t("demoRewardQualified")}</dt>
          <dd>{referrals.qualified}</dd>
        </div>
        <div>
          <dt>{t("demoRewardPaid")}</dt>
          <dd>{referrals.paid * referral.coins} SC</dd>
        </div>
      </dl>
      {referrals.capped && (
        <p className={styles.cap} role="status">
          {t("demoRewardCapReached")}
        </p>
      )}

      {local && <p className={fields.hint}>{copy.local}</p>}
      <details ref={disclosure} className={styles.inviteLink}>
        <summary>{t("demoRewardLink")}</summary>
        <label className={fields.field}>
          {t("demoRewardLink")}
          <input
            type="text"
            value={invite}
            readOnly
            ref={link}
            spellCheck={false}
          />
        </label>
      </details>
      {typeof navigator.share === "function" && (
        <button
          type="button"
          className={workspace.secondary}
          onClick={() =>
            void navigator
              .share({ title: "SkillSwap", url: invite })
              .catch(() => {})
          }
        >
          <Share2 size={16} aria-hidden /> {copy.share}
        </button>
      )}
      <button
        type="button"
        className={workspace.secondary}
        onClick={() => void copyInvite()}
      >
        <Copy size={17} aria-hidden="true" />
        {t("demoRewardCopy")}
      </button>
      {copyStatus !== "idle" && (
        <p className={fields.hint} role="status">
          {t(
            copyStatus === "copied"
              ? "demoRewardCopied"
              : "demoRewardCopyManually",
          )}
        </p>
      )}
    </section>
  );
}
