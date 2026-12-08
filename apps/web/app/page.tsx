"use client";

import {
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  Clock3,
  Coins,
  LockKeyhole,
} from "lucide-react";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useTranslations } from "@/src/i18n/provider";
import styles from "./demo-landing.module.css";

const questions = [
  ["demoLandingFaqMatch", "demoLandingFaqMatchAnswer"],
  ["demoLandingFaqMissed", "demoLandingFaqMissedAnswer"],
  ["demoLandingFaqMoney", "demoLandingFaqMoneyAnswer"],
] as const;

export default function Home() {
  const t = useTranslations();

  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#content">
        {t("demoLandingSkip")}
      </a>
      <header className={styles.header}>
        <Link className={styles.wordmark} href="/">
          <span className={styles.brandMark} aria-hidden="true">
            s
          </span>
          {t("brand")}
        </Link>
        <div className={styles.headerActions}>
          <LanguageSwitcher />
          <Link className={styles.textLink} href="/login?entry=demo">
            {t("onboardingLogIn")}
          </Link>
        </div>
      </header>

      <main id="content" className={styles.main} tabIndex={-1}>
        <section className={styles.hero} aria-labelledby="welcome-title">
          <div className={styles.intro}>
            <p className={styles.kicker}>{t("demoLandingAudience")}</p>
            <h1 id="welcome-title">
              <span>{t("demoLandingHeadlineTeach")}</span>{" "}
              <span>{t("demoLandingHeadlineLearn")}</span>
            </h1>
            <p className={styles.lead}>{t("demoLandingLead")}</p>
            <div className={styles.actions}>
              <Link className={styles.primary} href="/demo">
                {t("demoLandingTry")}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link className={styles.textLink} href="/signup?entry=demo">
                {t("onboardingCreateAccount")}
              </Link>
            </div>
          </div>

          <figure className={styles.example}>
            <figcaption className={styles.exampleHeader}>
              <div>
                <p className={styles.kicker}>{t("demoLandingMatchTitle")}</p>
                <p className={styles.sampleLine}>{t("demoLandingSample")}</p>
              </div>
              <span className={styles.duration}>
                <Clock3 size={16} aria-hidden="true" />
                {t("demoLandingDuration")}
              </span>
            </figcaption>
            <div className={styles.exchange}>
              <div className={styles.person}>
                <p className={styles.personName}>{t("demoLandingArsen")}</p>
                <dl className={styles.skills}>
                  <div>
                    <dt>{t("demoLandingTeaches")}</dt>
                    <dd>Python</dd>
                  </div>
                  <div>
                    <dt>{t("demoLandingLearns")}</dt>
                    <dd>Figma</dd>
                  </div>
                </dl>
              </div>
              <ArrowLeftRight
                className={styles.exchangeIcon}
                size={24}
                aria-hidden="true"
              />
              <div className={styles.person}>
                <p className={styles.personName}>{t("demoLandingAisha")}</p>
                <dl className={styles.skills}>
                  <div>
                    <dt>{t("demoLandingTeaches")}</dt>
                    <dd>Figma</dd>
                  </div>
                  <div>
                    <dt>{t("demoLandingLearns")}</dt>
                    <dd>Python</dd>
                  </div>
                </dl>
              </div>
            </div>
            <div className={styles.guarantee}>
              <LockKeyhole size={20} aria-hidden="true" />
              <p>
                <strong>{t("demoLandingExampleReserve")}</strong>
                <span>{t("demoLandingExampleReturn")}</span>
              </p>
            </div>
          </figure>
        </section>

        <section className={styles.formats} aria-labelledby="formats-heading">
          <h2 id="formats-heading">{t("demoLandingFormats")}</h2>
          <div className={styles.formatGrid}>
            <article className={styles.format}>
              <ArrowLeftRight size={22} aria-hidden="true" />
              <div>
                <h3>{t("demoLandingSwap")}</h3>
                <p>{t("demoLandingSwapBody")}</p>
              </div>
            </article>
            <article className={styles.format}>
              <Coins size={22} aria-hidden="true" />
              <div>
                <h3>{t("demoLandingLesson")}</h3>
                <p>{t("demoLandingLessonBody")}</p>
              </div>
            </article>
          </div>
        </section>

        <section className={styles.faq} aria-labelledby="faq-heading">
          <h2 id="faq-heading">{t("demoLandingFaq")}</h2>
          <div className={styles.questions}>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {t(question)}
                  <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <p>{t(answer)}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <Link className={styles.textLink} href="/request">
          {t("demoLandingPilotRequest")}
        </Link>
        <Link className={styles.textLink} href="/privacy">
          {t("requestPrivacyLink")}
        </Link>
      </footer>
    </div>
  );
}
