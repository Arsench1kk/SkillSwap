"use client";

import Link from "next/link";
import Image from "next/image";
import { SkillCoinMark } from "@/components/pearl/primitives";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatKazakhstanTime } from "@/src/domain/time";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-wallet.module.css";

type WalletTransaction = {
  id: string;
  kind: string;
  availableDelta: number;
  reservedDelta: number;
  createdAt: string;
  referenceId: string | null;
  relatedLessonExchange?: string;
  amountKzt: number | null;
};

type CoinPackage = { coins: number; kzt: number };

export type DemoWalletSnapshot = {
  available: number;
  reserved: number;
  total: number;
  history: WalletTransaction[];
  packages: CoinPackage[];
};

type Outcome = "succeeded" | "failed" | "cancelled";

type Order = {
  id: string;
  package: CoinPackage;
  outcome: Outcome;
};

type Checkout =
  | { step: "select"; selectedCoins: number | null }
  | { step: "review"; package: CoinPackage }
  | { step: "submitting" | "retry"; order: Order }
  | { step: "receipt"; order: Order; outcome: Outcome };

type HistoryFilter = "all" | "topups" | "exchanges" | "rewards";

const walletUrl = "/api/demo/wallet";

const activityLabels = {
  welcome: "demoWalletWelcome",
  profile_reward: "demoWalletProfileReward",
  topup: "demoWalletTopupCompleted",
  topup_succeeded: "demoWalletTopupCompleted",
  topup_failed: "demoWalletTopupFailed",
  topup_cancelled: "demoWalletTopupCancelled",
  reserve: "demoWalletCoinsReserved",
  release: "demoWalletCoinsReleased",
  lesson_transfer: "demoWalletLessonTransfer",
  compensation_transfer: "demoWalletCompensation",
  swap_bonus: "demoWalletSwapBonus",
  refund: "demoWalletRefund",
  referral_reward: "demoWalletReferralReward",
  challenge_reward: "demoWalletReviewReward",
} as const;

const outcomeLabels = {
  succeeded: "demoWalletTopupCompleted",
  failed: "demoWalletTopupFailed",
  cancelled: "demoWalletTopupCancelled",
} as const;

const rewardKinds = new Set([
  "welcome",
  "profile_reward",
  "swap_bonus",
  "referral_reward",
  "challenge_reward",
]);

function historyGroup(kind: string): Exclude<HistoryFilter, "all"> {
  if (kind === "topup" || kind.startsWith("topup_")) return "topups";
  return rewardKinds.has(kind) ? "rewards" : "exchanges";
}

export function DemoWallet({
  onWalletChange,
  getReferenceHref,
}: {
  onWalletChange?: (wallet: DemoWalletSnapshot) => void;
  getReferenceHref?: (referenceId: string, kind: string) => string | undefined;
}) {
  const { language, translate: t } = useLanguage();
  const [wallet, setWallet] = useState<DemoWalletSnapshot | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const checkoutHeading = useRef<HTMLHeadingElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const checkoutStep = checkout?.step;
  const onWalletChangeRef = useRef(onWalletChange);

  useEffect(() => {
    onWalletChangeRef.current = onWalletChange;
  }, [onWalletChange]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadWallet() {
      try {
        const response = await fetch(walletUrl, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const loaded: DemoWalletSnapshot = await response.json();
        if (!controller.signal.aborted) {
          setWallet(loaded);
          onWalletChangeRef.current?.(loaded);
        }
      } catch {
        if (!controller.signal.aborted) setLoadFailed(true);
      }
    }

    void loadWallet();
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    if (
      checkoutStep === "select" ||
      checkoutStep === "review" ||
      checkoutStep === "retry" ||
      checkoutStep === "receipt"
    ) {
      checkoutHeading.current?.focus();
    }
  }, [checkoutStep]);

  async function sendOrder(order: Order) {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setCheckout({ step: "submitting", order });

    try {
      const response = await fetch(`${walletUrl}/topup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          id: order.id,
          coins: order.package.coins,
          outcome: order.outcome,
        }),
      });
      if (!response.ok) throw new Error();
      const result: { outcome: Outcome; wallet: DemoWalletSnapshot } =
        await response.json();
      if (!controller.signal.aborted) {
        setWallet(result.wallet);
        setCheckout({ step: "receipt", order, outcome: result.outcome });
        onWalletChangeRef.current?.(result.wallet);
      }
    } catch {
      if (!controller.signal.aborted) setCheckout({ step: "retry", order });
    } finally {
      activeRequest.current = null;
    }
  }

  function reviewPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checkout?.step !== "select") return;
    const selected = wallet?.packages.find(
      ({ coins }) => coins === checkout.selectedCoins,
    );
    if (selected) setCheckout({ step: "review", package: selected });
  }

  function submitOrder(outcome: Outcome) {
    if (checkout?.step === "review" && !activeRequest.current) {
      void sendOrder({
        id: crypto.randomUUID(),
        package: checkout.package,
        outcome,
      });
    }
  }

  function closeCheckout() {
    setCheckout(null);
    // The trigger already exists and becomes enabled after the state update.
    requestAnimationFrame(() => openButton.current?.focus());
  }

  const locale = intlLocale[language];
  const numbers = new Intl.NumberFormat(locale);
  const signedNumbers = new Intl.NumberFormat(locale, {
    signDisplay: "exceptZero",
  });
  const tenges = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "KZT",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  });

  const history = wallet?.history.filter((entry) => {
    if (filter === "all") return true;
    return historyGroup(entry.kind) === filter;
  });

  return (
    <div className={styles.wallet}>
      <section className={workspace.lead} aria-labelledby="demo-wallet-title">
        <h1 id="demo-wallet-title">{t("demoWalletTitle")}</h1>
        <p>{t("demoWalletIntro")}</p>
      </section>

      {loadFailed && (
        <section
          className={workspace.panel}
          aria-labelledby="demo-wallet-error"
        >
          <h2 id="demo-wallet-error">{t("demoWalletUnavailable")}</h2>
          <div>
            <button
              className={workspace.secondary}
              type="button"
              onClick={() => {
                setLoadFailed(false);
                setAttempt((current) => current + 1);
              }}
            >
              {t("prototypeRetry")}
            </button>
          </div>
        </section>
      )}

      {!wallet && !loadFailed && (
        <section className={workspace.panel} role="status">
          <p>{t("demoWalletLoading")}</p>
        </section>
      )}

      {wallet && (
        <>
          <section
            className={styles.balanceSheet}
            aria-labelledby="demo-wallet-balances"
          >
            <div className={styles.panelHeader}>
              <h2 id="demo-wallet-balances">{t("demoWalletBalances")}</h2>
            </div>
            <div className={styles.balanceOverview}>
              <dl className={styles.balances}>
                <div>
                  <dt>{t("demoWorkspaceAvailable")}</dt>
                  <dd data-testid="demo-wallet-available">
                    {numbers.format(wallet.available)} <small>SC</small>
                  </dd>
                </div>
                <div>
                  <dt>{t("demoWorkspaceReserved")}</dt>
                  <dd data-testid="demo-wallet-reserved">
                    {numbers.format(wallet.reserved)} <small>SC</small>
                  </dd>
                </div>
                <div>
                  <dt>{t("demoWalletTotal")}</dt>
                  <dd data-testid="demo-wallet-total">
                    {numbers.format(wallet.total)} <small>SC</small>
                  </dd>
                </div>
              </dl>
              <Image
                className={styles.pearl}
                src="/pearl/satin-pearl.webp"
                alt=""
                width={240}
                height={240}
                unoptimized
              />
            </div>
            <p className={styles.explanation}>{t("demoWalletGuarantee")}</p>
            <div className={styles.actions}>
              <button
                ref={openButton}
                className={`${workspace.primary} ${styles.action}`}
                type="button"
                disabled={Boolean(checkout) || wallet.packages.length === 0}
                onClick={() =>
                  setCheckout({ step: "select", selectedCoins: null })
                }
              >
                {t("demoWalletTopup")}
              </button>
              <Link className={styles.earn} href="/demo?view=rewards">
                {t("demoHomeEarn")}
              </Link>
              <a className={styles.ledger} href="#demo-wallet-activity">
                {t("demoWalletLedger")}
              </a>
            </div>
            {wallet.packages.length === 0 && (
              <p className={styles.explanation}>{t("demoWalletNoPackages")}</p>
            )}
          </section>

          {checkout && (
            <section
              className={workspace.panel}
              aria-labelledby="demo-wallet-checkout"
              aria-busy={checkout.step === "submitting"}
            >
              <div className={styles.panelHeader}>
                <h2
                  ref={checkoutHeading}
                  id="demo-wallet-checkout"
                  tabIndex={-1}
                >
                  {t(
                    checkout.step === "receipt"
                      ? outcomeLabels[checkout.outcome]
                      : "demoWalletTopup",
                  )}
                </h2>
                <p className={styles.mode}>{t("demoWalletSimulated")}</p>
              </div>

              {checkout.step === "select" && (
                <form className={styles.checkoutForm} onSubmit={reviewPackage}>
                  <p>{t("demoWalletModeDescription")}</p>
                  <fieldset className={styles.packageList}>
                    <legend>{t("demoWalletPackageLegend")}</legend>
                    {wallet.packages.map((coinPackage) => (
                      <label key={coinPackage.coins} className={styles.package}>
                        <input
                          type="radio"
                          name="demo-coin-package"
                          checked={checkout.selectedCoins === coinPackage.coins}
                          onChange={() =>
                            setCheckout({
                              step: "select",
                              selectedCoins: coinPackage.coins,
                            })
                          }
                        />
                        <strong>{numbers.format(coinPackage.coins)} SC</strong>
                        <span>{tenges.format(coinPackage.kzt)}</span>
                      </label>
                    ))}
                  </fieldset>
                  <div className={styles.actions}>
                    <button
                      className={`${workspace.primary} ${styles.action}`}
                      type="submit"
                      disabled={checkout.selectedCoins === null}
                    >
                      {t("demoWalletReview")}
                    </button>
                    <button
                      className={workspace.secondary}
                      type="button"
                      onClick={closeCheckout}
                    >
                      {t("demoWalletBack")}
                    </button>
                  </div>
                </form>
              )}

              {checkout.step === "review" && (
                <>
                  <p>{t("demoWalletModeDescription")}</p>
                  <dl className={styles.receipt}>
                    <div>
                      <dt>{t("demoWalletPackage")}</dt>
                      <dd>{numbers.format(checkout.package.coins)} SC</dd>
                    </div>
                    <div>
                      <dt>{t("demoWalletDemoAmount")}</dt>
                      <dd>{tenges.format(checkout.package.kzt)}</dd>
                    </div>
                  </dl>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={`${workspace.primary} ${styles.action}`}
                      onClick={() => submitOrder("succeeded")}
                    >
                      {t("demoWalletConfirm")}
                    </button>
                    <button
                      type="button"
                      className={workspace.secondary}
                      onClick={() => submitOrder("failed")}
                    >
                      {t("demoWalletSimulateFailure")}
                    </button>
                    <button
                      type="button"
                      className={workspace.secondary}
                      onClick={() => submitOrder("cancelled")}
                    >
                      {t("demoWalletCancel")}
                    </button>
                  </div>
                </>
              )}

              {checkout.step === "submitting" && (
                <p role="status">{t("demoWalletSubmitting")}</p>
              )}

              {checkout.step === "retry" && (
                <>
                  <p role="alert">{t("demoWalletOrderConnection")}</p>
                  <div>
                    <button
                      className={`${workspace.primary} ${styles.action}`}
                      type="button"
                      onClick={() => void sendOrder(checkout.order)}
                    >
                      {t("demoWalletRetryOrder")}
                    </button>
                  </div>
                </>
              )}

              {checkout.step === "receipt" && (
                <>
                  <p role="status">
                    {checkout.outcome === "succeeded"
                      ? t("demoWalletCoinsAdded").replace(
                          "{coins}",
                          numbers.format(checkout.order.package.coins),
                        )
                      : t("demoWalletBalanceUnchanged")}
                  </p>
                  <dl className={styles.receipt}>
                    <div>
                      <dt>{t("demoWalletPackage")}</dt>
                      <dd>{numbers.format(checkout.order.package.coins)} SC</dd>
                    </div>
                    <div>
                      <dt>{t("demoWalletDemoAmount")}</dt>
                      <dd>{tenges.format(checkout.order.package.kzt)}</dd>
                    </div>
                    <div>
                      <dt>{t("demoWalletOrderReference")}</dt>
                      <dd className={styles.reference}>{checkout.order.id}</dd>
                    </div>
                  </dl>
                  <div>
                    <button
                      type="button"
                      className={workspace.secondary}
                      onClick={closeCheckout}
                    >
                      {t("demoWalletBack")}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          <section
            className={workspace.panel}
            aria-labelledby="demo-wallet-activity"
          >
            <div className={styles.panelHeader}>
              <h2 id="demo-wallet-activity">{t("demoWalletActivity")}</h2>
              <div className={styles.filter}>
                <label htmlFor="demo-wallet-filter">
                  {t("demoWalletActivityFilter")}
                </label>
                <select
                  id="demo-wallet-filter"
                  value={filter}
                  onChange={(event) =>
                    setFilter(event.currentTarget.value as HistoryFilter)
                  }
                >
                  <option value="all">{t("demoWalletActivityAll")}</option>
                  <option value="topups">
                    {t("demoWalletActivityTopups")}
                  </option>
                  <option value="exchanges">
                    {t("demoWalletActivityExchanges")}
                  </option>
                  <option value="rewards">
                    {t("demoWalletActivityRewards")}
                  </option>
                </select>
              </div>
            </div>

            {!history?.length && (
              <p role="status" className={styles.explanation}>
                {t(
                  filter === "all"
                    ? "demoWalletNoActivity"
                    : "demoWalletNoFilteredActivity",
                )}
              </p>
            )}

            {history && history.length > 0 && (
              <ul className={styles.history}>
                {history.map((entry) => {
                  const kind = entry.kind as keyof typeof activityLabels;
                  const label = Object.hasOwn(activityLabels, kind)
                    ? activityLabels[kind]
                    : "demoWalletOtherTransaction";
                  const referenceHref = entry.referenceId
                    ? entry.relatedLessonExchange
                      ? `/demo?${new URLSearchParams({
                          view: "room",
                          exchange: entry.relatedLessonExchange,
                          lesson: entry.referenceId,
                        })}`
                      : getReferenceHref?.(entry.referenceId, entry.kind)
                    : undefined;
                  return (
                    <li className={styles.historyEntry} key={entry.id}>
                      <div className={styles.historySummary}>
                        <strong className={styles.activityLabel}>
                          <SkillCoinMark size={16} /> {t(label)}
                        </strong>
                        <time dateTime={entry.createdAt}>
                          {formatKazakhstanTime(
                            new Date(entry.createdAt),
                            language,
                          )}
                        </time>
                        {referenceHref && (
                          <a className={styles.entryLink} href={referenceHref}>
                            {t("demoWalletViewRelated")}
                          </a>
                        )}
                      </div>
                      <div className={styles.delta}>
                        {entry.availableDelta !== 0 && (
                          <p>
                            {t("demoWorkspaceAvailable")}{" "}
                            <strong>
                              {signedNumbers.format(entry.availableDelta)} SC
                            </strong>
                          </p>
                        )}
                        {entry.reservedDelta !== 0 && (
                          <p>
                            {t("demoWorkspaceReserved")}{" "}
                            <strong>
                              {signedNumbers.format(entry.reservedDelta)} SC
                            </strong>
                          </p>
                        )}
                        {entry.amountKzt !== null && (
                          <p>
                            {t("demoWalletDemoAmount")}{" "}
                            <strong>{tenges.format(entry.amountKzt)}</strong>
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
