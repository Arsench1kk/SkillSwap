"use client";

import {
  ArrowLeftRight,
  ArrowRight,
  CalendarCheck,
  ChevronDown,
  Clock3,
  Coins,
  Compass,
  LockKeyhole,
  Target,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useLanguage } from "@/src/i18n/provider";
import { intlLocale } from "@/src/i18n/config";
import { economy } from "@/src/contracts/demo-economy";
import { demoPolishCopy } from "./demo-polish-copy";
import styles from "./demo-landing.module.css";

const questions = [
  ["demoLandingFaqMatch", "demoLandingFaqMatchAnswer"],
  ["demoLandingFaqMissed", "demoLandingFaqMissedAnswer"],
  ["demoLandingFaqMoney", "demoLandingFaqMoneyAnswer"],
] as const;

const pair = [
  { name: "demoLandingAisha", teaches: "Figma", learns: "Python" },
  { name: "demoLandingArsen", teaches: "Python", learns: "Figma" },
] as const;

const steps = [
  { title: "goalTitle", body: "goalBody", icon: Target },
  { title: "matchTitle", body: "matchBody", icon: Compass },
  { title: "lessonTitle", body: "lessonBody", icon: CalendarCheck },
] as const;

export default function Home() {
  const { language, translate: t } = useLanguage();
  const copy = demoPolishCopy[language];
  const examplePackage = economy.topups[0];
  const topUpPrice = new Intl.NumberFormat(intlLocale[language], {
    style: "currency",
    currency: "KZT",
    maximumFractionDigits: 0,
  }).format(examplePackage.kzt);

  return (
    <div className={`skill-canvas ${styles.page}`}>
      <a className={styles.skipLink} href="#content">
        {t("demoLandingSkip")}
      </a>
      <header className={styles.header}>
        <Link className={styles.wordmark} href="/">
          <span className={styles.brandMark} aria-hidden="true">
            <ArrowLeftRight size={19} />
          </span>
          {t("brand")}
        </Link>
        <nav className={styles.headerNav} aria-label={copy.navigation}>
          <a href="#process">{copy.process}</a>
          <a href="#formats">{t("demoLandingFormats")}</a>
          <a href="#questions">{t("demoLandingFaq")}</a>
        </nav>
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
            <div className={styles.portrait}>
              <Image
                fill
                preload
                src="/demo-assets/e101-students.webp"
                alt=""
                sizes="(max-width: 879px) 100vw, 620px"
              />
            </div>
            <figcaption className={styles.exampleCaption}>
              <div className={styles.exampleHeader}>
                <div>
                  <p className={styles.kicker}>{t("demoLandingMatchTitle")}</p>
                  <p className={styles.sampleLine}>{t("demoLandingSample")}</p>
                </div>
                <span className={styles.duration}>
                  <Clock3 size={16} aria-hidden="true" />
                  {t("demoLandingDuration")}
                </span>
              </div>
              <div className={styles.exchange}>
                {pair.map((student) => (
                  <div className={styles.person} key={student.name}>
                    <p className={styles.personName}>{t(student.name)}</p>
                    <dl className={styles.skills}>
                      <div>
                        <dt>{t("demoLandingTeaches")}</dt>
                        <dd>{student.teaches}</dd>
                      </div>
                      <div>
                        <dt>{t("demoLandingLearns")}</dt>
                        <dd>{student.learns}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
                <ArrowLeftRight
                  className={styles.exchangeIcon}
                  size={18}
                  aria-hidden="true"
                />
              </div>
              <div className={styles.guarantee}>
                <LockKeyhole size={18} aria-hidden="true" />
                <p>
                  <strong>{t("demoLandingExampleReserve")}</strong>
                  <span>{t("demoLandingExampleReturn")}</span>
                </p>
              </div>
            </figcaption>
          </figure>
        </section>

        <section
          id="process"
          className={styles.process}
          aria-labelledby="process-heading"
        >
          <h2 id="process-heading">{copy.process}</h2>
          <ol className={styles.steps}>
            {steps.map(({ title, body, icon: Icon }) => (
              <li key={title}>
                <Icon size={22} aria-hidden="true" />
                <div>
                  <h3>{copy[title]}</h3>
                  <p>{copy[body]}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="formats"
          className={styles.formats}
          aria-labelledby="formats-heading"
        >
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

        <section className={styles.coins} aria-labelledby="coins-heading">
          <span className={styles.coinMark} aria-hidden="true">
            <Coins size={24} />
          </span>
          <div>
            <h2 id="coins-heading">{copy.coinsTitle}</h2>
            <p>{copy.coinsBody}</p>
            <p>
              {copy.fundingBody
                .replace("{coins}", String(examplePackage.coins))
                .replace("{price}", topUpPrice)}
            </p>
          </div>
        </section>

        <section
          id="questions"
          className={styles.faq}
          aria-labelledby="faq-heading"
        >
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
