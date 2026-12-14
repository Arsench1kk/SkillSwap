"use client";

import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "@/src/i18n/provider";
import { authClient } from "@/src/lib/auth-client";
import styles from "./demo-workspace.module.css";

const rehearsalAccounts = [
  ["arsen", "Arsen Demo"],
  ["aisha", "Aisha Demo"],
  ["daniyar", "Daniyar Demo"],
  ["aruzhan", "Aruzhan Demo"],
  ["mira", "Mira Demo"],
  ["reviewer", null],
] as const;

export function DemoLaunch({
  signedIn,
  liveAi,
  canRehearse,
}: {
  signedIn: boolean;
  liveAi: boolean;
  canRehearse: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const lab = {
    en: [
      "Practice workspace",
      "Checkout failure rehearsal",
      "Open historical pilot",
    ],
    ru: [
      "Учебная среда",
      "Проверить отказ пополнения",
      "Открыть исторический пилот",
    ],
    kk: [
      "Оқу ортасы",
      "Балансты толтыру қатесін тексеру",
      "Бұрынғы пилотты ашу",
    ],
  }[language];
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function switchTo(href: string) {
    if (pending) return;
    setPending(true);
    setFailed(false);
    try {
      const result = await authClient.signOut();
      if (!result.error) {
        window.location.assign(href);
        return;
      }
    } catch {
      // Leave the current session visible if the connection fails.
    }
    setPending(false);
    setFailed(true);
  }

  return (
    <>
      <section className={styles.lead}>
        <p className={styles.eyebrow}>
          {t(liveAi ? "demoLaunchLive" : "demoLaunchOffline")}
        </p>
        <h1>{lab[0]}</h1>
        <p>{t("demoLaunchIntro")}</p>
        <div className={styles.rehearsalActions}>
          {!signedIn && (
            <Link className={styles.primary} href="/signup?entry=demo">
              {t("onboardingCreateAccount")}
            </Link>
          )}
          <Link className={styles.secondary} href="/demo?view=explore">
            {t("demoLaunchPreview")}
          </Link>
        </div>
      </section>
      {(!signedIn || canRehearse) && (
        <section className={styles.panel}>
          <h2>{t("demoLaunchAccounts")}</h2>
          <ul className={styles.rehearsalPaths}>
            <li>{t("demoLaunchSwapPath")}</li>
            <li>{t("demoLaunchPaidPath")}</li>
            <li>{t("demoLaunchDisputePath")}</li>
          </ul>
          <p>{t("demoLaunchSeparate")}</p>
          <ul className={styles.rehearsalAccounts}>
            {rehearsalAccounts.map(([alias, name]) => {
              const href = "/login?entry=demo&persona=" + alias;
              const label = name ?? t("demoLaunchAdmin");
              return (
                <li key={alias}>
                  {signedIn ? (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={pending}
                      onClick={() => void switchTo(href)}
                    >
                      {t("demoLaunchSwitch")} · {label}
                    </button>
                  ) : (
                    <Link className={styles.secondary} href={href}>
                      {t("demoLaunchSignIn")} {label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          {canRehearse && (
            <div className={styles.rehearsalActions}>
              <Link
                className={styles.secondary}
                href="/demo?view=wallet&scenario=topup-failure"
              >
                {lab[1]}
              </Link>
              <Link className={styles.textAction} href="/prototype">
                {lab[2]}
              </Link>
            </div>
          )}
          {failed && <p role="alert">{t("prototypeSignOutFailed")}</p>}
        </section>
      )}
    </>
  );
}
