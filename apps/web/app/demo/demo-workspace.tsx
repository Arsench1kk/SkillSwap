"use client";

import { DemoPreferenceProvider } from "./demo-preferences";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowRightLeft,
  ChevronRight,
  LockKeyhole,
  Wallet,
} from "lucide-react";
import { PublicPageLoading } from "@/components/public-page-loading";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { SkillCoinMark } from "@/components/pearl/primitives";
import { authClient } from "@/src/lib/auth-client";
import { useHydrated } from "@/src/lib/use-hydrated";
import type { DemoProfile } from "@/src/contracts/demo-profile";
import { DemoProfileEditor } from "./profile-editor";
import { DemoFirstChapter } from "./demo-first-chapter";
import { InterfaceLanguageSettings } from "./interface-language-settings";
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
import { DemoLibrary } from "./demo-library";
import { DemoCompanionLauncher, DemoCompanionProvider } from "./demo-companion";
import { shellLabels } from "./pearl-shell-copy";
import { DemoHomeActivity, HomePrompt } from "./demo-home-activity";
import { ArtPortrait, SkillChip } from "./demo-art";
import { demoHomeCopy } from "./demo-home-art-copy";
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
import { demoPortrait } from "./demo-person";
import { PearlShell } from "./pearl-shell";
import styles from "./demo-workspace.module.css";
import home from "./demo-home.module.css";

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
  hasSessionCookie,
  persistedProfiles,
  rehearsalTools,
  liveAi,
  liveMatch,
  livePlan,
  liveNext,
  liveOffer,
  liveCompanion,
  liveBoard,
  reviewerAccountId,
}: {
  hasSessionCookie: boolean;
  persistedProfiles: boolean;
  rehearsalTools: boolean;
  liveAi: boolean;
  liveMatch: boolean;
  livePlan: boolean;
  liveNext: boolean;
  liveOffer: boolean;
  liveCompanion: boolean;
  liveBoard: boolean;
  reviewerAccountId?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view");
  const exploring = view === "explore";
  const launch = rehearsalTools && (view === "launch" || view === "lab");
  const { data, error, isPending, refetch } = authClient.useSession();
  const signedInName = data?.user.name;
  const accountId = data?.user.id;
  const editingProfile =
    persistedProfiles && Boolean(accountId) && params.get("view") === "profile";
  const ownProfile = persistedProfiles && Boolean(accountId) && view === "me";
  const settings =
    persistedProfiles && Boolean(accountId) && view === "settings";
  const languageSettings =
    view === "settings" && params.get("section") === "language";
  const reviewerSettings =
    languageSettings && params.get("workspace") === "reviewer";
  const reviewRoute =
    reviewerSettings ||
    view === "trust" ||
    view === "disputes" ||
    view === "analytics";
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
  const library = persistedProfiles && Boolean(accountId) && view === "library";
  const [adminOwner, setAdminOwner] = useState<string>();
  const canReview = Boolean(
    accountId && (adminOwner === accountId || reviewerAccountId === accountId),
  );
  const trust = canReview && view === "trust";
  const disputes = canReview && view === "disputes";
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

  const analytics = rehearsalTools && canReview && view === "analytics";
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
        window.location.replace("/");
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

  // The public view is safe to render while the guest session request runs.
  // A session cookie is only a loading hint; user data always comes from auth.
  if (isPending && (hasSessionCookie || data?.user))
    return <PublicPageLoading />;

  if (
    persistedProfiles &&
    accountId &&
    languageSettings &&
    !reviewRoute &&
    !profile
  ) {
    return <PublicPageLoading />;
  }

  if (
    persistedProfiles &&
    accountId &&
    !canReview &&
    !reviewRoute &&
    !languageSettings
  ) {
    if (!profile) return <PublicPageLoading />;
    if (!profile.failed && !profile.profile)
      return (
        <DemoPreferenceProvider account={accountId}>
          <DemoFirstChapter
            key={accountId}
            accountName={signedInName ?? ""}
            signingOut={signOutState === "pending"}
            onSignOut={() => void signOut()}
            onComplete={(saved) =>
              setProfileResult({ accountId, profile: saved })
            }
          />
          {signOutState === "error" && (
            <p className={styles.notice} role="alert">
              {t("prototypeSignOutFailed")}
            </p>
          )}
        </DemoPreferenceProvider>
      );
  }

  return (
    <DemoPreferenceProvider account={accountId}>
      <DemoCompanionProvider key={accountId ?? "guest"}>
        <PearlShell
          account={
            data?.user
              ? {
                  id: data.user.id,
                  name: profile?.profile?.displayName ?? data.user.name,
                  image: profile?.profile?.avatarImage ?? data.user.image,
                  portrait: profile?.profile?.synthetic
                    ? demoPortrait(profile.profile.displayName)
                    : undefined,
                }
              : undefined
          }
          view={view}
          available={wallet?.available}
          unread={unread}
          onNotificationsRead={updateUnread}
          canReview={canReview}
          studentWorkspace={persistedProfiles}
          rehearsalTools={rehearsalTools}
          mainClassName={styles.content}
          onSignOut={() => void signOut()}
          signingOut={signOutState === "pending"}
        >
          {accountId &&
            persistedProfiles &&
            !messages &&
            !room &&
            !notifications && (
              <DemoNotifications
                watch
                key={`notification-watcher:${accountId}`}
                onRead={updateUnread}
              />
            )}
          {signOutState === "error" && (
            <p className={styles.notice} role="alert">
              {t("prototypeSignOutFailed")}
            </p>
          )}
          {persistedProfiles ? (
            <div className={styles.modeLine} data-demo-mode-line>
              {rehearsalTools && (
                <span
                  className={styles.modeTag}
                  title={t("demoPersistedNotice")}
                >
                  {t("demoModeShort")}
                </span>
              )}
              {accountId && !room && !analytics && !trust && !disputes && (
                <DemoCompanionLauncher
                  liveAi={liveCompanion}
                  liveBoard={liveBoard}
                />
              )}
            </div>
          ) : (
            <p className={styles.notice}>{t("demoWorkspaceNotice")}</p>
          )}
          {persistedProfiles && reviewRoute && !canReview ? (
            <section className={styles.panel}>
              <p role="alert">{t("demoDisputeForbidden")}</p>
              <Link href="/demo" className={styles.secondary}>
                {t("prototypeNavHome")}
              </Link>
            </section>
          ) : languageSettings &&
            (reviewerSettings || !settings || !profile?.profile) ? (
            <InterfaceLanguageSettings
              standalone
              backHref={reviewerSettings ? "/demo?view=trust" : "/demo"}
            />
          ) : launch ? (
            <DemoLaunch
              signedIn={Boolean(accountId)}
              liveAi={liveAi}
              canRehearse={canReview || Boolean(profile?.profile?.synthetic)}
            />
          ) : matching ? (
            <DemoMatch
              key={initialQuery}
              configured={liveMatch}
              showLocalAccessReason={!rehearsalTools}
              initialSkill={initialQuery}
              sharedReturn={params.get("resume") === "1"}
              viewer={
                accountId && signedInName
                  ? {
                      id: accountId,
                      name: profile?.profile?.displayName ?? signedInName,
                      synthetic: profile?.profile?.synthetic,
                    }
                  : undefined
              }
            />
          ) : offerPreview ? (
            <DemoOffer
              liveAi={liveOffer}
              partnerId={params.get("partner") ?? ""}
              skill={params.get("skill") ?? ""}
              matchId={params.get("match") ?? ""}
            />
          ) : exchanges ? (
            <DemoExchanges id={params.get("id") ?? undefined} />
          ) : library ? (
            <DemoLibrary />
          ) : sessions ? (
            <DemoSessions
              key={params.get("scope")}
              initialScope={
                params.get("scope") === "past" ? "past" : "upcoming"
              }
            />
          ) : room ? (
            <DemoSessionRoom
              liveAi={liveCompanion}
              liveBoard={liveBoard}
              liveNext={liveNext}
              livePlan={livePlan}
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
              liveAi={liveNext}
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
              simulateFailure={
                rehearsalTools &&
                params.get("scenario") === "topup-failure" &&
                (canReview || Boolean(profile?.profile?.synthetic))
              }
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
                key={`${accountId ?? "guest"}:${params.toString()}`}
                signedIn={Boolean(accountId)}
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
                  router.push(profile.profile ? "/demo?view=me" : "/demo");
                }}
              />
            ) : (
              <PersonalizedHome
                profile={profile.profile}
                name={signedInName}
                wallet={wallet}
              />
            )
          ) : persistedProfiles && !rehearsalTools ? (
            <Link className={styles.primary} href="/login?entry=demo">
              {t("prototypeSignIn")}
            </Link>
          ) : (
            <HomeContent name={signedInName} />
          )}
        </PearlShell>
      </DemoCompanionProvider>
    </DemoPreferenceProvider>
  );
}

function PersonalizedHome({
  profile,
  name,
  wallet,
}: {
  profile: DemoProfile | null;
  name?: string;
  wallet?: DemoWalletSnapshot;
}) {
  const { language, translate: t } = useLanguage();
  const copy = demoHomeCopy(language);
  const goals = profile?.learnSkills ?? [];
  const match = goals[0]
    ? "/demo?" + new URLSearchParams({ view: "match", q: goals[0].name })
    : "/demo?view=match";
  const displayName = profile?.displayName ?? name;
  const greeting = copy.greeting.split("{name}");

  return (
    <div className={home.home}>
      <header className={home.greeting} aria-labelledby="demo-home-heading">
        <div className={home.greetPerson}>
          {displayName && (
            <ArtPortrait
              name={displayName}
              synthetic={profile?.synthetic}
              size="md"
            />
          )}
          <h1 id="demo-home-heading">
            {displayName ? (
              <>
                {greeting[0]}
                <span>{displayName}</span>
                {greeting[1]}
              </>
            ) : (
              copy.heading
            )}
          </h1>
        </div>
        {wallet && (
          <Link
            href="/demo?view=wallet"
            className={home.wallet}
            aria-label={[
              t("demoWalletTitle"),
              t("demoWorkspaceAvailable") + " " + wallet.available + " SC",
              ...(wallet.reserved > 0
                ? [t("demoWorkspaceReserved") + " " + wallet.reserved + " SC"]
                : []),
            ].join(", ")}
          >
            <SkillCoinMark size={24} />
            <dl>
              <div>
                <dt>{t("demoWorkspaceAvailable")}</dt>
                <dd>{wallet.available} SC</dd>
              </div>
              {wallet.reserved > 0 && (
                <div>
                  <dt>{t("demoWorkspaceReserved")}</dt>
                  <dd>{wallet.reserved} SC</dd>
                </div>
              )}
            </dl>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        )}
      </header>
      {profile ? (
        <DemoHomeActivity
          key={profile.id}
          matchHref={match}
          student={{ name: profile.displayName, synthetic: profile.synthetic }}
          recommendations={<DemoRecommendations />}
          rewards={<DemoRewardShortcut />}
        />
      ) : (
        <HomePrompt setupHref={profileUrl} matchHref={match} />
      )}
      {profile && (
        <div className={home.study}>
          {goals.length > 0 && (
            <section className={home.goals} aria-labelledby="demo-next-goal">
              <h2 id="demo-next-goal">{t("demoHomeGoals")}</h2>
              <ul>
                {goals.slice(0, 3).map(({ name }) => (
                  <li key={name}>
                    <Link
                      className={home.goalLink}
                      href={
                        "/demo?" +
                        new URLSearchParams({ view: "match", q: name })
                      }
                    >
                      <SkillChip skill={name} tone="learn" />
                    </Link>
                  </li>
                ))}
              </ul>
              <p>
                <span>{t("demoWorkspaceYouTeach")}</span>{" "}
                <strong>
                  {profile.teachSkills.map(({ name }) => name).join(" · ")}
                </strong>
              </p>
            </section>
          )}
          <div className={home.assistant}>
            <div className={home.studyShortcuts}>
              <Link className={styles.secondary} href="/demo?view=library">
                {shellLabels(language).library}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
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
  const ready = useHydrated();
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
            disabled={!ready}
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
