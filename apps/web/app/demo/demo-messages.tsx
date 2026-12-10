"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatKazakhstanTime } from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { exchangeHref } from "./demo-exchange-fields";
import fields from "./demo-profiles.module.css";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-comms.module.css";

type Message = {
  id: string;
  body: string;
  mine: boolean;
  sentAt: string;
  readAt: string | null;
};

type Thread = {
  id: string;
  partner: string;
  messages: Message[];
};

type MessageBox = {
  threads: { id: string; partner: string; unread: number }[];
  thread: Thread | null;
};

type Response = {
  exchange: string;
  attempt: number;
  status: "ready" | "error" | "unavailable";
  data?: MessageBox;
};

const messagesHref = "/demo?view=messages";

export function DemoMessages({ exchangeId }: { exchangeId?: string }) {
  const t = useTranslations();
  const exchange = exchangeId ?? "";
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<Response>();
  const current = response?.exchange === exchange ? response : undefined;
  const loading = !current || current.attempt !== attempt;

  useEffect(() => {
    const controller = new AbortController();
    const url = exchange
      ? `/api/demo/messages?${new URLSearchParams({ exchange })}`
      : "/api/demo/messages";

    async function load() {
      try {
        const result = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (exchange && (result.status === 403 || result.status === 404)) {
          if (!controller.signal.aborted)
            setResponse({ exchange, attempt, status: "unavailable" });
          return;
        }
        if (!result.ok) throw new Error();
        const data: MessageBox = await result.json();
        if (!controller.signal.aborted)
          setResponse({ exchange, attempt, status: "ready", data });
      } catch {
        if (!controller.signal.aborted) {
          setResponse((previous) => ({
            exchange,
            attempt,
            status: "error",
            data: previous?.exchange === exchange ? previous.data : undefined,
          }));
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [exchange, attempt]);

  function refresh() {
    setAttempt((value) => value + 1);
  }

  function appendMessage(message: Message) {
    setResponse((previous) => {
      const data = previous?.data;
      const thread = data?.thread;
      if (
        previous?.exchange !== exchange ||
        previous.attempt !== attempt ||
        !data ||
        !thread ||
        thread.messages.some(({ id }) => id === message.id)
      )
        return previous;
      return {
        ...previous,
        data: {
          threads: data.threads,
          thread: { ...thread, messages: [...thread.messages, message] },
        },
      };
    });
  }

  return (
    <section className={fields.screen} aria-labelledby="demo-messages-title">
      <header className={workspace.lead}>
        <h1 id="demo-messages-title">{t("demoMessageTitle")}</h1>
        {!exchange && <p>{t("demoMessageIntro")}</p>}
        {!current?.data?.thread && (
          <button
            type="button"
            className={workspace.secondary}
            disabled={loading}
            onClick={refresh}
          >
            {t("demoMessageRefresh")}
          </button>
        )}
      </header>

      {loading && (
        <p className={fields.hint} role="status">
          {t("loading")}
        </p>
      )}
      {!loading && current?.status === "error" && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoMessageLoadError")}</p>
          <button
            type="button"
            className={workspace.secondary}
            onClick={refresh}
          >
            {t("prototypeRetry")}
          </button>
        </div>
      )}

      {current?.status === "unavailable" && (
        <div className={workspace.panel}>
          <p role="alert">{t("demoMessageThreadUnavailable")}</p>
          <Link className={workspace.secondary} href={messagesHref}>
            {t("demoMessageBack")}
          </Link>
        </div>
      )}

      {current?.data && (
        <div
          className={styles.messaging}
          data-thread-open={Boolean(current.data.thread)}
        >
          <nav
            className={workspace.panel}
            aria-labelledby="demo-message-conversations"
          >
            <h2 id="demo-message-conversations">
              {t("demoMessageConversations")}
            </h2>
            {current.data.threads.length ? (
              <ul className={styles.threadList} role="list">
                {current.data.threads.map((thread) => (
                  <li key={thread.id}>
                    <Link
                      href={`/demo?${new URLSearchParams({ view: "messages", exchange: thread.id })}`}
                      className={styles.threadLink}
                      aria-current={exchange === thread.id ? "page" : undefined}
                    >
                      <strong>{thread.partner}</strong>
                      {thread.unread > 0 && (
                        <span className={styles.unread}>
                          {t("demoMessageUnread")} · {thread.unread}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <p className={fields.hint}>{t("demoMessageNoThreads")}</p>
                <Link
                  className={workspace.secondary}
                  href="/demo?view=exchanges"
                >
                  {t("demoMessageSeeExchanges")}
                </Link>
              </>
            )}
          </nav>

          {current.data.thread && (
            <Conversation
              key={current.data.thread.id}
              thread={current.data.thread}
              refreshing={loading}
              onRefresh={refresh}
              onMessage={appendMessage}
            />
          )}
          {current.data.thread === null && current.data.threads.length > 0 && (
            <p className={workspace.panel}>
              {t(
                exchange ? "demoMessageThreadUnavailable" : "demoMessageChoose",
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Conversation({
  thread,
  refreshing,
  onRefresh,
  onMessage,
}: {
  thread: Thread;
  refreshing: boolean;
  onRefresh: () => void;
  onMessage: (message: Message) => void;
}) {
  const t = useTranslations();
  const { language } = useLanguage();
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const replay = useRef<{ id: string; body: string }>(null);
  const sending = useRef(false);
  const history = useRef<HTMLOListElement>(null);
  const messages = [...thread.messages].sort((left, right) =>
    left.sentAt.localeCompare(right.sentAt),
  );
  const lastMessage = messages.at(-1)?.id;

  useEffect(() => {
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [lastMessage]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending.current || refreshing) return;
    if (replay.current?.body !== body)
      replay.current = { body, id: crypto.randomUUID() };

    sending.current = true;
    setPending(true);
    setFailed(false);
    try {
      const result = await fetch("/api/demo/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exchangeId: thread.id, ...replay.current }),
      });
      if (!result.ok) throw new Error();
      const { message } = (await result.json()) as { message: Message };
      onMessage(message);
      setDraft("");
      replay.current = null;
    } catch {
      setFailed(true);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <section
      className={workspace.panel}
      aria-labelledby="demo-conversation-title"
    >
      <div className={styles.conversationHead}>
        <h2 id="demo-conversation-title">{thread.partner}</h2>
        <div className={fields.actions}>
          <Link
            className={`${workspace.secondary} ${styles.threadBack}`}
            href={messagesHref}
          >
            {t("demoMessageBack")}
          </Link>
          <Link className={workspace.secondary} href={exchangeHref(thread.id)}>
            {t("demoMessageOpenExchange")}
          </Link>
          <button
            type="button"
            className={workspace.secondary}
            onClick={onRefresh}
            disabled={pending || refreshing}
          >
            {t("demoMessageRefresh")}
          </button>
        </div>
      </div>

      {messages.length ? (
        <ol
          ref={history}
          className={styles.history}
          tabIndex={0}
          aria-label={t("demoMessageHistory")}
        >
          {messages.map((message) => (
            <li
              key={message.id}
              className={styles.message}
              data-own={message.mine}
            >
              <div className={styles.metadata}>
                <strong>
                  {message.mine ? t("demoMessageYou") : thread.partner}
                </strong>
                <time dateTime={message.sentAt}>
                  {formatKazakhstanTime(new Date(message.sentAt), language)}
                </time>
              </div>
              <p className={styles.messageBody}>{message.body}</p>
              {message.mine && (
                <p className={fields.hint}>
                  {t(message.readAt ? "demoMessageRead" : "demoMessageSent")}
                </p>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className={fields.hint}>{t("demoMessageThreadEmpty")}</p>
      )}

      <form
        className={styles.composer}
        onSubmit={(event) => void send(event)}
        aria-busy={pending}
      >
        <label className={fields.field}>
          {t("demoMessageBody")}
          <textarea
            rows={3}
            required
            maxLength={800}
            value={draft}
            readOnly={pending}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
        </label>
        {failed && (
          <p className={fields.error} role="alert">
            {t("demoMessageSendError")}
          </p>
        )}
        <div className={fields.actions}>
          <button
            type="submit"
            className={workspace.primary}
            disabled={pending || refreshing || !draft.trim()}
          >
            {t(pending ? "demoMessageSending" : "demoMessageSend")}
          </button>
        </div>
      </form>
    </section>
  );
}
