"use client";

import Link from "next/link";
import { Copy } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MessageKey } from "@/messages/en";
import {
  PearlBadge,
  PearlButton,
  SkillCoinMark,
} from "@/components/pearl/primitives";
import { useTranslations } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-rewards.module.css";

type Rewards = {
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

type Translate = (key: MessageKey) => string;

const milestones = [
  ["published", "demoRewardPublish", "/demo?view=profile"],
  ["agreed", "demoRewardAgree", "/demo?view=exchanges"],
  ["learned", "demoRewardLearn", "/demo?view=sessions"],
] as const;

const feedbackStatuses = {
  locked: ["demoRewardLocked", "neutral"],
  eligible: ["demoRewardEligible", "warning"],
  claimed: ["demoRewardClaimed", "success"],
} as const;

/** Fills `{name}` placeholders in a catalog string. */
function fill(text: string, values: Record<string, number | string>) {
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

function Coins({ amount }: { amount: ReactNode }) {
  return (
    <span className={styles.coins}>
      <SkillCoinMark size={16} />
      {amount}
    </span>
  );
}

export function DemoRewards() {
  const t = useTranslations();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RewardResult>();
  const [claimPending, setClaimPending] = useState(false);
  const [claimFailed, setClaimFailed] = useState(false);
  const inFlight = useRef(false);
  const loading = result?.attempt !== attempt;
  const rewards = result?.rewards;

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
        <h1 id="demo-rewards-title">{t("demoRewardTitle")}</h1>
        <p>{t("demoRewardIntro")}</p>
        {rewards && (
          <div className={fields.actions}>
            <Link className={workspace.secondary} href={rewards.walletUrl}>
              {t("demoWalletTitle")}
            </Link>
            <PearlButton
              variant="secondary"
              onClick={refresh}
              disabled={loading || claimPending}
            >
              {t("demoRewardRefresh")}
            </PearlButton>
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
          <PearlButton variant="secondary" onClick={refresh}>
            {t("prototypeRetry")}
          </PearlButton>
        </div>
      )}

      {rewards && (
        <>
          <ReceivedPanel rewards={rewards} t={t} />

          <section aria-labelledby="demo-rewards-earn" className={styles.earn}>
            <h2 id="demo-rewards-earn" className={styles.sectionTitle}>
              {t("demoRewardEarnTitle")}
            </h2>
            <div className={styles.grid}>
              <section
                className={workspace.panel}
                aria-labelledby="demo-rewards-feedback"
                aria-busy={claimPending}
              >
                <h3 id="demo-rewards-feedback" className={styles.cardTitle}>
                  {t("demoRewardFeedback")}
                </h3>
                <dl className={styles.facts}>
                  <div>
                    <dt>{t("demoRewardCondition")}</dt>
                    <dd>{t("demoRewardFeedbackTerms")}</dd>
                  </div>
                  <div>
                    <dt>{t("demoRewardProgress")}</dt>
                    <dd>
                      <span className={styles.status} role="status">
                        <PearlBadge
                          tone={feedbackStatuses[rewards.feedback.status][1]}
                        >
                          {t(feedbackStatuses[rewards.feedback.status][0])}
                        </PearlBadge>
                        {rewards.feedback.status === "claimed" && (
                          <span className={styles.note}>
                            {t("demoRewardFeedbackPaid")}
                          </span>
                        )}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>{t("demoRewardAmount")}</dt>
                    <dd>
                      <Coins
                        amount={fill(t("demoRewardOnce"), {
                          coins: rewards.feedback.coins,
                        })}
                      />
                    </dd>
                  </div>
                </dl>
                {rewards.feedback.status === "eligible" && (
                  <PearlButton
                    busy={claimPending}
                    disabled={loading}
                    onClick={() => void claimFeedback()}
                  >
                    {t(claimPending ? "demoRewardClaiming" : "demoRewardClaim")}
                  </PearlButton>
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
              <ReferralPanel key={rewards.referralCode} rewards={rewards} />
            </div>
          </section>

          <section
            className={workspace.panel}
            aria-labelledby="demo-rewards-milestones"
          >
            <h2 id="demo-rewards-milestones">{t("demoRewardMilestones")}</h2>
            <p className={styles.note}>{t("demoRewardMilestonesNote")}</p>
            <ol className={styles.milestones}>
              {milestones.map(([key, label, href]) => (
                <li key={key}>
                  <Link href={href} className={styles.milestoneLink}>
                    <span>{t(label)}</span>
                    <PearlBadge
                      tone={rewards.milestones[key] ? "success" : "neutral"}
                    >
                      {t(
                        rewards.milestones[key]
                          ? "demoRewardDone"
                          : "demoRewardOpen",
                      )}
                    </PearlBadge>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </section>
  );
}

function ReceivedPanel({ rewards, t }: { rewards: Rewards; t: Translate }) {
  const feedbackPaid = rewards.feedback.status === "claimed";
  const referralsPaid = rewards.referrals.paid;
  const nothingPaid = !feedbackPaid && referralsPaid === 0;

  return (
    <section
      className={`${workspace.panel} ${styles.received}`}
      aria-labelledby="demo-rewards-received"
    >
      <h2 id="demo-rewards-received">{t("demoRewardReceivedTitle")}</h2>
      {nothingPaid ? (
        <p className={styles.note}>{t("demoRewardReceivedEmpty")}</p>
      ) : (
        <>
          <ul className={styles.paidList}>
            {feedbackPaid && (
              <li>
                <span>{t("demoRewardFeedback")}</span>
                <Coins amount={`${rewards.feedback.coins} SC`} />
              </li>
            )}
            {referralsPaid > 0 && (
              <li>
                <span>{t("demoRewardReferralRewards")}</span>
                <Coins
                  amount={fill(t("demoRewardPaidTimes"), {
                    count: referralsPaid,
                    coins: rewards.referral.coins,
                  })}
                />
              </li>
            )}
          </ul>
          <p className={styles.note}>
            {fill(t("demoRewardReceivedIntro"), {
              available: rewards.available,
            })}
          </p>
        </>
      )}
    </section>
  );
}

function ReferralPanel({ rewards }: { rewards: Rewards }) {
  const t = useTranslations();
  const link = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const { referralCode, referrals, referral } = rewards;
  const params = new URLSearchParams({ entry: "demo", ref: referralCode });
  const invite = new URL(`/signup?${params}`, window.location.origin).href;
  // A qualified referral is paid at once unless the rolling limit is reached,
  // so the difference is exactly the students who qualified past the limit.
  const unpaid = Math.max(0, referrals.qualified - referrals.paid);

  async function copyInvite() {
    try {
      if (!navigator.clipboard) throw new Error();
      await navigator.clipboard.writeText(invite);
      setCopyStatus("copied");
    } catch {
      link.current?.focus();
      link.current?.select();
      setCopyStatus("manual");
    }
  }

  return (
    <section
      className={workspace.panel}
      aria-labelledby="demo-rewards-referrals"
    >
      <h3 id="demo-rewards-referrals" className={styles.cardTitle}>
        {t("demoRewardInvite")}
      </h3>
      <dl className={styles.facts}>
        <div>
          <dt>{t("demoRewardCondition")}</dt>
          <dd>
            {t("demoRewardReferralTerms")}{" "}
            {fill(t("demoRewardReferralLimit"), {
              limit: referral.limit,
              days: referral.windowDays,
            })}
          </dd>
        </div>
        <div>
          <dt>{t("demoRewardProgress")}</dt>
          <dd>
            <ol className={styles.funnel}>
              <li>
                <span>{t("demoRewardInvited")}</span>
                <strong>{referrals.invited}</strong>
              </li>
              <li>
                <span>{t("demoRewardQualified")}</span>
                <strong>{referrals.qualified}</strong>
              </li>
              <li>
                <span>{t("demoRewardPaid")}</span>
                <strong>{referrals.paid}</strong>
              </li>
            </ol>
          </dd>
        </div>
        <div>
          <dt>{t("demoRewardAmount")}</dt>
          <dd>
            <Coins
              amount={fill(t("demoRewardPerStudent"), {
                coins: referral.coins,
              })}
            />
          </dd>
        </div>
      </dl>
      {referrals.capped && (
        <p className={styles.cap} role="status">
          {t("demoRewardCapReached")}
        </p>
      )}
      {unpaid > 0 && (
        <p className={styles.note}>
          {fill(t("demoRewardUnpaidByLimit"), { count: unpaid })}
        </p>
      )}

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
      <PearlButton variant="secondary" onClick={() => void copyInvite()}>
        <Copy size={17} aria-hidden="true" />
        {t("demoRewardCopy")}
      </PearlButton>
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
