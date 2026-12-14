"use client";

import Link from "next/link";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Compass,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { AccountRequestDetail } from "@/features/learner/account-request-detail";
import { RequestForm } from "@/app/request/request-form";
import { authClient } from "@/src/lib/auth-client";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import {
  PrototypeRequests,
  type PrototypeRequest,
} from "@/features/learner/prototype-requests";
import {
  PrototypeSessions,
  type PrototypeSessionTab,
} from "@/features/sessions/prototype-sessions";
import { PrototypeDiscovery } from "@/features/discovery/prototype-discovery";
import { AccountMentorDiscovery } from "@/features/discovery/account-mentor-discovery";
import {
  mentors,
  localizeMentor,
  capitalize,
  type Mentor,
  type SkillFilter,
} from "@/features/discovery/prototype-mentors";
import { PrototypeMentorCard } from "@/features/profile/prototype-mentor-card";
import { PrototypeProfile } from "@/features/profile/prototype-profile";
import { AccountInvitations } from "@/features/mentor/account-invitations";
import { AccountSessions } from "@/features/sessions/account-sessions";
import { AccountMentorProfile } from "@/features/profile/account-mentor-profile";
import {
  PrototypeInvitations,
  PrototypeMentorHome,
  type PrototypeInvitationStatus,
} from "@/features/mentor/prototype-invitations";
import styles from "./prototype.module.css";

type Role = "learner" | "mentor";
type Screen =
  | "home"
  | "explore"
  | "requests"
  | "sessions"
  | "profile"
  | "settings"
  | "mentor-profile"
  | "new-request";
function accountRequestState(status: string): PrototypeRequest["state"] {
  switch (status) {
    case "matched":
      return "proposed";
    case "session_scheduled":
      return "confirmed";
    case "completed":
    case "cancelled":
    case "no_match":
    case "expired":
    case "ineligible":
    case "no_show":
      return status;
    default:
      return "review";
  }
}

const initialRequests = (
  t: ReturnType<typeof useTranslations>,
): PrototypeRequest[] => [
  {
    id: 1,
    title: t("prototypeTaskTitle"),
    detail: t("prototypeTaskCategory"),
    state: "proposed",
    person: "Aigerim S.",
    date: t("prototypeTimeOptionOne"),
  },
  {
    id: 2,
    title: t("prototypeSessionHistoryTitle"),
    detail: t("prototypeFilterCode"),
    state: "review",
    person: t("brand"),
    date: t("prototypeStatusReview"),
  },
];

const iconForScreen = {
  home: Home,
  explore: Compass,
  requests: MessageCircle,
  sessions: CalendarDays,
  profile: UserRound,
  settings: Settings,
} satisfies Record<
  Exclude<Screen, "mentor-profile" | "new-request">,
  typeof Home
>;

type WorkspaceSession = NonNullable<
  ReturnType<typeof authClient.useSession>["data"]
>;

export function PrototypeApp() {
  const t = useTranslations();
  const { data, isPending, error, refetch } = authClient.useSession();
  const blocked = isPending || Boolean(error);
  return (
    <>
      {blocked && (
        <main className="public-page">
          <div className="public-content">
            <section
              className="public-panel"
              role={error ? "alert" : "status"}
              aria-busy={isPending}
            >
              <p className="public-copy">
                {t(error ? "authRequestError" : "loading")}
              </p>
              {error && (
                <button
                  className={styles.primaryButton}
                  onClick={() => void refetch()}
                >
                  {t("prototypeRetry")}
                </button>
              )}
            </section>
          </div>
        </main>
      )}
      {(data || !blocked) && (
        <div hidden={blocked}>
          <PrototypeWorkspace
            key={data?.user.id ?? "demo"}
            authSession={data}
          />
        </div>
      )}
    </>
  );
}

function PrototypeWorkspace({
  authSession,
}: {
  authSession: WorkspaceSession | null;
}) {
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language } = useLanguage();
  const isDemoMode = authSession === null;
  const requestedRole: Role =
    searchParams.get("role") === "mentor" ? "mentor" : "learner";
  const [roleSelection, setRoleSelection] = useState<Role | null>(null);
  const authActionInFlight = useRef(false);
  const [authAction, setAuthAction] = useState<"role" | "signout" | null>(null);
  const role =
    roleSelection ??
    (authSession?.user.activeRole === "mentor"
      ? "mentor"
      : authSession?.user
        ? "learner"
        : requestedRole);
  const [preferredMentorPublicId, setPreferredMentorPublicId] = useState(() =>
    !isDemoMode && role === "learner"
      ? z.uuid().safeParse(searchParams.get("mentor")).data
      : undefined,
  );
  const [screen, setScreen] = useState<Screen>(() => {
    if (
      !isDemoMode &&
      role === "mentor" &&
      searchParams.get("view") === "profile"
    )
      return "profile";
    if (!isDemoMode && role === "learner") {
      if (preferredMentorPublicId) return "new-request";
      if (searchParams.get("view") === "explore") return "explore";
    }
    return "home";
  });
  const hasMentorProfileWorkspace = !isDemoMode && role === "mentor";
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [filter, setFilter] = useState<SkillFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedMentor, setSelectedMentor] = useState<Mentor>(mentors[0]);
  const [accountRequests, setAccountRequests] = useState<PrototypeRequest[]>(
    [],
  );
  const [openAccountRequestId, setOpenAccountRequestId] = useState<
    string | null
  >(null);
  const [accountRequestsOwner, setAccountRequestsOwner] = useState<
    string | null
  >(null);
  const [demoRequestsOverride, setDemoRequestsOverride] = useState<
    PrototypeRequest[] | null
  >(null);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsLoadError, setRequestsLoadError] = useState(false);
  const [requestDateRange, setRequestDateRange] = useState({
    min: "",
    max: "",
  });
  const [favoriteIds, setFavoriteIds] = useState<number[]>([2]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [invitationStates, setInvitationStates] = useState<
    Record<number, PrototypeInvitationStatus>
  >({ 1: "pending", 2: "pending" });
  const [toast, setToast] = useState("");
  const [sessionTab, setSessionTab] = useState<PrototypeSessionTab>("upcoming");
  const [task, setTask] = useState("");
  const [deadline, setDeadline] = useState("2026-10-28");
  const [timeWindow, setTimeWindow] = useState<string>(
    t("prototypeTimeOptionOne"),
  );
  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
  const displayName = isDemoMode
    ? (displayNameDraft ?? t("prototypeDemoName"))
    : (authSession?.user.name ?? "");
  const [studyAreaDraft, setStudyAreaDraft] = useState<string | null>(null);
  const studyArea = isDemoMode
    ? (studyAreaDraft ?? t("prototypeDemoStudy"))
    : "";
  const [aboutDraft, setAboutDraft] = useState<string | null>(null);
  const about = isDemoMode ? (aboutDraft ?? t("prototypeDemoAbout")) : "";
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSnapshot, setProfileSnapshot] = useState<{
    name: string;
    study: string;
    about: string;
    skills: string[];
  } | null>(null);
  const accountDisplayName =
    isDemoMode && editingProfile && profileSnapshot
      ? profileSnapshot.name
      : displayName;
  const accountInitials = authSession?.user
    ? authSession.user.name
        .split(/\s+/)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
    : isDemoMode
      ? "AA"
      : "";
  const [profileVisible, setProfileVisible] = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [mySkillsDraft, setMySkillsDraft] = useState<string[] | null>(null);
  const mySkills = isDemoMode
    ? (mySkillsDraft ?? [
        t("prototypeDemoSkillOne"),
        t("prototypeDemoSkillTwo"),
      ])
    : [];
  const [skillDraft, setSkillDraft] = useState("");
  const [addingSkill, setAddingSkill] = useState(false);
  const demoRequests = useMemo(() => initialRequests(t), [t]);
  const requests = isDemoMode
    ? (demoRequestsOverride ?? demoRequests)
    : authSession?.user.id === accountRequestsOwner
      ? accountRequests
      : [];

  const loadAccountRequests = useCallback(async () => {
    if (!authSession?.user || role !== "learner") return;
    setRequestsLoading(true);
    setRequestsLoadError(false);
    try {
      const response = await fetch("/api/account/requests", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("requests_unavailable");
      const data = (await response.json()) as {
        requests: Array<{
          id: string;
          taskDescription: string;
          taskCategory: string | null;
          status: string;
          deadlineAt: string;
          createdAt: string;
        }>;
      };
      const locale = { en: "en-GB", ru: "ru-RU", kk: "kk-KZ" }[language];
      setAccountRequests(
        data.requests.map((request) => ({
          id: request.id,
          title: request.taskDescription,
          detail: `${request.taskCategory === "creative" ? t("requestAreaCreative") : t("requestAreaStem")} · ${new Date(request.deadlineAt).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "Asia/Almaty" })}`,
          state: accountRequestState(request.status),
          person: t("brand"),
          date: new Date(request.createdAt).toLocaleDateString(locale, {
            day: "numeric",
            month: "short",
            timeZone: "Asia/Almaty",
          }),
        })),
      );
      setAccountRequestsOwner(authSession.user.id);
    } catch {
      setRequestsLoadError(true);
    } finally {
      setRequestsLoading(false);
    }
  }, [authSession, language, role, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAccountRequests(), 0);
    return () => window.clearTimeout(timer);
  }, [loadAccountRequests]);

  const almatyDate = (date: Date) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Almaty",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const value = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );
    return `${value.year}-${value.month}-${value.day}`;
  };
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const today = new Date();
      setRequestDateRange({
        min: almatyDate(today),
        max: almatyDate(new Date(today.getTime() + 14 * 86_400_000)),
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const changeRole = async (nextRole: Role) => {
    if (authActionInFlight.current || nextRole === role) return;
    if (!authSession?.user) {
      setRoleSelection(nextRole);
      openScreen("home");
      return;
    }
    authActionInFlight.current = true;
    setAuthAction("role");
    try {
      const result = await authClient.updateUser({ activeRole: nextRole });
      if (result.error) {
        notify(t("prototypeRoleSaveFailed"));
        return;
      }
      // Keep the previous workspace until the server has saved the new role.
      setRoleSelection(nextRole);
      openScreen("home");
    } catch {
      notify(t("prototypeRoleSaveFailed"));
    } finally {
      authActionInFlight.current = false;
      setAuthAction(null);
    }
  };

  const signOut = async () => {
    if (authActionInFlight.current) return;
    authActionInFlight.current = true;
    setAuthAction("signout");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        notify(t("prototypeSignOutFailed"));
        return;
      }
      router.push("/");
    } catch {
      notify(t("prototypeSignOutFailed"));
    } finally {
      authActionInFlight.current = false;
      setAuthAction(null);
    }
  };

  const visibleMentors = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (isDemoMode ? mentors : []).filter((mentor) => {
      const matchesFilter = filter === "all" || mentor.category === filter;
      const localizedMentor = localizeMentor(mentor, t);
      const text = [
        mentor.name,
        localizedMentor.study,
        localizedMentor.city,
        ...mentor.skills,
      ]
        .join(" ")
        .toLowerCase();
      const matchesSaved = !savedOnly || favoriteIds.includes(mentor.id);
      return matchesFilter && matchesSaved && (!query || text.includes(query));
    });
  }, [favoriteIds, filter, isDemoMode, savedOnly, search, t]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  };

  const cancelProfileEdit = () => {
    if (profileSnapshot) {
      setDisplayNameDraft(profileSnapshot.name);
      setStudyAreaDraft(profileSnapshot.study);
      setAboutDraft(profileSnapshot.about);
      setMySkillsDraft([...profileSnapshot.skills]);
    }
    setEditingProfile(false);
    setAddingSkill(false);
    setSkillDraft("");
  };

  const openScreen = (next: Screen) => {
    if (editingProfile) cancelProfileEdit();
    setOpenAccountRequestId(null);
    if (next !== "new-request" && preferredMentorPublicId) {
      setPreferredMentorPublicId(undefined);
      router.replace("/prototype", { scroll: false });
    }
    setScreen(next);
    setMobileNavOpen(false);
    if (next !== "mentor-profile") setSearch("");
  };

  const openMentor = (mentor: Mentor) => {
    setSelectedMentor(mentor);
    setScreen("mentor-profile");
    setMobileNavOpen(false);
  };

  const submitRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTask = task.trim();
    if (!cleanTask) return;
    setDemoRequestsOverride((current) => [
      {
        id: Date.now(),
        title: cleanTask,
        detail: `Preferred mentor: ${selectedMentor.name} · due ${new Date(`${deadline}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`,
        state: "review",
        person: "SkillSwap team",
        date: timeWindow,
      },
      ...(current ?? demoRequests),
    ]);
    setTask("");
    setScreen("requests");
    notify(t("prototypeRequestSentForReview"));
  };

  const toggleFavorite = (id: number) => {
    setFavoriteIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const setInvitationStatus = (
    id: number,
    status: PrototypeInvitationStatus,
  ) => {
    setInvitationStates((current) => ({ ...current, [id]: status }));
    notify(
      status === "accepted"
        ? t("prototypeAcceptedToast")
        : status === "declined"
          ? t("prototypeDeclinedToast")
          : t("prototypeUndo"),
    );
  };

  const saveSkill = () => {
    const cleanSkill = skillDraft.trim();
    if (!cleanSkill) return;
    setMySkillsDraft((current) => [...(current ?? mySkills), cleanSkill]);
    setSkillDraft("");
    setAddingSkill(false);
  };

  useEffect(() => {
    if (!mobileNavOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavOpen]);

  const navItems: {
    id: Exclude<Screen, "mentor-profile" | "new-request">;
    label: string;
  }[] =
    role === "learner"
      ? [
          { id: "home", label: t("prototypeNavHome") },
          { id: "explore", label: t("prototypeNavExplore") },
          { id: "requests", label: t("prototypeNavRequests") },
          { id: "sessions", label: t("prototypeNavSessions") },
          { id: "profile", label: t("prototypeNavProfile") },
          { id: "settings", label: t("prototypeNavSettings") },
        ]
      : [
          { id: "home", label: t("prototypeNavHome") },
          { id: "requests", label: t("prototypeNavInvitations") },
          { id: "sessions", label: t("prototypeNavSessions") },
          { id: "profile", label: t("prototypeNavProfile") },
          { id: "settings", label: t("prototypeNavSettings") },
        ];

  return (
    <div
      className={`${styles.prototypeShell} ${sidebarCollapsed ? styles.prototypeShellCollapsed : ""}`}
    >
      {mobileNavOpen && (
        <button
          className={styles.mobileBackdrop}
          aria-label={t("workspaceMenuBackdrop")}
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside
        id="workspace-navigation"
        className={`${styles.sidebar} ${mobileNavOpen ? styles.sidebarMobileOpen : ""}`}
      >
        <div className={styles.sidebarTop}>
          <button
            className={styles.wordmark}
            onClick={() => openScreen("home")}
            aria-label={t("prototypeWorkspaceTitle")}
          >
            <span className={styles.brandGlyph}>s</span>
            <span className={styles.wordmarkText}>{t("brand")}</span>
          </button>
          <button
            className={`${styles.sidebarToggle} ${styles.desktopSidebarToggle}`}
            onClick={() => setSidebarCollapsed((value) => !value)}
            aria-label={
              sidebarCollapsed ? t("workspaceExpand") : t("workspaceCollapse")
            }
            aria-expanded={!sidebarCollapsed}
            title={
              sidebarCollapsed ? t("workspaceExpand") : t("workspaceCollapse")
            }
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen size={19} />
            ) : (
              <PanelLeftClose size={19} />
            )}
          </button>
          <button
            className={`${styles.sidebarToggle} ${styles.mobileSidebarClose}`}
            onClick={() => setMobileNavOpen(false)}
            aria-label={t("workspaceCloseNavigation")}
          >
            <X size={19} />
          </button>
        </div>
        <div className={styles.sidebarDivider} />
        <nav className={styles.sideNav} aria-label={t("workspaceNavigate")}>
          <p className={styles.navCaption}>{t("prototypeWorkspaceCaption")}</p>
          {navItems.map((item) => {
            const Icon = iconForScreen[item.id];
            return (
              <button
                key={item.id}
                className={`${styles.navItem} ${screen === item.id ? styles.navItemActive : ""}`}
                onClick={() => openScreen(item.id)}
                aria-current={screen === item.id ? "page" : undefined}
                aria-label={item.label}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon size={19} strokeWidth={1.9} />{" "}
                <span className={styles.navLabel}>{item.label}</span>
                {isDemoMode && item.id === "requests" && role === "mentor" && (
                  <span className={styles.navCount}>2</span>
                )}
                {isDemoMode && item.id === "sessions" && role === "learner" && (
                  <span className={styles.navDot} />
                )}
              </button>
            );
          })}
        </nav>
        <div className={styles.sidebarBottom}>
          <button
            className={styles.accountButton}
            onClick={() => openScreen("profile")}
          >
            <span className={`${styles.avatar} ${styles.avatarBlue}`}>
              {accountInitials}
            </span>
            <span className={styles.accountText}>
              <strong>{accountDisplayName}</strong>
              <small>
                {role === "learner"
                  ? t("prototypeLearnerAccountLabel")
                  : t("prototypeMentorAccountLabel")}
              </small>
            </span>
            <ChevronDown size={16} />
          </button>
        </div>
      </aside>

      <main className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.mobileBrand}>
            <button
              className={styles.mobileMenuButton}
              onClick={() => setMobileNavOpen(true)}
              aria-label={t("workspaceOpenNavigation")}
              aria-expanded={mobileNavOpen}
              aria-controls="workspace-navigation"
            >
              <Menu size={20} />
            </button>
            <button
              className={styles.wordmark}
              onClick={() => openScreen("home")}
            >
              <span className={styles.brandGlyph}>s</span>
              <span>{t("brand")}</span>
            </button>
          </div>
          <div className={styles.topbarActions}>
            <div
              className={styles.roleSwitch}
              role="group"
              aria-label={t("prototypeSwitchRole")}
              aria-busy={authAction === "role"}
            >
              <button
                className={role === "learner" ? styles.roleActive : ""}
                disabled={authAction !== null}
                onClick={() => void changeRole("learner")}
                aria-pressed={role === "learner"}
              >
                {t("prototypeLearnerRole")}
              </button>
              <button
                className={role === "mentor" ? styles.roleActive : ""}
                disabled={authAction !== null}
                onClick={() => void changeRole("mentor")}
                aria-pressed={role === "mentor"}
              >
                {t("prototypeMentorRole")}
              </button>
            </div>
            <button
              className={styles.iconButton}
              aria-label={t(
                role === "learner"
                  ? "prototypeNavRequests"
                  : "prototypeNavInvitations",
              )}
              title={t(
                role === "learner"
                  ? "prototypeNavRequests"
                  : "prototypeNavInvitations",
              )}
              onClick={() => openScreen("requests")}
            >
              <Bell size={19} />
            </button>
            <button
              className={styles.topAvatar}
              onClick={() => openScreen("profile")}
              aria-label={t("prototypeNavProfile")}
            >
              {accountInitials}
            </button>
          </div>
        </header>

        <div className={styles.contentWrap}>
          {isDemoMode && (
            <p className={styles.previewNotice} role="note">
              {t("prototypePreviewNotice")}
            </p>
          )}
          {screen === "home" && role === "learner" && (
            <>
              <section className={styles.welcomeBlock}>
                <div>
                  <h1>{t("workspaceLearnerHomeTitle")}</h1>
                  <p>{t("workspaceLearnerHomeText")}</p>
                </div>
                <button
                  className={styles.primaryButton}
                  onClick={() => openScreen("explore")}
                >
                  {t("prototypeFindMentor")} <ArrowRight size={17} />
                </button>
              </section>
              <section
                className={styles.workspaceFocus}
                aria-labelledby="current-request-title"
              >
                <div className={styles.focusHeader}>
                  <div>
                    <h2 id="current-request-title">
                      {requests[0]
                        ? t("workspaceCurrentRequest")
                        : t("workspaceNoRequest")}
                    </h2>
                    {isDemoMode && <span>{t("workspaceDemoSample")}</span>}
                  </div>
                  {requests[0] && (
                    <span className={styles.focusStatus}>
                      {requests[0].state === "proposed"
                        ? t("workspaceRequestTime")
                        : t("workspaceRequestWaiting")}
                    </span>
                  )}
                </div>
                {requests[0] ? (
                  <>
                    <h3>{requests[0].title}</h3>
                    <p className={styles.focusDetail}>{requests[0].detail}</p>
                    <div className={styles.focusFooter}>
                      <p>{t("workspaceRequestNext")}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <p className={styles.focusDetail}>
                      {t("workspaceNoRequestText")}
                    </p>
                    <button
                      className={styles.textButton}
                      onClick={() => openScreen("explore")}
                    >
                      {t("prototypeFindMentor")} <ArrowRight size={15} />
                    </button>
                  </>
                )}
              </section>
              <section
                className={styles.homeHow}
                aria-labelledby="home-how-title"
              >
                <h2 id="home-how-title">{t("onboardingHowTitle")}</h2>
                <ol>
                  <li>
                    <strong>{t("workspaceStepOneTitle")}</strong>
                    <p>{t("workspaceStepOneText")}</p>
                  </li>
                  <li>
                    <strong>{t("workspaceStepTwoTitle")}</strong>
                    <p>{t("workspaceStepTwoText")}</p>
                  </li>
                  <li>
                    <strong>{t("workspaceStepThreeTitle")}</strong>
                    <p>{t("workspaceStepThreeText")}</p>
                  </li>
                </ol>
              </section>
              <section className={styles.firstRequest}>
                <div>
                  <h2>{t("workspaceFirstRequestTitle")}</h2>
                  <p>{t("workspaceFirstRequestText")}</p>
                </div>
                <button
                  className={styles.secondaryButton}
                  onClick={() => openScreen("new-request")}
                >
                  {t("workspaceFirstRequestAction")} <ArrowRight size={16} />
                </button>
              </section>
            </>
          )}

          {screen === "home" && role === "mentor" && (
            <PrototypeMentorHome
              isDemoMode={isDemoMode}
              invitationStates={invitationStates}
              onStatusChange={setInvitationStatus}
              onOpenInvitations={() => openScreen("requests")}
            />
          )}

          {screen === "explore" && !isDemoMode && (
            <AccountMentorDiscovery
              onNewRequest={() => openScreen("new-request")}
            />
          )}

          {screen === "explore" && isDemoMode && (
            <PrototypeDiscovery
              isDemoMode={isDemoMode}
              search={search}
              setSearch={setSearch}
              filter={filter}
              setFilter={setFilter}
              savedOnly={savedOnly}
              onToggleSaved={() => setSavedOnly((value) => !value)}
              onClearFilters={() => {
                setSearch("");
                setFilter("all");
                setSavedOnly(false);
              }}
              favoriteIds={favoriteIds}
              visibleMentors={visibleMentors}
              toggleFavorite={toggleFavorite}
              openMentor={openMentor}
              onNewRequest={() => openScreen("new-request")}
            />
          )}

          {screen === "mentor-profile" && (
            <PrototypeMentorCard
              mentor={selectedMentor}
              onBack={() => openScreen("explore")}
              onRequest={() => openScreen("new-request")}
            />
          )}

          {screen === "new-request" && (
            <section className={styles.formScreen}>
              <button
                className={styles.backLink}
                onClick={() =>
                  authSession?.user
                    ? openScreen("requests")
                    : openMentor(selectedMentor)
                }
              >
                <ArrowLeft size={16} />{" "}
                {authSession?.user
                  ? t("prototypeRequestsTitle")
                  : selectedMentor.name}
              </button>
              <div className={styles.screenHeading}>
                <div>
                  <h1>{t("prototypeRequestFormTitle")}</h1>
                </div>
              </div>
              {authSession?.user ? (
                <RequestForm
                  minDate={requestDateRange.min}
                  maxDate={requestDateRange.max}
                  mode="account"
                  accountId={authSession.user.id}
                  preferredMentorPublicId={preferredMentorPublicId}
                  onComplete={(preferenceUnavailable) => {
                    openScreen("requests");
                    void loadAccountRequests();
                    notify(
                      t(
                        preferenceUnavailable
                          ? "requestMentorPreferenceUnavailable"
                          : "prototypeRequestSentForReview",
                      ),
                    );
                  }}
                />
              ) : (
                <form className={styles.requestForm} onSubmit={submitRequest}>
                  <div className={styles.formMentor}>
                    <span
                      className={`${styles.avatar} ${styles[`avatar${capitalize(selectedMentor.color)}`]}`}
                    >
                      {selectedMentor.initials}
                    </span>
                    <div>
                      <small>{t("prototypeUncontactedPreference")}</small>
                      <strong>{selectedMentor.name}</strong>
                    </div>
                  </div>
                  <label className={styles.fieldLabel}>
                    {t("prototypeTaskLabel")}
                    <textarea
                      value={task}
                      onChange={(event) => setTask(event.target.value)}
                      placeholder={t("prototypeTaskPlaceholder")}
                      required
                      rows={4}
                    />
                  </label>
                  <div className={styles.formTwoCol}>
                    <label className={styles.fieldLabel}>
                      {t("prototypeDeadlineLabel")}
                      <input
                        type="date"
                        value={deadline}
                        onChange={(event) => setDeadline(event.target.value)}
                        required
                      />
                    </label>
                    <label className={styles.fieldLabel}>
                      {t("prototypeTimeLabel")}
                      <select
                        value={timeWindow}
                        onChange={(event) => setTimeWindow(event.target.value)}
                      >
                        <option>{t("prototypeTimeOptionOne")}</option>
                        <option>{t("prototypeTimeOptionTwo")}</option>
                        <option>{t("prototypeTimeOptionThree")}</option>
                      </select>
                    </label>
                  </div>
                  <div className={styles.formNotice}>
                    <ShieldCheck size={18} />
                    <p>{t("prototypeMentorRequestMeaning")}</p>
                  </div>
                  <div className={styles.formActions}>
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      onClick={() => openMentor(selectedMentor)}
                    >
                      {t("prototypeCancel")}
                    </button>
                    <button className={styles.primaryButton} type="submit">
                      {t("prototypeSubmitRequest")} <ArrowRight size={16} />
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {screen === "requests" &&
            role === "learner" &&
            openAccountRequestId && (
              <AccountRequestDetail
                key={openAccountRequestId}
                requestId={openAccountRequestId}
                onBack={() => {
                  setOpenAccountRequestId(null);
                  void loadAccountRequests();
                }}
              />
            )}

          {screen === "requests" &&
            role === "learner" &&
            !openAccountRequestId && (
              <PrototypeRequests
                requests={requests}
                hasAccount={Boolean(authSession?.user)}
                requestsLoading={requestsLoading}
                requestsLoadError={requestsLoadError}
                onNewRequest={() => openScreen("new-request")}
                onRetry={() => void loadAccountRequests()}
                onOpen={(request, message) => {
                  if (typeof request.id === "string")
                    setOpenAccountRequestId(request.id);
                  else notify(message);
                }}
              />
            )}

          {screen === "requests" && role === "mentor" && !isDemoMode && (
            <AccountInvitations />
          )}

          {screen === "requests" && role === "mentor" && isDemoMode && (
            <PrototypeInvitations
              isDemoMode={isDemoMode}
              invitationStates={invitationStates}
              onStatusChange={setInvitationStatus}
              onOpen={notify}
            />
          )}

          {screen === "sessions" && !isDemoMode && (
            <AccountSessions
              key={role}
              onExplore={
                role === "learner" ? () => openScreen("explore") : undefined
              }
            />
          )}

          {screen === "sessions" && isDemoMode && (
            <PrototypeSessions
              isDemoMode={isDemoMode}
              sessionTab={sessionTab}
              setSessionTab={setSessionTab}
              onOpenDemoMeeting={() => notify(t("prototypeDemoMeetingToast"))}
              onExplore={() => openScreen("explore")}
            />
          )}

          {screen === "profile" && hasMentorProfileWorkspace && (
            <AccountMentorProfile />
          )}

          {screen === "profile" && !hasMentorProfileWorkspace && (
            <PrototypeProfile
              isDemoMode={isDemoMode}
              editingProfile={editingProfile}
              displayName={displayName}
              studyArea={studyArea}
              about={about}
              mySkills={mySkills}
              accountInitials={accountInitials}
              account={authSession?.user}
              role={role}
              addingSkill={addingSkill}
              skillDraft={skillDraft}
              onSave={() => {
                setEditingProfile(false);
                setAddingSkill(false);
                setSkillDraft("");
                notify(t("prototypeProfileSavedToast"));
              }}
              onCancel={cancelProfileEdit}
              onEdit={() => {
                setProfileSnapshot({
                  name: displayName,
                  study: studyArea,
                  about,
                  skills: [...mySkills],
                });
                setEditingProfile(true);
              }}
              onRemoveSkill={(skill) =>
                setMySkillsDraft((current) =>
                  (current ?? mySkills).filter((item) => item !== skill),
                )
              }
              onToggleAddingSkill={() => setAddingSkill((value) => !value)}
              onAddSkill={saveSkill}
              onNameChange={setDisplayNameDraft}
              onStudyChange={setStudyAreaDraft}
              onAboutChange={setAboutDraft}
              onSkillDraftChange={setSkillDraft}
              onContinue={() =>
                openScreen(role === "learner" ? "explore" : "home")
              }
            />
          )}

          {screen === "settings" && (
            <section className={styles.settingsScreen}>
              <div className={styles.screenHeading}>
                <div>
                  <h1>{t("prototypeSettingsTitle")}</h1>
                </div>
              </div>
              <div className={styles.settingsGroup}>
                <div className={styles.settingsGroupHeading}>
                  <ShieldCheck size={19} />
                  <div>
                    <h2>{t("prototypeContactSharingTitle")}</h2>
                    <p>{t("prototypeContactSharingHint")}</p>
                  </div>
                </div>
                {isDemoMode && (
                  <SettingToggle
                    title={t("prototypePublicProfile")}
                    detail={t("prototypePublicProfileHint")}
                    checked={profileVisible}
                    onChange={() => setProfileVisible((value) => !value)}
                  />
                )}
                {hasMentorProfileWorkspace && (
                  <button
                    className={styles.settingsLink}
                    onClick={() => openScreen("profile")}
                  >
                    <span>
                      <strong>{t("mentorProfileVisibility")}</strong>
                    </span>
                    <ArrowRight size={17} />
                  </button>
                )}
                {isDemoMode && (
                  <SettingToggle
                    title={t("prototypeNotifications")}
                    detail={t("prototypeNotificationSettingHint")}
                    checked={notifications}
                    onChange={() => setNotifications((value) => !value)}
                  />
                )}
                <button
                  className={styles.settingsLink}
                  onClick={() => router.push("/privacy")}
                >
                  <span>
                    <strong>{t("prototypePrivacy")}</strong>
                    <small>{t("prototypePrivacyReview")}</small>
                  </span>
                  <ArrowRight size={17} />
                </button>
              </div>
              <div className={styles.settingsGroup}>
                <div className={styles.settingsGroupHeading}>
                  <Settings size={19} />
                  <div>
                    <h2>{t("prototypePreferenceTitle")}</h2>
                    <p>{t("prototypePreferenceHint")}</p>
                  </div>
                </div>
                <Link
                  className={styles.languageSetting}
                  href="/demo?view=settings&section=language"
                >
                  {t("prototypeLanguage")}
                  <span lang={language}>
                    {language === "en"
                      ? t("languageEnglish")
                      : language === "ru"
                        ? t("languageRussian")
                        : t("languageKazakh")}
                  </span>
                </Link>
                <button
                  className={styles.settingsLink}
                  onClick={() =>
                    authSession?.user
                      ? openScreen("profile")
                      : router.push("/login")
                  }
                >
                  <span>
                    <strong>
                      {authSession?.user.name ?? t("prototypeSignIn")}
                    </strong>
                    <small>
                      {authSession?.user.email ??
                        t("prototypeSwitchDemoAccount")}
                    </small>
                  </span>
                  <ArrowRight size={17} />
                </button>
                <button
                  className={`${styles.settingsLink} ${styles.signOutLink}`}
                  disabled={authAction !== null}
                  aria-busy={authAction === "signout"}
                  onClick={() =>
                    authSession?.user ? void signOut() : router.push("/signup")
                  }
                >
                  <span>
                    <strong>
                      {authSession?.user
                        ? t("prototypeSignOut")
                        : t("onboardingCreateAccount")}
                    </strong>
                    <small>
                      {authSession?.user
                        ? t("prototypeReturnToSignIn")
                        : t("prototypeCreateAccountHint")}
                    </small>
                  </span>
                  <LogOut size={17} />
                </button>
              </div>
            </section>
          )}
        </div>
      </main>
      {toast && (
        <div className={styles.toast} role="status">
          <CheckCircle2 size={18} /> {toast}
          <button
            onClick={() => setToast("")}
            aria-label={t("prototypeDismissToast")}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

function SettingToggle({
  title,
  detail,
  checked,
  onChange,
}: {
  title: string;
  detail: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className={styles.settingToggle}>
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`${styles.switch} ${checked ? styles.switchOn : ""}`}
        onClick={onChange}
      >
        <span />
      </button>
    </div>
  );
}
