"use client";

import Link from "next/link";
import Image from "next/image";
import { WalletPearl } from "./demo-wallet-art";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  Gift,
  History,
  LockKeyhole,
  X,
} from "lucide-react";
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
  activeHolds?: {
    id: string;
    partner: string;
    skill: string;
    kind: "SWAP" | "LESSON";
    confirmed: number;
    total: number;
    amount: number;
  }[];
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

const walletCopy = {
  en: {
    art: "Satin Pearl coin",
    holds: "Active guarantees",
    distribution: "Balance distribution",
    details: "Activity details",
    recorded: "Recorded",
    progress: "Confirmed lessons",
    next: "View agreement",
  },
  ru: {
    art: "Монета Satin Pearl",
    holds: "Действующие гарантии",
    distribution: "Распределение баланса",
    details: "Детали операции",
    recorded: "Записано",
    progress: "Подтверждённые занятия",
    next: "Открыть соглашение",
  },
  kk: {
    art: "Satin Pearl монетасы",
    holds: "Белсенді кепілдіктер",
    distribution: "Баланстың бөлінуі",
    details: "Операция мәліметі",
    recorded: "Тіркелді",
    progress: "Расталған сабақтар",
    next: "Келісімді ашу",
  },
} as const;

export function DemoWallet({
  onWalletChange,
  simulateFailure = false,
  getReferenceHref,
}: {
  simulateFailure?: boolean;
  onWalletChange?: (wallet: DemoWalletSnapshot) => void;
  getReferenceHref?: (referenceId: string, kind: string) => string | undefined;
}) {
  const { language, translate: t } = useLanguage();
  const copy = walletCopy[language];
  const [detail, setDetail] = useState<{
    entry: WalletTransaction;
    label: string;
    href?: string;
  }>();
  const detailDialog = useRef<HTMLDialogElement>(null);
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

  const dates = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Almaty",
    dateStyle: "long",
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
        {simulateFailure && (
          <p className={styles.mode}>{t("demoWalletSimulateFailure")}</p>
        )}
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
              <WalletPearl title={copy.art} />
            </div>
            {wallet.total > 0 && (
              <div
                className={styles.distribution}
                role="img"
                aria-label={`${copy.distribution} · ${t("demoWorkspaceAvailable")} ${wallet.available} SC · ${t("demoWorkspaceReserved")} ${wallet.reserved} SC`}
              >
                <span
                  style={{
                    width: `${(wallet.available / wallet.total) * 100}%`,
                  }}
                />
              </div>
            )}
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
                <Coins size={18} aria-hidden /> {t("demoWalletTopup")}
              </button>
              <Link className={styles.earn} href="/demo?view=rewards">
                <Gift size={18} aria-hidden /> {t("demoHomeEarn")}
              </Link>
              <a className={styles.ledger} href="#demo-wallet-activity">
                <History size={18} aria-hidden /> {t("demoWalletLedger")}
              </a>
            </div>
            {wallet.packages.length === 0 && (
              <p className={styles.explanation}>{t("demoWalletNoPackages")}</p>
            )}
          </section>

          {Boolean(wallet.activeHolds?.length) && (
            <section
              className={styles.holdPanel}
              aria-labelledby="demo-wallet-holds"
            >
              <h2 id="demo-wallet-holds">{copy.holds}</h2>
              <ul>
                {wallet.activeHolds?.map((hold) => (
                  <li key={hold.id}>
                    <SkillCoinMark size={24} />
                    <div>
                      <strong>
                        {hold.partner} · {hold.skill}
                      </strong>
                      <p>
                        {t(
                          hold.kind === "SWAP"
                            ? "demoMatchSwap"
                            : "demoMatchLesson",
                        )}{" "}
                        · {copy.progress} {hold.confirmed}/{hold.total}
                      </p>
                      {hold.kind === "SWAP" && (
                        <progress
                          aria-label={copy.progress}
                          value={hold.confirmed}
                          max={hold.total}
                        />
                      )}
                    </div>
                    <strong>{numbers.format(hold.amount)} SC</strong>
                    <Link
                      href={`/demo?view=exchanges&id=${hold.id}`}
                      className={styles.iconAction}
                      title={copy.next}
                      aria-label={copy.next}
                    >
                      <ArrowUpRight size={19} aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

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
                    {wallet.packages.map((coinPackage, index) => (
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
                        <span
                          className={styles.packageArt}
                          data-stack={index}
                          aria-hidden="true"
                        >
                          {Array.from({ length: index + 1 }, (_, i) => (
                            <Image
                              key={i}
                              src="/pearl/satin-pearl.webp"
                              alt=""
                              width={52}
                              height={52}
                              unoptimized
                            />
                          ))}
                        </span>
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
                      onClick={() =>
                        submitOrder(simulateFailure ? "failed" : "succeeded")
                      }
                    >
                      {t("demoWalletConfirm")}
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
                <div
                  className={styles.receiptStage}
                  data-outcome={checkout.outcome}
                >
                  {checkout.outcome === "succeeded" && (
                    <span className={styles.receiptPearl} aria-hidden="true">
                      <SkillCoinMark size={24} />
                    </span>
                  )}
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
                </div>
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
                {history.map((entry, index) => {
                  const kind = entry.kind as keyof typeof activityLabels;
                  const label = t(
                    Object.hasOwn(activityLabels, kind)
                      ? activityLabels[kind]
                      : "demoWalletOtherTransaction",
                  );
                  const date = dates.format(new Date(entry.createdAt));
                  const dayStarts =
                    index === 0 ||
                    dates.format(new Date(history[index - 1].createdAt)) !==
                      date;
                  const href = entry.referenceId
                    ? entry.relatedLessonExchange
                      ? `/demo?${new URLSearchParams({ view: "room", exchange: entry.relatedLessonExchange, lesson: entry.referenceId })}`
                      : getReferenceHref?.(entry.referenceId, entry.kind)
                    : undefined;
                  const Icon =
                    entry.reservedDelta > 0
                      ? LockKeyhole
                      : rewardKinds.has(kind)
                        ? Gift
                        : entry.availableDelta < 0
                          ? ArrowUpRight
                          : entry.availableDelta > 0
                            ? ArrowDownLeft
                            : History;
                  return (
                    <li className={styles.activityRow} key={entry.id}>
                      {dayStarts && <h3>{date}</h3>}
                      <button
                        type="button"
                        className={styles.activityButton}
                        onClick={() => {
                          setDetail({ entry, label, href });
                          detailDialog.current?.showModal();
                        }}
                      >
                        <span className={styles.activityIcon}>
                          <Icon size={19} aria-hidden />
                        </span>
                        <span>
                          <strong>{label}</strong>
                          <small>{copy.recorded}</small>
                        </span>
                        <strong>
                          {signedNumbers.format(entry.availableDelta)} SC
                        </strong>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <dialog
            ref={detailDialog}
            className={styles.activityDialog}
            aria-labelledby="demo-wallet-transaction-title"
          >
            {detail && (
              <>
                <header>
                  <div>
                    <small>{copy.details}</small>
                    <h2 id="demo-wallet-transaction-title">{detail.label}</h2>
                  </div>
                  <button
                    type="button"
                    className={styles.iconAction}
                    aria-label={t("demoWalletBack")}
                    onClick={() => detailDialog.current?.close()}
                  >
                    <X size={20} aria-hidden />
                  </button>
                </header>
                <time dateTime={detail.entry.createdAt}>
                  {formatKazakhstanTime(
                    new Date(detail.entry.createdAt),
                    language,
                  )}
                </time>
                <dl className={styles.receipt}>
                  <div>
                    <dt>{t("demoWorkspaceAvailable")}</dt>
                    <dd>
                      {signedNumbers.format(detail.entry.availableDelta)} SC
                    </dd>
                  </div>
                  <div>
                    <dt>{t("demoWorkspaceReserved")}</dt>
                    <dd>
                      {signedNumbers.format(detail.entry.reservedDelta)} SC
                    </dd>
                  </div>
                  {detail.entry.amountKzt !== null && (
                    <div>
                      <dt>{t("demoWalletDemoAmount")}</dt>
                      <dd>{tenges.format(detail.entry.amountKzt)}</dd>
                    </div>
                  )}
                </dl>
                <p className={styles.recorded}>
                  <Check size={17} aria-hidden /> {copy.recorded}
                </p>
                {detail.href && (
                  <Link href={detail.href} className={workspace.primary}>
                    {t("demoWalletViewRelated")}
                  </Link>
                )}
              </>
            )}
          </dialog>
        </>
      )}
    </div>
  );
}
