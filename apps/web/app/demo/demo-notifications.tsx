"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { PearlBadge, PearlButton } from "@/components/pearl/primitives";
import type { MessageKey } from "@/messages/en";
import { formatKazakhstanTime } from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { exchangeHref } from "./demo-exchange-fields";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-notifications.module.css";

const notificationLabels = {
  offer: "demoInboxOffer",
  accepted: "demoInboxAccepted",
  message: "demoInboxMessage",
  session: "demoInboxSession",
  wallet: "demoInboxWallet",
  dispute: "demoInboxDispute",
  resolved: "demoInboxResolved",
} as const;

/** What the reader can do next on the screen the notification links to. */
const exchangeActions = {
  offer: "demoInboxReviewOffer",
  accepted: "demoInboxViewAgreement",
  session: "demoInboxViewLessons",
  dispute: "demoInboxViewDispute",
  resolved: "demoInboxViewDecision",
} as const satisfies Partial<
  Record<keyof typeof notificationLabels, MessageKey>
>;

type Notification = {
  id: string;
  kind: keyof typeof notificationLabels;
  exchangeId: string | null;
  partner: string | null;
  createdAt: string;
  readAt: string | null;
};

type Inbox = { unread: number; notifications: Notification[] };

type InboxResult = {
  attempt: number;
  status: "ready" | "error";
  inbox?: Inbox;
};

type Destination = { href: string; label: MessageKey };

/** Targets are the existing screens; only the action wording is specific. */
export function notificationDestination(
  notification: Pick<Notification, "kind" | "exchangeId">,
): Destination | null {
  if (notification.kind === "wallet") {
    return { href: "/demo?view=wallet", label: "demoInboxOpenWallet" };
  }
  if (!notification.exchangeId) return null;
  if (notification.kind === "message") {
    return {
      href: `/demo?${new URLSearchParams({ view: "messages", exchange: notification.exchangeId })}`,
      label: "demoInboxOpenMessage",
    };
  }
  return {
    href: exchangeHref(notification.exchangeId),
    label: exchangeActions[notification.kind],
  };
}

/** A plain primary click; new-tab and modified clicks keep browser behavior. */
function plainClick(event: MouseEvent) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function DemoNotifications({
  onRead,
}: {
  onRead?: (count: number) => void;
}) {
  const t = useTranslations();
  const { language } = useLanguage();
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<InboxResult>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const inbox = result?.inbox;
  const unread = inbox?.unread;
  const loading = result?.attempt !== attempt;
  const fresh = inbox?.notifications.filter((item) => !item.readAt) ?? [];
  const earlier = inbox?.notifications.filter((item) => item.readAt) ?? [];

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch("/api/demo/notifications", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const inbox: Inbox = await response.json();
        if (!controller.signal.aborted)
          setResult({ attempt, status: "ready", inbox });
      } catch {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            attempt,
            status: "error",
            inbox: previous?.inbox,
          }));
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (unread !== undefined) onRead?.(unread);
  }, [unread, onRead]);

  function refresh() {
    setFailed(false);
    setAttempt((value) => value + 1);
  }

  /** Returns false when the change could not be saved. */
  async function markRead(body: { id: string } | { all: true }) {
    if (saving.current || loading) return false;
    setFailed(false);
    saving.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/demo/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error();
      const inbox: Inbox = await response.json();
      setResult({ attempt, status: "ready", inbox });
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  // Opening an unread notification marks it read first, so the Shell badge
  // is already correct on the destination. The destination opens either way.
  async function open(
    event: MouseEvent<HTMLAnchorElement>,
    notification: Notification,
    href: string,
  ) {
    if (notification.readAt || !plainClick(event)) return;
    event.preventDefault();
    if (saving.current) return;
    await markRead({ id: notification.id });
    router.push(href);
  }

  function renderItem(notification: Notification) {
    const destination = notificationDestination(notification);
    const title = t(notificationLabels[notification.kind]);
    const read = Boolean(notification.readAt);
    return (
      <li className={styles.item} data-read={read} key={notification.id}>
        <div className={styles.evidence}>
          <div className={styles.heading}>
            <h3 className={styles.title}>{title}</h3>
            {!read && (
              <PearlBadge tone="warning">{t("demoInboxUnread")}</PearlBadge>
            )}
          </div>
          {notification.partner && (
            <p className={styles.partner}>
              {t("demoInboxWith").replace("{partner}", notification.partner)}
            </p>
          )}
          <time dateTime={notification.createdAt} className={fields.hint}>
            {formatKazakhstanTime(new Date(notification.createdAt), language)}
          </time>
        </div>
        {(destination || !read) && (
          <div className={styles.actions}>
            {destination && (
              <Link
                className={styles.action}
                data-primary={!read}
                href={destination.href}
                onClick={(event) =>
                  void open(event, notification, destination.href)
                }
              >
                {t(destination.label)}
              </Link>
            )}
            {!read && (
              <PearlButton
                variant="quiet"
                onClick={() => void markRead({ id: notification.id })}
                disabled={pending || loading}
              >
                {t("demoInboxMarkOne")}
              </PearlButton>
            )}
          </div>
        )}
      </li>
    );
  }

  return (
    <section className={fields.screen} aria-labelledby="demo-inbox-title">
      <header className={`${workspace.lead} ${styles.header}`}>
        <div className={styles.heading}>
          <h1 id="demo-inbox-title">{t("demoInboxTitle")}</h1>
          {unread !== undefined && (
            <span role="status">
              <PearlBadge tone={unread ? "warning" : "neutral"}>
                {t("demoInboxUnreadCount")} · {unread}
              </PearlBadge>
            </span>
          )}
        </div>
        <div className={styles.actions}>
          <PearlButton
            variant="secondary"
            onClick={refresh}
            disabled={pending}
            busy={loading}
          >
            {t("demoInboxRefresh")}
          </PearlButton>
          {Boolean(unread) && (
            <PearlButton
              variant="secondary"
              onClick={() => void markRead({ all: true })}
              disabled={loading}
              busy={pending}
            >
              {t("demoInboxMarkAll")}
            </PearlButton>
          )}
        </div>
      </header>

      {loading && (
        <p className={fields.hint} role="status">
          {t("loading")}
        </p>
      )}
      {!loading && result?.status === "error" && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoInboxLoadError")}</p>
          <PearlButton variant="secondary" onClick={refresh}>
            {t("prototypeRetry")}
          </PearlButton>
        </div>
      )}
      {failed && (
        <p className={fields.error} role="alert">
          {t("demoInboxReadError")}
        </p>
      )}
      {inbox?.notifications.length === 0 && (
        <div className={workspace.panel}>
          <p>{t("demoInboxEmpty")}</p>
        </div>
      )}
      {inbox && inbox.notifications.length > 0 && (
        <div className={styles.groups} aria-busy={pending}>
          <section
            className={`${workspace.panel} ${styles.group}`}
            aria-labelledby="demo-inbox-new"
          >
            <h2 id="demo-inbox-new" className={styles.groupTitle}>
              {t("demoInboxNew")} · {fresh.length}
            </h2>
            {fresh.length > 0 ? (
              <ul className={styles.list} role="list">
                {fresh.map(renderItem)}
              </ul>
            ) : (
              <p className={fields.hint}>{t("demoInboxAllRead")}</p>
            )}
          </section>
          {earlier.length > 0 && (
            <section
              className={`${workspace.panel} ${styles.group}`}
              aria-labelledby="demo-inbox-earlier"
            >
              <h2 id="demo-inbox-earlier" className={styles.groupTitle}>
                {t("demoInboxEarlier")} · {earlier.length}
              </h2>
              <ul className={styles.list} role="list">
                {earlier.map(renderItem)}
              </ul>
            </section>
          )}
        </div>
      )}
    </section>
  );
}
