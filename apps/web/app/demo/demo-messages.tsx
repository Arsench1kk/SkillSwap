"use client";

import { Avatar, PearlButton } from "@/components/pearl/primitives";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCheck,
  ChevronRight,
  MessageCircle,
  RotateCw,
  Send,
} from "lucide-react";
import { authClient } from "@/src/lib/auth-client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { intlLocale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import { exchangeHref } from "./demo-exchange-fields";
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

type Draft = { text: string; pending?: boolean; failed?: boolean };
const emptyDraft: Draft = { text: "" };
const copy = {
  newest: [
    "Most recent among these conversations",
    "Самый новый из одноимённых диалогов",
    "Аттас сөйлесулердің ең жаңасы",
  ],
  earlier: ["Earlier conversation", "Более ранний диалог", "Бұрынғы сөйлесу"],
  draft: ["Draft", "Черновик", "Нобай"],
} as const;

export function DemoMessages({ exchangeId }: { exchangeId?: string }) {
  const owner = authClient.useSession().data?.user.id;
  return owner ? <Messages key={owner} exchangeId={exchangeId} /> : null;
}

function Messages({ exchangeId }: { exchangeId?: string }) {
  const { language, translate: t } = useLanguage();
  const locale = language === "ru" ? 1 : language === "kk" ? 2 : 0;
  const exchange = exchangeId ?? "";
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<Response>();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [posted, setPosted] = useState<Record<string, Message[]>>({});
  const replays = useRef(new Map<string, { id: string; body: string }>());
  const sending = useRef(new Map<string, AbortController>());
  const focusFrom = useRef<string>(undefined);
  const focusConversation = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const current = response?.exchange === exchange ? response : undefined;
  const loading = !current || current.attempt !== attempt;
  const thread = current?.data?.thread;

  useEffect(() => {
    const controller = new AbortController();
    const url = exchange
      ? "/api/demo/messages?" + new URLSearchParams({ exchange })
      : "/api/demo/messages";
    async function load() {
      try {
        const result = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if ([401, 403, 404].includes(result.status)) {
          if (!controller.signal.aborted) {
            setResponse({ exchange, attempt, status: "unavailable" });
            setPosted((previous) => {
              const next = { ...previous };
              delete next[exchange];
              return next;
            });
          }
          return;
        }
        if (!result.ok) throw new Error();
        const data: MessageBox = await result.json();
        if (!controller.signal.aborted)
          setResponse({ exchange, attempt, status: "ready", data });
      } catch {
        if (!controller.signal.aborted)
          setResponse((previous) => ({
            exchange,
            attempt,
            status: "error",
            data: previous?.exchange === exchange ? previous.data : undefined,
          }));
      }
    }
    void load();
    return () => controller.abort();
  }, [exchange, attempt]);

  useEffect(() => {
    const active = sending.current;
    return () => {
      for (const controller of active.values()) controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!current?.data) return;
    if (exchange && focusConversation.current) {
      title.current?.focus({ preventScroll: true });
      focusConversation.current = false;
    }
    if (!exchange && focusFrom.current) {
      (
        document.getElementById("thread-" + focusFrom.current) ??
        document.getElementById("demo-messages-title")
      )?.focus();
      focusFrom.current = undefined;
    }
  }, [current?.data, exchange]);

  function setDraft(id: string, value: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [id]: { ...(current[id] ?? emptyDraft), ...value },
    }));
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = thread?.id;
    if (!id || sending.current.has(id) || loading) return;
    const text = drafts[id]?.text ?? "";
    const body = text.trim();
    if (!body || body.length > 800) return;
    const previous = replays.current.get(id);
    const replay =
      previous?.body === body ? previous : { id: crypto.randomUUID(), body };
    replays.current.set(id, replay);
    const controller = new AbortController();
    sending.current.set(id, controller);
    setDraft(id, { pending: true, failed: false });
    try {
      const result = await fetch("/api/demo/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ exchangeId: id, ...replay }),
      });
      if (!result.ok) throw new Error();
      const { message } = (await result.json()) as { message: Message };
      if (controller.signal.aborted) return;
      setPosted((current) => ({
        ...current,
        [id]: [
          ...(current[id] ?? []).filter((item) => item.id !== message.id),
          message,
        ],
      }));
      setDrafts((current) => ({
        ...current,
        [id]: {
          ...current[id],
          text: current[id]?.text === text ? "" : (current[id]?.text ?? ""),
          pending: false,
          failed: false,
        },
      }));
      replays.current.delete(id);
    } catch {
      if (!controller.signal.aborted)
        setDraft(id, { pending: false, failed: true });
    } finally {
      sending.current.delete(id);
    }
  }

  const threads = current?.data?.threads ?? [];
  const draft = drafts[exchange] ?? emptyDraft;

  return (
    <section className={styles.comms} aria-labelledby="demo-messages-title">
      {loading && !current?.data && <p role="status">{t("loading")}</p>}
      {!loading && current?.status === "error" && (
        <div className={styles.loadError} role="alert">
          {t("demoMessageLoadError")}{" "}
          <PearlButton
            variant="secondary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t("prototypeRetry")}
          </PearlButton>
        </div>
      )}
      {current?.status === "unavailable" && (
        <div role="alert">
          {t("demoMessageThreadUnavailable")}{" "}
          <Link href={messagesHref}>{t("demoMessageBack")}</Link>
        </div>
      )}
      <div className={styles.inbox} data-thread={Boolean(thread)}>
        <nav
          className={styles.sidebar}
          aria-label={t("demoMessageConversations")}
        >
          <h1 id="demo-messages-title" tabIndex={-1}>
            {t("demoMessageTitle")}
          </h1>
          {threads.length > 0 && (
            <ul className={styles.threadList}>
              {threads.map((item) => {
                const same = threads.filter(
                  (other) => other.partner === item.partner,
                );
                const order = same.findIndex((other) => other.id === item.id);
                return (
                  <li key={item.id}>
                    <Link
                      prefetch={false}
                      id={"thread-" + item.id}
                      className={styles.threadLink}
                      href={
                        messagesHref +
                        "&exchange=" +
                        encodeURIComponent(item.id)
                      }
                      aria-current={exchange === item.id ? "page" : undefined}
                      onClick={() => {
                        focusConversation.current = true;
                      }}
                    >
                      <Avatar name={item.partner} />
                      <span>
                        <strong>{item.partner}</strong>
                        {same.length > 1 && (
                          <small>
                            {order === 0
                              ? copy.newest[locale]
                              : copy.earlier[locale] +
                                (same.length > 2 ? " · " + (order + 1) : "")}
                          </small>
                        )}
                        {drafts[item.id]?.text && (
                          <small>{copy.draft[locale]}</small>
                        )}
                      </span>
                      {item.unread > 0 ? (
                        <span
                          className={styles.unread}
                          role="img"
                          aria-label={
                            t("demoMessageUnread") + " · " + item.unread
                          }
                        >
                          {item.unread}
                        </span>
                      ) : (
                        <ChevronRight size={16} aria-hidden="true" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {!threads.length && current?.status === "ready" && (
            <div className={styles.emptyInbox}>
              <MessageCircle size={24} aria-hidden="true" />
              <p>{t("demoMessageNoThreads")}</p>
              <Link href="/demo?view=exchanges">
                {t("demoMessageSeeExchanges")}
              </Link>
            </div>
          )}
        </nav>
        {thread ? (
          <Conversation
            key={thread.id}
            thread={thread}
            posted={posted[thread.id]}
            title={title}
            draft={draft}
            onEdit={(text) => setDraft(thread.id, { text })}
            onSend={send}
            refreshing={loading}
            onRefresh={() => setAttempt((value) => value + 1)}
            onBack={() => {
              focusFrom.current = thread.id;
            }}
          />
        ) : (
          threads.length > 0 && (
            <div className={styles.choose}>
              <MessageCircle size={24} aria-hidden="true" />
              <p>{t("demoMessageChoose")}</p>
            </div>
          )
        )}
      </div>
    </section>
  );
}

function Conversation({
  thread,
  posted,
  title,
  draft,
  onEdit,
  onSend,
  refreshing,
  onRefresh,
  onBack,
}: {
  thread: Thread;
  posted?: Message[];
  title: React.RefObject<HTMLHeadingElement | null>;
  draft: Draft;
  onEdit: (text: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
}) {
  const { language, translate: t } = useLanguage();
  const chat = useRef<HTMLElement>(null);
  const history = useRef<HTMLOListElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const atBottom = useRef(true);
  const messages = [
    ...thread.messages,
    ...(posted ?? []).filter(
      (message) => !thread.messages.some((item) => item.id === message.id),
    ),
  ]
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
    .slice(-100);
  const lastMessage = messages.at(-1)?.id;
  const time = new Intl.DateTimeFormat(intlLocale[language], {
    timeZone: "Asia/Almaty",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const day = new Intl.DateTimeFormat(intlLocale[language], {
    timeZone: "Asia/Almaty",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  useEffect(() => {
    if (history.current && atBottom.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [lastMessage]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const panel = chat.current;
    const input = composer.current;
    const list = history.current;
    if (!panel || !input || !list) return;

    function resize() {
      if (!panel || !input || !list) return;
      const top = panel.getBoundingClientRect().top;
      panel.style.setProperty(
        "--chat-page-offset",
        top + window.scrollY + "px",
      );
      if (
        viewport &&
        window.innerHeight - viewport.height >= 90 &&
        (document.activeElement === input ||
          panel.style.getPropertyValue("--chat-keyboard-height"))
      ) {
        const bottom = viewport.offsetTop + viewport.height;
        const visibleTop = Math.max(top, viewport.offsetTop);
        panel.style.setProperty(
          "--chat-keyboard-height",
          bottom - visibleTop + "px",
        );
        if (input.getBoundingClientRect().bottom > bottom)
          input.scrollIntoView({ block: "nearest", behavior: "instant" });
      } else {
        panel.style.removeProperty("--chat-keyboard-height");
      }
      if (atBottom.current) list.scrollTop = list.scrollHeight;
    }

    resize();
    window.addEventListener("resize", resize);
    viewport?.addEventListener("resize", resize);
    input.addEventListener("focus", resize);
    return () => {
      window.removeEventListener("resize", resize);
      viewport?.removeEventListener("resize", resize);
      input.removeEventListener("focus", resize);
    };
  }, []);

  return (
    <section
      ref={chat}
      className={styles.chat}
      aria-labelledby="demo-conversation-title"
    >
      <header className={styles.conversationHead}>
        <Link
          href={messagesHref}
          className={styles.mobileBack}
          aria-label={t("demoMessageBack")}
          onClick={onBack}
        >
          <ArrowLeft size={19} aria-hidden="true" />
        </Link>
        <Avatar name={thread.partner} />
        <h2 id="demo-conversation-title" tabIndex={-1} ref={title}>
          {thread.partner}
        </h2>
        <PearlButton
          className={styles.refresh}
          variant="quiet"
          onClick={onRefresh}
          aria-label={t("demoMessageRefresh")}
          disabled={refreshing}
        >
          <RotateCw size={18} aria-hidden="true" />
        </PearlButton>
        <Link
          className={styles.agreement}
          href={exchangeHref(thread.id)}
          aria-label={t("demoMessageOpenExchange")}
        >
          <span>{t("demoMessageOpenExchange")}</span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </header>
      <ol
        ref={history}
        className={styles.history}
        tabIndex={0}
        aria-label={t("demoMessageHistory")}
        onScroll={(event) => {
          const el = event.currentTarget;
          atBottom.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {messages.length === 0 && (
          <li className={styles.emptyHistory}>
            <MessageCircle size={24} aria-hidden="true" />
            <p>{t("demoMessageThreadEmpty")}</p>
          </li>
        )}
        {messages.map((message, index) => {
          const sent = new Date(message.sentAt);
          const date = day.format(sent);
          const previous = messages[index - 1];
          const startsDay =
            !previous || day.format(new Date(previous.sentAt)) !== date;
          return (
            <li
              key={message.id}
              data-continuation={!startsDay && previous?.mine === message.mine}
            >
              {startsDay && (
                <div className={styles.day}>
                  <span>{date}</span>
                  <span>{t("demoMatchLocalTime")}</span>
                </div>
              )}
              <div className={styles.message} data-own={message.mine}>
                <p>{message.body}</p>
                <div className={styles.metadata}>
                  <time dateTime={message.sentAt}>{time.format(sent)}</time>
                  {message.mine && message.readAt && (
                    <span
                      role="img"
                      aria-label={t("demoMessageRead")}
                      title={t("demoMessageRead")}
                    >
                      <CheckCheck size={15} aria-hidden="true" />
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <form
        className={styles.composer}
        onSubmit={onSend}
        aria-busy={draft.pending}
      >
        {draft.failed && (
          <p className={styles.sendError} role="alert">
            {t("demoMessageSendError")}
          </p>
        )}
        <label>
          <span className={styles.sr}>{t("demoMessageBody")}</span>
          <textarea
            ref={composer}
            rows={1}
            required
            maxLength={800}
            value={draft.text}
            placeholder={t("demoMessageBody")}
            onChange={(event) => onEdit(event.currentTarget.value)}
          />
        </label>
        <PearlButton
          variant="primary"
          type="submit"
          busy={draft.pending}
          disabled={refreshing || !draft.text.trim()}
          aria-label={t(draft.failed ? "prototypeRetry" : "demoMessageSend")}
          title={t(draft.failed ? "prototypeRetry" : "demoMessageSend")}
        >
          <Send size={19} aria-hidden="true" />
        </PearlButton>
      </form>
    </section>
  );
}
