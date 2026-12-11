"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useLanguage } from "@/src/i18n/provider";
import { authFirstConnectionCopy } from "@/src/i18n/auth-first-connection-copy";
import styles from "./auth-concept.module.css";

export function AuthShell({ children }: { children: ReactNode }) {
  const { language, translate: t } = useLanguage();
  const copy = authFirstConnectionCopy[language];
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.wordmark}>
          <Image
            src="/pearl/koi-a.svg"
            alt=""
            width={36}
            height={36}
            priority
          />
          <span>{t("brand")}</span>
        </Link>
        <div className={styles.headerTools}>
          <Link className={styles.backLink} href="/">
            <ArrowLeft size={18} aria-hidden />
            <span>{t("onboardingBackHome")}</span>
          </Link>
          <LanguageSwitcher />
        </div>
      </header>
      <div className={styles.layout}>
        <div className={styles.waterStory}>
          <div className={styles.artCopy}>
            <p className={styles.chapter}>{copy.firstConnection}</p>
            <p className={styles.artTitle}>
              <span>{copy.learn}</span>
              <span>{copy.share}</span>
            </p>
            <p className={styles.artNote}>{copy.together}</p>
          </div>
          <div className={styles.artwork} aria-hidden="true">
            <div className={styles.ripple} />
            <div className={styles.blueKoi} />
            <div className={styles.pearlKoi} />
          </div>
        </div>
        <section className={styles.formPanel} aria-labelledby="auth-title">
          {children}
        </section>
      </div>
    </main>
  );
}
