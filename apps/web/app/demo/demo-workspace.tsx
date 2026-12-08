"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowRightLeft,
  Bell,
  Compass,
  Home,
  LockKeyhole,
  Wallet,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PublicPageLoading } from "@/components/public-page-loading";
import { useTranslations } from "@/src/i18n/provider";
import { authClient } from "@/src/lib/auth-client";
import styles from "./demo-workspace.module.css";

const exploreUrl = "/demo?view=explore";
const exampleWallet = { available: 200, reserved: 100 } as const;

const sampleProfiles = [
  {
    name: "Aisha Demo",
    initials: "AD",
    city: "prototypeAlmaty",
    teaches: "Figma",
    learns: "Python",
    bio: "demoWorkspaceAishaBio",
  },
  {
    name: "Daniyar Demo",
    initials: "DD",
    city: "prototypeAstana",
    teaches: "Excel, SQL",
    learns: null,
    bio: "demoWorkspaceDaniyarBio",
  },
  {
    name: "Arsen Demo",
    initials: "AD",
    city: "prototypeAlmaty",
    teaches: "Python, SQL",
    learns: "Figma",
    bio: "demoWorkspaceArsenBio",
  },
] as const;

export function DemoWorkspace() {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const exploring = params.get("view") === "explore";
  const { data, error, isPending, refetch } = authClient.useSession();
  const signedInName = data?.user.name;
  const [signOutState, setSignOutState] = useState<
    "idle" | "pending" | "error"
  >("idle");

  async function signOut() {
    setSignOutState("pending");
    try {
      const result = await authClient.signOut();
      if (!result.error) {
        router.replace("/");
        return;
      }
    } catch {
      // Keep the current workspace visible if the connection fails.
    }
    setSignOutState("error");
  }

  if (error) {
    return (
      <main className="public-page">
        <div className="public-content">
          <section className="public-panel">
            <p role="alert">{t("authRequestError")}</p>
            <button
              className={styles.secondary}
              type="button"
              onClick={() => void refetch()}
            >
              {t("prototypeRetry")}
            </button>
          </section>
        </div>
      </main>
    );
  }

  if (isPending) return <PublicPageLoading />;

  return (
    <div className={styles.frame}>
      <a className={styles.skip} href="#demo-content">
        {t("demoWorkspaceSkip")}
      </a>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.mark} aria-hidden="true">
              s
            </span>
            {t("brand")}
          </Link>
          <div className={styles.account}>
            <Link className={styles.walletShortcut} href="/demo#demo-wallet">
              <Wallet size={18} aria-hidden="true" />
              <span>
                {t("demoWorkspaceWalletExample")}{" "}
                <strong>{exampleWallet.available} SC</strong>
              </span>
            </Link>
            <details className={styles.notifications}>
              <summary aria-label={t("prototypeNotificationLabel")}>
                <Bell size={18} aria-hidden="true" />
              </summary>
              <p>{t("demoWorkspaceNotificationsPreview")}</p>
            </details>
            <LanguageSwitcher />
            {signedInName ? (
              <button
                className={styles.secondary}
                type="button"
                disabled={signOutState === "pending"}
                onClick={() => void signOut()}
              >
                {t(
                  signOutState === "pending"
                    ? "authSubmitting"
                    : "prototypeSignOut",
                )}
              </button>
            ) : (
              <Link className={styles.secondary} href="/login?entry=demo">
                {t("onboardingLogIn")}
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className={styles.layout}>
        <nav className={styles.navigation} aria-label={t("workspaceNavigate")}>
          <Link href="/demo" aria-current={exploring ? undefined : "page"}>
            <Home size={19} aria-hidden="true" /> {t("prototypeNavHome")}
          </Link>
          <Link href={exploreUrl} aria-current={exploring ? "page" : undefined}>
            <Compass size={19} aria-hidden="true" /> {t("demoWorkspaceExplore")}
          </Link>
        </nav>

        <main id="demo-content" className={styles.content} tabIndex={-1}>
          {signOutState === "error" && (
            <p className={styles.notice} role="alert">
              {t("prototypeSignOutFailed")}
            </p>
          )}
          <p className={styles.notice}>{t("demoWorkspaceNotice")}</p>
          {exploring ? <Explore /> : <HomeContent name={signedInName} />}
        </main>
      </div>
    </div>
  );
}

function HomeContent({ name }: { name?: string }) {
  const t = useTranslations();
  const partner = sampleProfiles[0];

  return (
    <>
      <section className={styles.lead} aria-labelledby="demo-home-heading">
        {name && <p className={styles.eyebrow}>{name}</p>}
        <h1 id="demo-home-heading">{t("demoWorkspaceHomeTitle")}</h1>
        <p>{t("demoWorkspaceHomeText")}</p>
        <Link className={styles.primary} href={exploreUrl}>
          {t("demoWorkspaceExplore")}{" "}
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>

      <div className={styles.homeGrid}>
        <section className={styles.panel} aria-labelledby="demo-swap-heading">
          <h2 id="demo-swap-heading">
            <ArrowRightLeft size={20} aria-hidden="true" />{" "}
            {t("demoWorkspaceSwapExample")}
          </h2>
          <p className={styles.subtle}>{t("demoWorkspaceSwapExampleText")}</p>
          <dl className={styles.commitments}>
            <div>
              <dt>{t("demoWorkspaceYouTeach")}</dt>
              <dd>{partner.learns}</dd>
            </div>
            <div>
              <dt>{t("demoWorkspaceYouLearn")}</dt>
              <dd>{partner.teaches}</dd>
            </div>
          </dl>
          <p className={styles.partner}>
            <span className={styles.initials} aria-hidden="true">
              {partner.initials}
            </span>{" "}
            {partner.name}
          </p>
        </section>

        <section
          id="demo-wallet"
          className={styles.panel}
          aria-labelledby="demo-wallet-heading"
          tabIndex={-1}
        >
          <h2 id="demo-wallet-heading">
            <Wallet size={21} aria-hidden="true" />{" "}
            {t("demoWorkspaceWalletExample")}
          </h2>
          <dl className={styles.balances}>
            <div>
              <dt>{t("demoWorkspaceAvailable")}</dt>
              <dd>{exampleWallet.available} SC</dd>
            </div>
            <div>
              <dt>{t("demoWorkspaceReserved")}</dt>
              <dd>{exampleWallet.reserved} SC</dd>
            </div>
          </dl>
          <p className={styles.guarantee}>
            <LockKeyhole size={17} aria-hidden="true" />{" "}
            {t("demoWorkspaceGuarantee")}
          </p>
        </section>
      </div>
    </>
  );
}

function Explore() {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const search = query.trim().toLocaleLowerCase();
  const results = sampleProfiles.filter((profile) =>
    [
      profile.name,
      t(profile.city),
      profile.teaches,
      profile.learns ?? t("demoWorkspaceEnglish"),
    ].some((value) => value.toLocaleLowerCase().includes(search)),
  );

  return (
    <>
      <section className={styles.lead} aria-labelledby="demo-explore-heading">
        <h1 id="demo-explore-heading">{t("demoWorkspaceExplore")}</h1>
        <p>{t("demoWorkspaceExploreText")}</p>
      </section>
      <section
        className={styles.catalog}
        aria-label={t("demoWorkspaceCatalog")}
      >
        <label className={styles.search}>
          <span>{t("demoWorkspaceSearch")}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        {results.length === 0 && (
          <div className={styles.panel} role="status">
            <h2>{t("mentorDiscoveryNoResults")}</h2>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => setQuery("")}
            >
              {t("prototypeClearFilters")}
            </button>
          </div>
        )}
        <div className={styles.profileList} hidden={results.length === 0}>
          {results.map((profile) => (
            <article className={styles.panel} key={profile.name}>
              <div className={styles.profileHead}>
                <span className={styles.initials} aria-hidden="true">
                  {profile.initials}
                </span>
                <div>
                  <h2>{profile.name}</h2>
                  <p className={styles.subtle}>{t(profile.city)}</p>
                </div>
              </div>
              <dl className={styles.commitments}>
                <div>
                  <dt>{t("demoWorkspaceTeaches")}</dt>
                  <dd>{profile.teaches}</dd>
                </div>
                <div>
                  <dt>{t("demoWorkspaceLearns")}</dt>
                  <dd>{profile.learns ?? t("demoWorkspaceEnglish")}</dd>
                </div>
              </dl>
              <details className={styles.profileDetails}>
                <summary>{t("demoWorkspaceProfile")}</summary>
                <p>{t(profile.bio)}</p>
              </details>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
