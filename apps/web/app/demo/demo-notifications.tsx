"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatKazakhstanTime } from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { exchangeHref } from "./demo-exchange-fields";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-comms.module.css";

const notificationLabels = {
  offer: "demoInboxOffer",
  accepted: "demoInboxAccepted",
  message: "demoInboxMessage",
  message_request: "demoInboxMessageRequest",
  session: "demoInboxSession",
  wallet: "demoInboxWallet",
  dispute: "demoInboxDispute",
  resolved: "demoInboxResolved",
} as const;

type Notification = {
  id: string;
  kind: keyof typeof notificationLabels;
  exchangeId: string | null;
  threadId: string | null;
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

function notificationDestination(notification: Notification) {
  if (notification.kind === "wallet") {
    return { href: "/demo?view=wallet", label: "demoWalletTitle" } as const;
  }
  if (
    notification.threadId &&
    ["message", "message_request"].includes(notification.kind)
  ) {
    return {
      href: `/demo?${new URLSearchParams({ view: "messages", thread: notification.threadId })}`,
      label: "demoInboxOpenMessage",
    } as const;
  }
  if (!notification.exchangeId) return null;
  if (
    notification.kind === "message" ||
    notification.kind === "message_request"
  ) {
    return {
      href: `/demo?${new URLSearchParams({ view: "messages", exchange: notification.exchangeId })}`,
      label: "demoInboxOpenMessage",
    } as const;
  }
  return {
    href: exchangeHref(notification.exchangeId),
    label: "demoMessageOpenExchange",
  } as const;
}

export function DemoNotifications({
  onRead,
}: {
  onRead?: (count: number) => void;
}) {
  const t = useTranslations();
  const { language } = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<InboxResult>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const inbox = result?.inbox;
  const unread = inbox?.unread;
  const loading = result?.attempt !== attempt;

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

  async function markRead(body: { id: string } | { all: true }) {
    if (saving.current || loading) return;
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
    } catch {
      setFailed(true);
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <section className={fields.screen} aria-labelledby="demo-inbox-title">
      <header className={workspace.lead}>
        <div className={styles.conversationHead}>
          <h1 id="demo-inbox-title">{t("demoInboxTitle")}</h1>
          {unread !== undefined && (
            <span className={styles.unread} role="status">
              {t("demoInboxUnreadCount")} · {unread}
            </span>
          )}
        </div>
        <div className={fields.actions}>
          <button
            className={workspace.secondary}
            type="button"
            onClick={refresh}
            disabled={loading || pending}
          >
            {t("demoInboxRefresh")}
          </button>
          {Boolean(unread) && (
            <button
              className={workspace.secondary}
              type="button"
              onClick={() => void markRead({ all: true })}
              disabled={pending || loading}
            >
              {t("demoInboxMarkAll")}
            </button>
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
          <button
            className={workspace.secondary}
            type="button"
            onClick={refresh}
          >
            {t("prototypeRetry")}
          </button>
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
        <ul className={styles.notifications} role="list" aria-busy={pending}>
          {inbox.notifications.map((notification) => {
            const destination = notificationDestination(notification);
            return (
              <li
                className={`${workspace.panel} ${styles.notification}`}
                key={notification.id}
              >
                <div className={styles.notificationEvidence}>
                  <div className={styles.conversationHead}>
                    <h2>{t(notificationLabels[notification.kind])}</h2>
                    {!notification.readAt && (
                      <span className={styles.unread}>
                        {t("demoInboxUnread")}
                      </span>
                    )}
                  </div>
                  {notification.partner && <p>{notification.partner}</p>}
                  <time
                    dateTime={notification.createdAt}
                    className={fields.hint}
                  >
                    {formatKazakhstanTime(
                      new Date(notification.createdAt),
                      language,
                    )}
                  </time>
                </div>
                {(destination || !notification.readAt) && (
                  <div className={fields.actions}>
                    {destination && (
                      <Link
                        className={workspace.secondary}
                        href={destination.href}
                      >
                        {t(destination.label)}
                      </Link>
                    )}
                    {!notification.readAt && (
                      <button
                        className={workspace.secondary}
                        type="button"
                        onClick={() => void markRead({ id: notification.id })}
                        disabled={pending || loading}
                      >
                        {t("demoInboxMarkOne")}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
