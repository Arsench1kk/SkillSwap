"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowRightLeft,
  Bell,
  Compass,
  CalendarDays,
  ChevronDown,
  ArrowLeftRight,
  ShieldAlert,
  Home,
  LockKeyhole,
  Gift,
  ChartNoAxesCombined,
  MessageCircle,
  UserRound,
  Search,
  Settings,
  Wallet,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PublicPageLoading } from "@/components/public-page-loading";
import { useTranslations } from "@/src/i18n/provider";
import { authClient } from "@/src/lib/auth-client";
import type { DemoProfile } from "@/src/contracts/demo-profile";
import { DemoProfileEditor } from "./profile-editor";
import { DemoCatalog } from "./demo-catalog";
import { DemoMatch } from "./demo-match";
import { DemoOffer } from "./demo-offer";
import { DemoExchanges } from "./demo-exchanges";
import { DemoSessions } from "./demo-sessions";
import { DemoMessages } from "./demo-messages";
import { DemoNotifications } from "./demo-notifications";
import { DemoFeedback } from "./demo-feedback";
import { DemoRewards } from "./demo-rewards";
import { DemoAnalytics } from "./demo-analytics";
import { DemoLearning } from "./demo-learning";
import { DemoHomeActivity } from "./demo-home-activity";
import { DemoLaunch } from "./demo-launch";
import { DemoSessionRoom } from "./demo-session-room";
import { DemoTrustQueue } from "./demo-trust";
import {
  DemoOwnProfile,
  DemoRecommendations,
  DemoRewardShortcut,
  DemoSettings,
} from "./demo-account-details";
import { DemoDisputes } from "./demo-disputes";
import { DemoWallet, type DemoWalletSnapshot } from "./demo-wallet";
import styles from "./demo-workspace.module.css";

const exploreUrl = "/demo?view=explore";
const profileUrl = "/demo?view=profile";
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

type ProfileResult = {
  accountId: string;
  profile: DemoProfile | null;
  failed?: boolean;
};

export function DemoWorkspace({
  persistedProfiles,
  liveAi,
}: {
  persistedProfiles: boolean;
  liveAi: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view");
  const [expandedNav, setExpandedNav] = useState(false);
  const exploring = view === "explore";
  const launch = persistedProfiles && view === "launch";
  const { data, error, isPending, refetch } = authClient.useSession();
  const signedInName = data?.user.name;
  const accountId = data?.user.id;
  const editingProfile =
    persistedProfiles && Boolean(accountId) && params.get("view") === "profile";
  const ownProfile = persistedProfiles && Boolean(accountId) && view === "me";
  const settings =
    persistedProfiles && Boolean(accountId) && view === "settings";
  const trust = persistedProfiles && Boolean(accountId) && view === "trust";
  const initialQuery = params.get("q") ?? "";
  const partnerId = params.get("profile") ?? "";
  const matching = persistedProfiles && Boolean(accountId) && view === "match";
  const offerPreview =
    persistedProfiles && Boolean(accountId) && view === "offer";
  const exchanges =
    persistedProfiles && Boolean(accountId) && view === "exchanges";
  const sessions =
    persistedProfiles && Boolean(accountId) && view === "sessions";
  const room = persistedProfiles && Boolean(accountId) && view === "room";
  const disputes =
    persistedProfiles && Boolean(accountId) && view === "disputes";
  const [adminOwner, setAdminOwner] = useState<string>();
  useEffect(() => {
    if (!persistedProfiles || !accountId) return;
    const controller = new AbortController();
    const owner = accountId;
    async function checkAdmin() {
      const response = await fetch("/api/demo/permissions", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) return;
      const permissions: { admin: boolean } = await response.json();
      if (!controller.signal.aborted && permissions.admin) setAdminOwner(owner);
    }
    void checkAdmin().catch(() => {});
    return () => controller.abort();
  }, [persistedProfiles, accountId]);

  const messages =
    persistedProfiles && Boolean(accountId) && view === "messages";
  const notifications =
    persistedProfiles && Boolean(accountId) && view === "notifications";
  const feedback =
    persistedProfiles && Boolean(accountId) && view === "feedback";
  const [inbox, setInbox] = useState<{ owner: string; unread: number }>();
  const unread = inbox?.owner === accountId ? (inbox?.unread ?? 0) : 0;
  const updateUnread = useCallback(
    (count: number) => {
      if (accountId) setInbox({ owner: accountId, unread: count });
    },
    [accountId],
  );
  useEffect(() => {
    if (!persistedProfiles || !accountId || notifications) return;
    const controller = new AbortController();
    async function loadInbox() {
      const response = await fetch("/api/demo/notifications", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) return;
      const result: { unread: number } = await response.json();
      if (!controller.signal.aborted) updateUnread(result.unread);
    }
    void loadInbox().catch(() => {});
    return () => controller.abort();
  }, [accountId, persistedProfiles, notifications, updateUnread, view]);

  const analytics =
    persistedProfiles && Boolean(accountId) && view === "analytics";
  const rewards = persistedProfiles && Boolean(accountId) && view === "rewards";
  const walletView =
    persistedProfiles && Boolean(accountId) && view === "wallet";
  const [walletState, setWalletState] = useState<{
    owner: string;
    wallet: DemoWalletSnapshot;
  }>();
  const wallet =
    walletState?.owner === accountId ? walletState?.wallet : undefined;
  useEffect(() => {
    if (!persistedProfiles || !accountId || walletView) return;
    const controller = new AbortController();
    const owner = accountId;
    async function loadWallet() {
      const response = await fetch("/api/demo/wallet", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) return;
      const result: DemoWalletSnapshot = await response.json();
      if (!controller.signal.aborted) setWalletState({ owner, wallet: result });
    }
    void loadWallet().catch(() => {});
    return () => controller.abort();
  }, [accountId, persistedProfiles, walletView, view]);
  const [profileResult, setProfileResult] = useState<ProfileResult | null>(
    null,
  );
  const [profileAttempt, setProfileAttempt] = useState(0);
  const profile = profileResult?.accountId === accountId ? profileResult : null;

  useEffect(() => {
    if (!persistedProfiles || !accountId) return;
    const abort = new AbortController();
    const id = accountId;
    async function loadProfile() {
      try {
        const response = await fetch("/api/demo/profile", {
          signal: abort.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const data: { profile: DemoProfile | null } = await response.json();
        if (!abort.signal.aborted)
          setProfileResult({ accountId: id, profile: data.profile });
      } catch {
        if (!abort.signal.aborted)
          setProfileResult({ accountId: id, profile: null, failed: true });
      }
    }
    void loadProfile();
    return () => abort.abort();
  }, [accountId, persistedProfiles, profileAttempt]);

  function retryProfile() {
    setProfileResult(null);
    setProfileAttempt((current) => current + 1);
  }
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
    <div className={`${styles.frame} skill-canvas`}>
      <a className={styles.skip} href="#demo-content">
        {t("demoWorkspaceSkip")}
      </a>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.mark} aria-hidden="true">
              <ArrowLeftRight size={21} />
            </span>
            {t("brand")}
          </Link>
          <div className={styles.account}>
            {(!persistedProfiles || !accountId) && (
              <Link className={styles.walletShortcut} href="/demo#demo-wallet">
                <Wallet size={18} aria-hidden="true" />
                <span>
                  {t("demoWorkspaceWalletExample")}{" "}
                  <strong>{exampleWallet.available} SC</strong>
                </span>
              </Link>
            )}
            {persistedProfiles && accountId && wallet && (
              <Link className={styles.walletShortcut} href="/demo?view=wallet">
                <Wallet size={18} aria-hidden="true" />
                <span>
                  <span className={styles.walletLabel}>
                    {t("demoWalletTitle")}
                  </span>{" "}
                  <strong>{wallet.available} SC</strong>
                </span>
              </Link>
            )}
            {persistedProfiles && accountId ? (
              <Link
                href="/demo?view=notifications"
                className={styles.secondary}
                aria-label={t("demoInboxTitle")}
                aria-current={notifications ? "page" : undefined}
              >
                <Bell size={18} aria-hidden="true" />
                {unread > 0 && <span>{unread}</span>}
              </Link>
            ) : (
              <details className={styles.notifications}>
                <summary aria-label={t("prototypeNotificationLabel")}>
                  <Bell size={18} aria-hidden="true" />
                </summary>
                <p>{t("demoWorkspaceNotificationsPreview")}</p>
              </details>
            )}
            <LanguageSwitcher />
            {signedInName ? (
              <Link
                className={styles.headerIcon}
                href="/demo?view=settings"
                aria-label={t("demoSettings")}
                aria-current={settings ? "page" : undefined}
              >
                <Settings size={19} aria-hidden="true" />
              </Link>
            ) : (
              <Link className={styles.secondary} href="/login?entry=demo">
                {t("onboardingLogIn")}
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className={styles.layout}>
        <nav
          className={styles.navigation}
          aria-label={t("workspaceNavigate")}
          data-expanded={expandedNav}
          data-signed={Boolean(persistedProfiles && accountId)}
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("a"))
              setExpandedNav(false);
          }}
        >
          <Link
            href="/demo"
            aria-current={
              launch ||
              exploring ||
              editingProfile ||
              ownProfile ||
              settings ||
              trust ||
              matching ||
              offerPreview ||
              walletView ||
              exchanges ||
              sessions ||
              room ||
              disputes ||
              messages ||
              notifications ||
              feedback ||
              analytics ||
              rewards
                ? undefined
                : "page"
            }
          >
            <Home size={19} aria-hidden="true" /> {t("prototypeNavHome")}
          </Link>
          <Link href={exploreUrl} aria-current={exploring ? "page" : undefined}>
            <Compass size={19} aria-hidden="true" /> {t("demoWorkspaceExplore")}
          </Link>
          {persistedProfiles && accountId && (
            <Link
              className={styles.navSecondary}
              href="/demo?view=me"
              aria-current={editingProfile || ownProfile ? "page" : undefined}
            >
              <UserRound size={19} aria-hidden="true" />{" "}
              {t("prototypeNavProfile")}
            </Link>
          )}
          {persistedProfiles && accountId && (
            <>
              <Link
                href="/demo?view=match"
                aria-current={matching || offerPreview ? "page" : undefined}
              >
                <Search size={19} aria-hidden="true" /> {t("demoMatchTitle")}
              </Link>
              <Link
                className={styles.navSecondary}
                href="/demo?view=wallet"
                aria-current={walletView ? "page" : undefined}
              >
                <Wallet size={19} aria-hidden="true" /> {t("demoWalletTitle")}
              </Link>
            </>
          )}
          {persistedProfiles && accountId && (
            <>
              <Link
                href="/demo?view=exchanges"
                aria-current={exchanges ? "page" : undefined}
              >
                <ArrowLeftRight size={19} aria-hidden="true" />{" "}
                {t("demoExchangeList")}
              </Link>
              <Link
                className={styles.navSecondary}
                href="/demo?view=sessions"
                aria-current={sessions || room ? "page" : undefined}
              >
                <CalendarDays size={19} aria-hidden="true" />{" "}
                {t("demoSessionListTitle")}
              </Link>
              {adminOwner === accountId && (
                <Link
                  className={styles.navSecondary}
                  href="/demo?view=disputes"
                  aria-current={disputes ? "page" : undefined}
                >
                  <ShieldAlert size={19} aria-hidden="true" />{" "}
                  {t("demoDisputeTitle")}
                </Link>
              )}
            </>
          )}
          {persistedProfiles && accountId && (
            <Link
              className={styles.navSecondary}
              href="/demo?view=messages"
              aria-current={messages ? "page" : undefined}
            >
              <MessageCircle size={19} aria-hidden="true" />{" "}
              {t("demoMessageTitle")}
            </Link>
          )}
          {persistedProfiles && accountId && (
            <Link
              className={styles.navSecondary}
              href="/demo?view=rewards"
              aria-current={rewards ? "page" : undefined}
            >
              <Gift size={19} aria-hidden="true" /> {t("demoRewardTitle")}
            </Link>
          )}
          {persistedProfiles && accountId && adminOwner === accountId && (
            <Link
              className={styles.navSecondary}
              href="/demo?view=analytics"
              aria-current={analytics ? "page" : undefined}
            >
              <ChartNoAxesCombined size={19} aria-hidden="true" />{" "}
              {t("demoAnalyticsTitle")}
            </Link>
          )}
          {persistedProfiles && !accountId && (
            <Link
              href="/demo?view=launch"
              aria-current={launch ? "page" : undefined}
            >
              {t("demoLaunchOpen")}
            </Link>
          )}
          {persistedProfiles && accountId && (
            <Link
              className={styles.navSecondary}
              href="/demo?view=settings"
              aria-current={settings || trust ? "page" : undefined}
            >
              <Settings size={19} aria-hidden="true" /> {t("demoSettings")}
            </Link>
          )}
          {persistedProfiles && accountId && (
            <button
              className={styles.navToggle}
              type="button"
              aria-expanded={expandedNav}
              data-current={
                editingProfile ||
                ownProfile ||
                walletView ||
                sessions ||
                room ||
                feedback ||
                messages ||
                rewards ||
                launch ||
                analytics ||
                disputes ||
                settings ||
                trust
              }
              onClick={() => setExpandedNav((expanded) => !expanded)}
            >
              <ChevronDown size={19} aria-hidden="true" />{" "}
              {t(expandedNav ? "demoWorkspaceLess" : "demoWorkspaceMore")}
            </button>
          )}
        </nav>

        <main id="demo-content" className={styles.content} tabIndex={-1}>
          {signOutState === "error" && (
            <p className={styles.notice} role="alert">
              {t("prototypeSignOutFailed")}
            </p>
          )}
          <p className={styles.notice}>
            {t(
              persistedProfiles ? "demoPersistedNotice" : "demoWorkspaceNotice",
            )}
          </p>
          {launch ? (
            <DemoLaunch signedIn={Boolean(accountId)} liveAi={liveAi} />
          ) : matching ? (
            <DemoMatch
              key={initialQuery}
              configured={liveAi}
              initialSkill={initialQuery}
            />
          ) : offerPreview ? (
            <DemoOffer
              partnerId={params.get("partner") ?? ""}
              skill={params.get("skill") ?? ""}
              matchId={params.get("match") ?? ""}
            />
          ) : exchanges ? (
            <DemoExchanges id={params.get("id") ?? undefined} />
          ) : sessions ? (
            <DemoSessions
              key={params.get("scope")}
              initialScope={
                params.get("scope") === "past" ? "past" : "upcoming"
              }
            />
          ) : room ? (
            <DemoSessionRoom
              liveAi={liveAi}
              exchangeId={params.get("exchange") ?? ""}
              lessonId={params.get("lesson") ?? ""}
            />
          ) : disputes ? (
            <DemoDisputes />
          ) : trust ? (
            <DemoTrustQueue />
          ) : messages ? (
            <DemoMessages exchangeId={params.get("exchange") ?? undefined} />
          ) : notifications ? (
            <DemoNotifications onRead={updateUnread} />
          ) : feedback ? (
            <DemoFeedback
              liveAi={liveAi}
              exchangeId={params.get("exchange") ?? ""}
              lessonId={params.get("lesson") ?? ""}
            />
          ) : analytics ? (
            <DemoAnalytics />
          ) : rewards ? (
            <DemoRewards />
          ) : walletView && accountId ? (
            <DemoWallet
              key={accountId}
              getReferenceHref={(reference, kind) =>
                [
                  "reserve",
                  "release",
                  "swap_bonus",
                  "lesson_transfer",
                  "compensation_transfer",
                ].includes(kind)
                  ? `/demo?view=exchanges&id=${encodeURIComponent(reference)}`
                  : undefined
              }
              onWalletChange={(wallet) =>
                setWalletState({ owner: accountId, wallet })
              }
            />
          ) : exploring ? (
            persistedProfiles ? (
              <DemoCatalog
                key={`${accountId ?? "guest"}:${initialQuery}:${partnerId}`}
                signedIn={Boolean(accountId)}
                initialQuery={initialQuery}
                profileId={partnerId}
                matchId={params.get("match") ?? ""}
                matchedSkill={params.get("skill") ?? ""}
              />
            ) : (
              <Explore />
            )
          ) : persistedProfiles && accountId ? (
            profile?.failed ? (
              <section className={styles.panel}>
                <p role="alert">{t("demoProfileLoadError")}</p>
                <button
                  className={styles.secondary}
                  type="button"
                  onClick={retryProfile}
                >
                  {t("prototypeRetry")}
                </button>
              </section>
            ) : !profile ? (
              <p role="status">{t("loading")}</p>
            ) : settings ? (
              <DemoSettings
                profile={profile.profile}
                name={signedInName}
                pending={signOutState === "pending"}
                admin={adminOwner === accountId}
                onSignOut={() => void signOut()}
              />
            ) : ownProfile && profile.profile ? (
              <DemoOwnProfile profile={profile.profile} />
            ) : editingProfile || ownProfile ? (
              <DemoProfileEditor
                key={accountId}
                wallet={wallet}
                initialProfile={profile.profile}
                onSaved={(saved) => {
                  setProfileResult({ accountId, profile: saved });
                  router.push("/demo");
                }}
              />
            ) : (
              <PersonalizedHome
                profile={profile.profile}
                name={signedInName}
                liveAi={liveAi}
                wallet={wallet}
              />
            )
          ) : (
            <HomeContent name={signedInName} />
          )}
        </main>
      </div>
    </div>
  );
}

function PersonalizedHome({
  profile,
  name,
  liveAi,
  wallet,
}: {
  profile: DemoProfile | null;
  name?: string;
  liveAi: boolean;
  wallet?: DemoWalletSnapshot;
}) {
  const t = useTranslations();
  const goals = profile?.learnSkills ?? [];
  const match = goals[0]
    ? `/demo?${new URLSearchParams({ view: "match", q: goals[0].name })}`
    : "/demo?view=match";

  return (
    <>
      <section
        className={`${styles.lead} ${styles.dashboardHero}`}
        aria-labelledby="demo-home-heading"
      >
        {name && (
          <p className={styles.eyebrow}>{profile?.displayName ?? name}</p>
        )}
        <h1 id="demo-home-heading">{t("demoWorkspaceHomeTitle")}</h1>
        <p>{t(profile ? "demoWorkspaceHomeText" : "demoProfileFirstStep")}</p>
        <Link className={styles.primary} href={profile ? match : profileUrl}>
          {t(profile ? "demoMatchTitle" : "demoWorkspaceStartProfile")}
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>
      {profile && <DemoHomeActivity key={profile.id} />}
      {(wallet || goals.length > 0) && (
        <div className={styles.dashboardStrip}>
          {wallet && (
            <section
              className={styles.dashboardBalance}
              aria-labelledby="demo-home-wallet"
            >
              <h2 id="demo-home-wallet">{t("demoWalletTitle")}</h2>
              <dl className={styles.balances}>
                <div>
                  <dt>{t("demoWorkspaceAvailable")}</dt>
                  <dd>{wallet.available} SC</dd>
                </div>
                <div>
                  <dt>{t("demoWorkspaceReserved")}</dt>
                  <dd>{wallet.reserved} SC</dd>
                </div>
              </dl>
              <Link className={styles.secondary} href="/demo?view=wallet">
                {t("demoWalletTitle")}
              </Link>
            </section>
          )}
          {goals.length > 0 && (
            <section
              className={styles.dashboardGoals}
              aria-labelledby="demo-next-goal"
            >
              <h2 id="demo-next-goal">{t("demoHomeGoals")}</h2>
              <ul>
                {goals.slice(0, 3).map(({ name }) => (
                  <li key={name}>
                    <Link
                      className={styles.secondary}
                      href={`${exploreUrl}&q=${encodeURIComponent(name)}`}
                    >
                      {name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {profile && (
        <>
          <DemoRecommendations />
          <DemoRewardShortcut />
          <DemoLearning
            configured={liveAi}
            context={{ kind: "assistant" }}
            initialGoal={goals[0]?.name}
          />
        </>
      )}
    </>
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
