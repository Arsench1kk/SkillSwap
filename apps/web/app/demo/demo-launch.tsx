"use client";

import Link from "next/link";
import { useTranslations } from "@/src/i18n/provider";
import styles from "./demo-workspace.module.css";

const rehearsalAccounts = [
  ["arsen", "Arsen Demo"],
  ["aisha", "Aisha Demo"],
  ["daniyar", "Daniyar Demo"],
  ["aruzhan", "Aruzhan Demo"],
  ["mira", "Mira Demo"],
  ["reviewer", null],
] as const;

export function DemoLaunch() {
  const t = useTranslations();
  return (
    <>
      <section className={styles.lead}>
        <h1>{t("demoLaunchTitle")}</h1>
        <p>{t("demoLaunchIntro")}</p>
        <Link className={styles.primary} href="/signup?entry=demo">
          {t("onboardingCreateAccount")}
        </Link>
        <Link className={styles.secondary} href="/demo?view=explore">
          {t("demoLaunchPreview")}
        </Link>
      </section>
      <section className={styles.panel}>
        <h2>{t("demoLaunchAccounts")}</h2>
        <ul>
          {rehearsalAccounts.map(([alias, name]) => (
            <li key={alias}>
              <Link
                className={styles.secondary}
                href={`/login?entry=demo&persona=${alias}`}
              >
                {t("demoLaunchSignIn")} {name ?? t("demoLaunchAdmin")}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
