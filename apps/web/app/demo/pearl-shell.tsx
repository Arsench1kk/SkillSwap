"use client";

import { useDemoPreferences } from "./demo-preferences";
import { DemoNotifications } from "./demo-notifications";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  CalendarDays,
  ClipboardCheck,
  Check,
  CircleHelp,
  Compass,
  Ellipsis,
  Gift,
  History,
  Home,
  LogOut,
  LibraryBig,
  MessageCircle,
  PanelLeft,
  Settings,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Avatar,
  PearlButton,
  PearlDisclosure,
  SkillCoinMark,
  type AvatarProps,
} from "@/components/pearl/primitives";
import primitives from "@/components/pearl/pearl.module.css";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { shellLabels } from "./pearl-shell-copy";
import css from "./pearl-shell.module.css";
import { trustCopy } from "./trust-center-copy";

const modes = ["expanded", "compact", "hidden"] as const;
type SidebarMode = (typeof modes)[number];
const layoutEvent = "skillswap:pearl-sidebar";
type Nav = { id: string; label: string; icon: LucideIcon };
type Account = Pick<AvatarProps, "image" | "portrait"> & {
  id: string;
  name: string;
};

export function isReviewerView(view: string | null): boolean {
  return view === "trust" || view === "disputes" || view === "analytics";
}

function subscribeSidebar(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(layoutEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(layoutEvent, listener);
  };
}

function loadSidebar(key: string): SidebarMode {
  try {
    const stored = localStorage.getItem(key);
    return stored === "compact" || stored === "hidden" ? stored : "expanded";
  } catch {
    return "expanded";
  }
}

function activeView(view: string | null) {
  if (view === "room" || view === "feedback") return "sessions";
  if (view === "offer") return "exchanges";
  if (view === "profile") return "me";
  return view ?? "home";
}

function navHref(id: string) {
  if (id.startsWith("trust-")) {
    return `/demo?view=trust&section=${id.slice(6)}`;
  }
  return id === "home" ? "/demo" : `/demo?view=${id}`;
}

export function PearlShell({
  account,
  available,
  unread,
  onNotificationsRead,
  canReview,
  view,
  mainClassName,
  children,
  onSignOut,
  signingOut,
  studentWorkspace,
  rehearsalTools,
}: {
  account?: Account;
  available?: number;
  unread: number;
  onNotificationsRead?: (count: number) => void;
  canReview: boolean;
  view: string | null;
  mainClassName?: string;
  children: ReactNode;
  onSignOut: () => void;
  signingOut: boolean;
  studentWorkspace: boolean;
  rehearsalTools: boolean;
}) {
  const t = useTranslations();
  const { settings } = useDemoPreferences();
  const { language } = useLanguage();
  const labels = shellLabels(language);
  const reviewLabels = trustCopy[language];
  const searchParams = useSearchParams();
  const reviewer =
    canReview &&
    (isReviewerView(view) ||
      (view === "settings" &&
        searchParams.get("section") === "language" &&
        searchParams.get("workspace") === "reviewer"));
  const studentTools = Boolean(account && studentWorkspace);
  const key = `skillswap:pearl-sidebar:${account?.id ?? "guest"}`;
  const storedMode = useSyncExternalStore(
    subscribeSidebar,
    () => loadSidebar(key),
    () => "expanded" as const,
  );
  const [volatileMode, setVolatileMode] = useState<{
    key: string;
    mode: SidebarMode;
  }>();
  const layout = volatileMode?.key === key ? volatileMode.mode : storedMode;
  const [moreOpen, setMoreOpen] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const section = view === "trust" ? searchParams.get("section") : null;
  const current =
    section === "profiles" || section === "reports" || section === "history"
      ? `trust-${section}`
      : activeView(view);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    function updateKeyboard() {
      const field = document.activeElement;
      const editing =
        field instanceof HTMLElement &&
        field.matches(
          'textarea,input:not([type="checkbox"],[type="radio"],[type="button"],[type="submit"]),[contenteditable="true"]',
        );
      setKeyboard(
        Boolean(
          editing &&
          viewport &&
          viewport.scale === 1 &&
          window.innerHeight - viewport.height > 120,
        ),
      );
    }
    viewport.addEventListener("resize", updateKeyboard);
    document.addEventListener("focusin", updateKeyboard);
    document.addEventListener("focusout", updateKeyboard);
    return () => {
      viewport.removeEventListener("resize", updateKeyboard);
      document.removeEventListener("focusin", updateKeyboard);
      document.removeEventListener("focusout", updateKeyboard);
    };
  }, []);

  function chooseLayout(next: SidebarMode) {
    try {
      localStorage.setItem(key, next);
      setVolatileMode(undefined);
      window.dispatchEvent(new Event(layoutEvent));
    } catch {
      setVolatileMode({ key, mode: next });
    }
  }

  const home: Nav = { id: "home", label: t("prototypeNavHome"), icon: Home };
  const explore: Nav = { id: "explore", label: labels.explore, icon: Compass };
  const match: Nav = {
    id: "match",
    label: t("demoMatchTitle"),
    icon: Sparkles,
  };
  const sessions: Nav = {
    id: "sessions",
    label: t("demoSessionListTitle"),
    icon: CalendarDays,
  };
  const messages: Nav = {
    id: "messages",
    label: t("demoMessageTitle"),
    icon: MessageCircle,
  };
  const library: Nav = {
    id: "library",
    label: labels.library,
    icon: LibraryBig,
  };
  const studentGroups: Nav[][] = [
    [home, explore, match],
    [
      sessions,
      { id: "exchanges", label: t("demoExchangeList"), icon: ArrowLeftRight },
      messages,
    ],
    [
      { id: "wallet", label: t("demoWalletTitle"), icon: Wallet },
      { id: "rewards", label: t("demoRewardTitle"), icon: Gift },
    ],
  ];
  const reviewerNav: Nav[] = [
    { id: "trust", label: reviewLabels.overview, icon: ShieldCheck },
    { id: "disputes", label: reviewLabels.disputes, icon: ShieldAlert },
    {
      id: "trust-profiles",
      label: reviewLabels.profiles,
      icon: ClipboardCheck,
    },
    { id: "trust-reports", label: reviewLabels.reports, icon: MessageCircle },
    { id: "trust-history", label: reviewLabels.history, icon: History },
  ];
  const labName = {
    en: "Demo Lab",
    ru: "Демонстрационная лаборатория",
    kk: "Демо зертханасы",
  }[language];
  const launch: Nav[] = rehearsalTools
    ? [{ id: "launch", label: labName, icon: ShieldCheck }]
    : [];
  const groups = reviewer
    ? [reviewerNav]
    : studentTools
      ? [
          ...studentGroups,
          ...(canReview
            ? [[{ ...reviewerNav[0], label: reviewLabels.shorterName }]]
            : []),
        ]
      : [[home, explore, ...launch]];
  const tabs = reviewer
    ? reviewerNav.slice(0, 4)
    : studentTools
      ? [home, explore, sessions, messages]
      : [home, explore, ...launch];
  const moreItems = reviewer
    ? [reviewerNav[4], { ...home, label: labels.student }]
    : [
        ...groups
          .flat()
          .filter((item) => !tabs.some((tab) => tab.id === item.id)),
        ...(studentTools
          ? [
              library,
              { id: "me", label: t("prototypeNavProfile"), icon: UserRound },
            ]
          : []),
      ];
  const routeLabel =
    current === "library"
      ? labels.library
      : groups.flat().find((item) => item.id === current)?.label;
  const brand = (className: string) => (
    <Link
      className={className}
      href={reviewer ? navHref("trust") : account ? navHref("home") : "/"}
      prefetch={false}
      aria-label={reviewer ? reviewLabels.name : t("brand")}
    >
      {reviewer ? (
        <ShieldCheck size={27} aria-hidden="true" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/pearl/koi-a.svg" width={34} height={34} alt="" />
      )}
      <span>{reviewer ? reviewLabels.shorterName : t("brand")}</span>
    </Link>
  );
  function navItem({ id, label, icon: Icon }: Nav, drawerLink = false) {
    return (
      <Link
        key={id}
        className={css.navItem}
        href={navHref(id)}
        aria-current={id === current ? "page" : undefined}
        onClick={drawerLink ? () => drawer.current?.close() : undefined}
      >
        <Icon size={20} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <div
      className={`${primitives.scope} ${css.shell} skill-canvas`}
      data-sidebar={layout}
      data-workspace-reduced={settings.motion || undefined}
      data-reviewer={reviewer}
      data-reviewer-case={reviewer && Boolean(searchParams.get("case"))}
      data-signed={studentTools}
      data-keyboard={keyboard}
    >
      <a className={css.skip} href="#demo-content">
        {t("demoWorkspaceSkip")}
      </a>
      <aside className={css.sidebar}>
        {brand(css.brand)}
        <nav
          aria-label={
            reviewer ? reviewLabels.accessLabel : t("workspaceNavigate")
          }
        >
          {groups.map((group) => (
            <div className={css.navGroup} key={group[0].id}>
              {group.map((item) => navItem(item))}
            </div>
          ))}
          {reviewer && (
            <div className={css.navGroup}>
              {navItem({ ...home, label: labels.student })}
            </div>
          )}
        </nav>
      </aside>
      <div className={css.workspace}>
        <header className={css.header}>
          <div className={css.headerStart}>
            <PearlDisclosure
              className={css.sidebarControl}
              label={labels.sidebar}
              trigger={<PanelLeft size={20} aria-hidden="true" />}
            >
              {modes.map((mode) => (
                <button
                  type="button"
                  className={css.menuItem}
                  key={mode}
                  aria-pressed={layout === mode}
                  data-close-disclosure
                  onClick={() => chooseLayout(mode)}
                >
                  {labels[mode]}{" "}
                  {layout === mode && <Check size={17} aria-hidden="true" />}
                </button>
              ))}
            </PearlDisclosure>
            {brand(`${css.brand} ${css.headerBrand}`)}
            <span className={css.breadcrumb}>
              {reviewer && reviewLabels.shorterName}
              {reviewer && routeLabel && " / "}
              {routeLabel}
            </span>
          </div>
          <div className={css.headerActions}>
            {account ? (
              <>
                {studentTools && !reviewer && (
                  <Link
                    className={css.quickMatch}
                    href={navHref("match")}
                    aria-label={match.label}
                    aria-current={current === "match" ? "page" : undefined}
                  >
                    <Sparkles size={18} aria-hidden="true" />
                    <span aria-hidden="true">AI</span>
                  </Link>
                )}
                {studentTools && !reviewer && (
                  <Link
                    className={css.balance}
                    href={navHref("wallet")}
                    aria-current={view === "wallet" ? "page" : undefined}
                    aria-label={
                      available === undefined
                        ? t("demoWalletTitle")
                        : `${t("demoWalletTitle")}, ${available} SC`
                    }
                  >
                    <SkillCoinMark />
                    {available !== undefined && <span>{available} SC</span>}
                  </Link>
                )}
                {studentTools && !reviewer && (
                  <PearlDisclosure
                    className={css.notificationDisclosure}
                    deferContent
                    label={
                      unread
                        ? `${t("demoInboxTitle")}, ${unread}`
                        : t("demoInboxTitle")
                    }
                    trigger={
                      <>
                        <Bell size={20} aria-hidden />
                        {unread > 0 && (
                          <span className={css.noticeBadge} aria-hidden>
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </>
                    }
                  >
                    <DemoNotifications compact onRead={onNotificationsRead} />
                  </PearlDisclosure>
                )}
                <PearlDisclosure
                  label={t("demoSettingsAccount")}
                  active={current === "me" || view === "settings"}
                  trigger={
                    <Avatar
                      name={account.name}
                      image={account.image}
                      portrait={account.portrait}
                    />
                  }
                >
                  <p className={css.identity}>{account.name}</p>
                  {studentTools && (
                    <>
                      <Link className={css.menuItem} href={navHref("me")}>
                        <UserRound size={18} aria-hidden="true" />
                        {t("prototypeNavProfile")}
                      </Link>
                    </>
                  )}
                  <Link
                    className={css.menuItem}
                    href={
                      reviewer
                        ? "/demo?view=settings&section=language&workspace=reviewer"
                        : studentTools
                          ? navHref("settings")
                          : "/demo?view=settings&section=language"
                    }
                    target={
                      view === "room" ||
                      view === "messages" ||
                      view === "library" ||
                      view === "profile"
                        ? "_blank"
                        : undefined
                    }
                    rel="noopener"
                  >
                    <Settings size={18} aria-hidden="true" />
                    {t("demoSettings")}
                  </Link>
                  <Link
                    className={css.menuItem}
                    href="/#questions"
                    prefetch={false}
                  >
                    <CircleHelp size={18} aria-hidden="true" />
                    {t("prototypeHelpTitle")}
                  </Link>
                  <button
                    type="button"
                    className={css.menuItem}
                    disabled={signingOut}
                    onClick={onSignOut}
                  >
                    <LogOut size={18} aria-hidden="true" />
                    {t("prototypeSignOut")}
                  </button>
                </PearlDisclosure>
              </>
            ) : (
              <>
                <Link className={css.balance} href="/login?entry=demo">
                  {t("onboardingLogIn")}
                </Link>
              </>
            )}
          </div>
        </header>
        <main
          id="demo-content"
          className={`${css.content} ${mainClassName ?? ""}`}
          tabIndex={-1}
        >
          {children}
        </main>
      </div>
      <nav
        className={css.bottom}
        aria-label={
          reviewer ? reviewLabels.accessLabel : t("workspaceNavigate")
        }
      >
        {tabs.map((item) => navItem(item))}
        {moreItems.length > 0 && (
          <button
            type="button"
            ref={moreTrigger}
            className={css.navItem}
            aria-haspopup="dialog"
            aria-controls="pearl-more"
            aria-expanded={moreOpen}
            aria-current={
              moreItems.some((item) => item.id === current) ? "page" : undefined
            }
            onClick={() => {
              drawer.current?.showModal();
              setMoreOpen(true);
            }}
          >
            <Ellipsis size={20} aria-hidden="true" />
            <span>{t("demoWorkspaceMore")}</span>
          </button>
        )}
      </nav>
      <dialog
        id="pearl-more"
        className={css.drawer}
        ref={drawer}
        aria-labelledby="pearl-more-title"
        onClose={() => {
          setMoreOpen(false);
          moreTrigger.current?.focus();
        }}
      >
        <div className={css.drawerHeading}>
          <h2 id="pearl-more-title">{t("demoWorkspaceMore")}</h2>
          <form method="dialog">
            <PearlButton
              type="submit"
              variant="quiet"
              aria-label={labels.close}
            >
              <X size={20} aria-hidden="true" />
            </PearlButton>
          </form>
        </div>
        <nav aria-label={t("demoWorkspaceMore")}>
          {moreItems.map((item) => navItem(item, true))}
        </nav>
      </dialog>
    </div>
  );
}
