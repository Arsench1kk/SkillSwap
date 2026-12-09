"use client";

import Link from "next/link";
import { Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

const milestones = [
  ["published", "demoRewardPublish", "/demo?view=profile"],
  ["agreed", "demoRewardAgree", "/demo?view=exchanges"],
  ["learned", "demoRewardLearn", "/demo?view=sessions"],
] as const;

const feedbackStatuses = {
  locked: "demoRewardLocked",
  eligible: "demoRewardEligible",
  claimed: "demoRewardClaimed",
} as const;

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
            <button
              className={workspace.secondary}
              type="button"
              onClick={refresh}
              disabled={loading || claimPending}
            >
              {t("demoRewardRefresh")}
            </button>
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
          <section
            className={workspace.panel}
            aria-labelledby="demo-rewards-wallet"
          >
            <h2 id="demo-rewards-wallet">{t("demoWalletBalances")}</h2>
            <dl className={workspace.balances}>
              <div>
                <dt>{t("demoWorkspaceAvailable")}</dt>
                <dd>{rewards.available} SC</dd>
              </div>
              <div>
                <dt>{t("demoWorkspaceReserved")}</dt>
                <dd>{rewards.reserved} SC</dd>
              </div>
            </dl>
          </section>

          <section
            className={workspace.panel}
            aria-labelledby="demo-rewards-milestones"
          >
            <h2 id="demo-rewards-milestones">{t("demoRewardMilestones")}</h2>
            <ol className={styles.milestones}>
              {milestones.map(([key, label, href]) => (
                <li key={key}>
                  <Link href={href} className={styles.milestoneLink}>
                    <strong>{t(label)}</strong>
                    <span data-completed={rewards.milestones[key]}>
                      {t(
                        rewards.milestones[key]
                          ? "demoRewardDone"
                          : "demoRewardOpen",
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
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
  const t = useTranslations();
  const link = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const { referralCode, referrals, referral } = rewards;
  const params = new URLSearchParams({ entry: "demo", ref: referralCode });
  const invite = new URL(`/signup?${params}`, window.location.origin).href;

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
      <div className={styles.panelHeading}>
        <h2 id="demo-rewards-referrals">{t("demoRewardInvite")}</h2>
        <span className={styles.rewardAmount}>{referral.coins} SC</span>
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
          <dd>{referrals.paid}</dd>
        </div>
      </dl>
      {referrals.capped && (
        <p className={styles.cap} role="status">
          {t("demoRewardCapReached")}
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
