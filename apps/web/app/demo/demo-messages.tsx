"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronRight,
  Clipboard,
  Ellipsis,
  ExternalLink,
  Flag,
  MessageCircle,
  Paperclip,
  Pencil,
  Pin,
  Reply,
  Search,
  Send,
  Shield,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type {
  CompanionDraftAction,
  CompanionDraftSuggestion,
} from "@/src/contracts/demo-companion";
import type {
  DemoThreadMutation,
  SharedMaterial,
  SharedMaterialInput,
} from "@/src/contracts/demo-communications";
import type {
  LearningStage,
  LibraryItem,
} from "@/src/contracts/learning-workspace";
import { formatKazakhstanTime } from "@/src/domain/time";
import { intlLocale, type Locale } from "@/src/i18n/config";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { ArtPortrait, SkillChip } from "./demo-art";
import { exchangeHref } from "./demo-exchange-fields";
import { messagesCopy } from "./demo-messages-copy";
import styles from "./demo-messages.module.css";

type Message = {
  id: string;
  body: string;
  mine: boolean;
  sentAt: string;
  readAt: string | null;
  replyTo?: string | null;
  editedAt?: string | null;
  deleted?: boolean;
  pinned?: boolean;
  material?: SharedMaterial | null;
};

type ThreadRow = {
  id: string;
  partner: string;
  publicId?: string | null;
  synthetic?: boolean;
  avatar?: string;
  state?: "open" | "pending" | "declined";
  direction?: "incoming" | "outgoing" | null;
  exchangeId?: string | null;
  lastBody?: string | null;
  lastAt?: string | null;
  unread: number;
};

type Thread = Omit<ThreadRow, "id" | "unread"> & {
  id: string | null;
  canSend?: boolean;
  muted?: boolean;
  reason?: "blocked" | "unavailable" | null;
  messages: Message[];
  teaches?: string[];
  nextLesson?: { href: string; skill: string; scheduledAt: string };
};
type Result = {
  threads: ThreadRow[];
  thread: Thread | null;
};

type Inbox = {
  key: string;
  status: "ready" | "unavailable" | "error";
  data?: Result;
};

type Mode = "all" | "unread" | "requests";
type Target = { kind: "thread" | "partner" | "exchange"; id: string };

const messagesHref = "/demo?view=messages";
const endpoint = "/api/demo/messages";
const zone = "Asia/Almaty";
const jsonHeaders = { "Content-Type": "application/json" };

function profileHref(id: string) {
  return "/demo?" + new URLSearchParams({ view: "explore", profile: id });
}

function threadHref(id: string) {
  return messagesHref + "&" + new URLSearchParams({ thread: id });
}

function dateLabel(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: zone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function clockLabel(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

function MessageText({ value }: { value: string }) {
  const parts = value.split(/(https?:\/\/[^\s<>"']+)/gi);
  return (
    <>
      {parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const url = part.replace(/[,.!?;:]+$/, "");
        return (
          <Fragment key={index}>
            <a href={url} target="_blank" rel="noopener noreferrer">
              {url}
            </a>
            {part.slice(url.length)}
          </Fragment>
        );
      })}
    </>
  );
}

function IconAction({
  label,
  icon: Icon,
  onClick,
  pressed,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  pressed?: boolean;
}) {
  return (
    <button
      className={styles.icon}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}

function Actions({ label, children }: { label: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details
      className={styles.menu}
      ref={menu}
      onKeyDown={(event) => {
        if (event.key === "Escape" && menu.current?.open) {
          event.stopPropagation();
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget) && menu.current)
          menu.current.open = false;
      }}
    >
      <summary className={styles.icon} title={label} aria-label={label}>
        <Ellipsis size={20} aria-hidden="true" />
      </summary>
      <div
        className={styles.drop}
        onClick={() => {
          if (menu.current) {
            menu.current.open = false;
            menu.current.querySelector("summary")?.focus();
          }
        }}
      >
        {children}
      </div>
    </details>
  );
}

export function DemoMessages({ exchangeId }: { exchangeId?: string }) {
  const t = useTranslations();
  const { language } = useLanguage();
  const copy = messagesCopy[language];
  const params = useSearchParams();
  const router = useRouter();
  const [retry, setRetry] = useState(0);
  const [response, setResponse] = useState<Inbox>();
  const [mode, setMode] = useState<Mode>("all");
  const [search, setSearch] = useState("");
  const nav = useRef<HTMLUListElement>(null);
  const scroll = useRef(0);
  const viewThread = params.get("thread");
  const publicId = params.get("partner");
  const target: Target | undefined = viewThread
    ? { kind: "thread", id: viewThread }
    : publicId
      ? { kind: "partner", id: publicId }
      : exchangeId
        ? { kind: "exchange", id: exchangeId }
        : undefined;
  const query = target
    ? new URLSearchParams({ [target.kind]: target.id }).toString()
    : "";
  const current = response?.key === query ? response : undefined;
  const thread = current?.data?.thread;
  const list = response?.data?.threads ?? [];

  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    const url = query ? endpoint + "?" + query : endpoint;
    async function load() {
      if (
        reading ||
        controller.signal.aborted ||
        document.visibilityState === "hidden"
      )
        return;
      reading = true;
      try {
        const res = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Result;
        if (!controller.signal.aborted)
          setResponse({ key: query, status: "ready", data });
      } catch (error) {
        if (controller.signal.aborted) return;
        const forbidden =
          error instanceof Error && /^(403|404)$/.test(error.message);
        setResponse((previous) => ({
          key: query,
          status: forbidden ? "unavailable" : "error",
          data: forbidden
            ? { threads: previous?.data?.threads ?? [], thread: null }
            : previous?.key === query
              ? previous.data
              : undefined,
        }));
      } finally {
        reading = false;
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), query ? 1400 : 2400);
    const refresh = () => void load();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      controller.abort();
    };
  }, [query, retry]);

  useEffect(() => {
    if (!query && nav.current) nav.current.scrollTop = scroll.current;
  }, [query]);

  const refresh = () => setRetry((version) => version + 1);
  const lower = (value: string) =>
    value.toLocaleLowerCase(intlLocale[language]);
  const needle = lower(search.trim());
  const isRequest = ({ state, direction }: ThreadRow) =>
    state === "pending" && direction === "incoming";
  const requested = list.filter(isRequest).length;
  const matching = list.filter((row) => {
    if (mode === "unread" && row.unread < 1) return false;
    if (mode === "requests" && !isRequest(row)) return false;
    return (
      !needle ||
      lower([row.partner, row.lastBody].filter(Boolean).join(" ")).includes(
        needle,
      )
    );
  });

  function updated(message?: Message, id?: string) {
    if (id && (!thread?.id || target?.kind === "partner"))
      router.replace(threadHref(id), { scroll: false });
    if (message) {
      setResponse((previous) => {
        const data = previous?.data;
        if (!previous || previous.key !== query || !data?.thread)
          return previous;
        if (data.thread.messages.some((entry) => entry.id === message.id))
          return previous;
        return {
          ...previous,
          data: {
            ...data,
            thread: {
              ...data.thread,
              messages: [...data.thread.messages, message],
            },
          },
        };
      });
    }
    refresh();
  }

  return (
    <section
      className={styles.screen}
      data-message-workspace=""
      data-thread-open={Boolean(query)}
      aria-labelledby={query ? "messages-partner" : "messages-title"}
    >
      <aside
        className={styles.inbox}
        aria-label={t("demoMessageConversations")}
      >
        <div className={styles.listHeader}>
          <h1 id="messages-title">{t("demoMessageTitle")}</h1>
          <label className={styles.search}>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={copy.search}
              placeholder={copy.search}
            />
          </label>
          <div
            className={styles.filters}
            role="group"
            aria-label={t("demoMessageConversations")}
          >
            {(
              [
                ["all", copy.all],
                ["unread", t("demoMessageUnread")],
                ["requests", copy.requests],
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                {label}
                {value === "requests" && requested > 0 ? " · " + requested : ""}
              </button>
            ))}
          </div>
        </div>
        <ul
          className={styles.threads}
          ref={nav}
          onScroll={(event) => {
            scroll.current = event.currentTarget.scrollTop;
          }}
        >
          {matching.map((row) => (
            <li key={row.id}>
              <Link
                className={styles.thread}
                href={threadHref(row.id)}
                scroll={false}
                aria-current={thread?.id === row.id ? "page" : undefined}
              >
                <ArtPortrait
                  name={row.partner}
                  synthetic={row.synthetic}
                  image={row.avatar}
                  size="sm"
                />
                <span className={styles.threadText}>
                  <strong>{row.partner}</strong>
                  <span>
                    {row.lastBody ||
                      (isRequest(row)
                        ? copy.requests
                        : t("demoMessageThreadEmpty"))}
                  </span>
                </span>
                <span className={styles.threadMeta}>
                  {row.lastAt && (
                    <time
                      dateTime={row.lastAt}
                      title={formatKazakhstanTime(
                        new Date(row.lastAt),
                        language,
                      )}
                    >
                      {clockLabel(row.lastAt, language)}
                    </time>
                  )}
                  {row.unread > 0 && (
                    <span
                      className={styles.count}
                      aria-label={t("demoMessageUnread") + " " + row.unread}
                    >
                      {row.unread}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {response?.status === "ready" && matching.length === 0 && (
          <div className={styles.listEmpty}>
            <p>{list.length === 0 ? copy.noThreads : copy.noMatches}</p>
            {list.length === 0 && (
              <Link href="/demo?view=explore">
                {copy.explore}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            )}
          </div>
        )}
      </aside>
      {thread ? (
        <Conversation
          key={thread.id ?? query}
          thread={thread}
          target={target}
          onUpdate={updated}
          networkError={current?.status === "error"}
        />
      ) : (
        <div className={styles.blank} data-loading={!current || undefined}>
          {query && (
            <Link
              href={messagesHref}
              className={styles.mobileBack}
              scroll={false}
            >
              <ArrowLeft aria-hidden="true" />
              {t("demoMessageBack")}
            </Link>
          )}
          <Image
            src="/pearl/koi-a.svg"
            alt=""
            width={74}
            height={55}
            priority={false}
          />
          <h2 id="messages-partner">
            {!current
              ? t("loading")
              : current.status === "unavailable"
                ? t("demoMessageThreadUnavailable")
                : current.status === "error"
                  ? t("demoMessageLoadError")
                  : copy.waiting}
          </h2>
          {current?.status === "error" && (
            <button className={styles.action} type="button" onClick={refresh}>
              {copy.retry}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

type DraftMaterial = {
  input: SharedMaterialInput;
  title: string;
  preview?: string;
  stages?: number;
};

function prepareMaterial(item: LibraryItem): DraftMaterial | undefined {
  const { type: kind, id, title, skill, text, planProgress } = item;
  if (kind === "notes") return;
  if (kind === "explanation")
    return { input: { kind, id }, title: title ?? skill, preview: text };
  const libraryRef = (
    item as LibraryItem & {
      reference?: { exchange: string; lesson: string; resource?: string };
    }
  ).reference;
  const params = item.href?.startsWith("/demo?")
    ? new URLSearchParams(item.href.slice(6))
    : undefined;
  const exchange = libraryRef?.exchange ?? params?.get("exchange");
  const lesson = libraryRef?.lesson ?? params?.get("lesson");
  if (!exchange || !lesson) return;
  if (kind === "resource")
    return {
      input: {
        kind,
        exchange,
        lesson,
        id: libraryRef?.resource ?? id.slice(-36),
      },
      title: title ?? skill,
      preview: item.href,
    };
  return {
    input: { kind, exchange, lesson },
    title: title ?? skill,
    preview: kind === "plan" ? item.goal : undefined,
    stages: planProgress?.total,
  };
}

function MaterialChoice({
  dialog,
  onChoose,
}: {
  dialog: React.RefObject<HTMLDialogElement | null>;
  onChoose: (value: DraftMaterial) => void;
}) {
  const { language } = useLanguage();
  const copy = messagesCopy[language];
  const [materials, setMaterials] = useState<DraftMaterial[]>();
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<DraftMaterial>();
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  async function load() {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch("/api/demo/study?view=library", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      const { items } = (await res.json()) as { items: LibraryItem[] };
      setMaterials(
        items.flatMap((item) => {
          const prepared = prepareMaterial(item);
          return prepared ? [prepared] : [];
        }),
      );
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  async function openPreview(item: DraftMaterial) {
    setSelected(item);
    setFailed(false);
    if (item.input.kind !== "plan") return;
    setPreviewLoading(true);
    const { exchange, lesson } = item.input;
    try {
      const query = new URLSearchParams({ view: "notebook", exchange, lesson });
      const res = await fetch("/api/demo/study?" + query, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      const { stages } = (await res.json()) as { stages: LearningStage[] };
      if (!stages.length) throw new Error();
      const preview = stages
        .map(({ title, objective, body, task, outcome }) =>
          [title, objective, body, task, outcome].filter(Boolean).join("\n"),
        )
        .join("\n\n");
      setSelected({ ...item, preview, stages: stages.length });
    } catch {
      setFailed(true);
    } finally {
      setPreviewLoading(false);
    }
  }

  return (
    <>
      <IconAction
        label={copy.attach}
        icon={Paperclip}
        onClick={() => {
          setSelected(undefined);
          dialog.current?.showModal();
          void load();
        }}
      />
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="message-material-title"
      >
        <div className={styles.dialogHead}>
          <h3 id="message-material-title">
            {selected ? copy.preview : copy.attach}
          </h3>
          <IconAction
            label={copy.close}
            icon={X}
            onClick={() => dialog.current?.close()}
          />
        </div>
        {selected ? (
          <>
            <div className={styles.materialCard}>
              <BookOpen aria-hidden="true" />
              <div>
                <span>{copy[selected.input.kind]}</span>
                <strong>{selected.title}</strong>
                {previewLoading ? (
                  <p role="status">…</p>
                ) : failed ? (
                  <p role="alert">{copy.actionFailed}</p>
                ) : (
                  selected.preview && <p>{selected.preview}</p>
                )}
              </div>
            </div>
            <p>
              {selected.input.kind === "plan" ||
              selected.input.kind === "explanation"
                ? copy.privateCopy
                : copy.sharedExisting}
            </p>
            <div className={styles.dialogFoot}>
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  setSelected(undefined);
                  setFailed(false);
                }}
                disabled={previewLoading}
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                className={styles.action}
                data-primary=""
                disabled={previewLoading || failed}
                onClick={() => {
                  onChoose(selected);
                  dialog.current?.close();
                }}
              >
                {copy.share}
              </button>
            </div>
          </>
        ) : loading ? (
          <p role="status">…</p>
        ) : failed ? (
          <button
            type="button"
            className={styles.action}
            onClick={() => void load()}
          >
            {copy.retry}
          </button>
        ) : materials?.length ? (
          <ul className={styles.materialList}>
            {materials.map((item, index) => (
              <li key={index}>
                <button
                  className={styles.lineAction}
                  type="button"
                  onClick={() => void openPreview(item)}
                >
                  <BookOpen size={18} aria-hidden="true" />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{copy[item.input.kind]}</small>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{copy.emptyMaterial}</p>
        )}
      </dialog>
    </>
  );
}

function Conversation({
  thread,
  target,
  onUpdate,
  networkError,
}: {
  thread: Thread;
  target?: Target;
  onUpdate: (message?: Message, id?: string) => void;
  networkError: boolean;
}) {
  const t = useTranslations();
  const { language } = useLanguage();
  const copy = messagesCopy[language];
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState<Message>();
  const [editing, setEditing] = useState<Message>();
  const [attached, setAttached] = useState<DraftMaterial>();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");
  const [searchVisible, setSearchVisible] = useState(false);
  const [search, setSearch] = useState("");
  const [decision, setDecision] = useState<"delete" | "block" | "report">();
  const [decisionMessage, setDecisionMessage] = useState<Message>();
  const [reason, setReason] = useState("");
  const [pane, setPane] = useState<HTMLDivElement | null>(null);
  const history = useRef<HTMLDivElement>(null);
  const draftSelection = useRef<{ start: number; end: number }>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLDialogElement>(null);
  const replay = useRef<{ key: string; id: string }>(null);
  const keepEnd = useRef(true);
  const beforeSearch = useRef<number | null>(null);
  const [historyAway, setHistoryAway] = useState(false);
  const sending = useRef(false);
  const incoming =
    thread.state === "pending" && thread.direction === "incoming";
  const blocked = thread.reason === "blocked";
  const existing = Boolean(thread.id);
  const sendLabel = editing
    ? copy.save
    : !existing && thread.state === "pending"
      ? copy.request
      : t("demoMessageSend");
  const canSend =
    thread.canSend ??
    (!thread.reason &&
      thread.state !== "declined" &&
      thread.state !== "pending");
  const profile = thread.publicId ? profileHref(thread.publicId) : undefined;
  const exchange =
    thread.exchangeId ?? (target?.kind === "exchange" ? target.id : undefined);
  const messages = thread.messages;
  const needle = search.trim().toLocaleLowerCase(intlLocale[language]);
  const shown = needle
    ? messages.filter(
        (entry) =>
          !entry.deleted &&
          [entry.body, entry.material?.title]
            .join(" ")
            .toLocaleLowerCase(intlLocale[language])
            .includes(needle),
      )
    : messages;
  const last = messages.at(-1)?.id;
  const pinned = [...messages]
    .reverse()
    .find((entry) => entry.pinned && !entry.deleted);

  useLayoutEffect(() => {
    const scroller = history.current;
    if (!scroller) return;
    if (needle) {
      scroller.scrollTop = 0;
    } else if (keepEnd.current) {
      scroller.scrollTop = scroller.scrollHeight;
    } else if (beforeSearch.current !== null) {
      scroller.scrollTop = beforeSearch.current;
    }
    if (!needle) beforeSearch.current = null;
  }, [last, needle]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const scroller = history.current;
    if (!pane || !scroller) return;
    const adjust = () => {
      if (!viewport) return;
      pane.style.setProperty("--message-viewport", `${viewport.height}px`);
    };
    const resize = new ResizeObserver(() => {
      if (keepEnd.current && beforeSearch.current === null)
        scroller.scrollTop = scroller.scrollHeight;
    });
    adjust();
    resize.observe(scroller);
    viewport?.addEventListener("resize", adjust);
    window.addEventListener("resize", adjust);
    return () => {
      resize.disconnect();
      viewport?.removeEventListener("resize", adjust);
      window.removeEventListener("resize", adjust);
    };
  }, [pane]);

  function closeDecision() {
    confirm.current?.close();
    setDecision(undefined);
    setDecisionMessage(undefined);
    setReason("");
  }

  function decide(action: "delete" | "block" | "report", message?: Message) {
    setDecision(action);
    setDecisionMessage(message);
    setReason("");
    confirm.current?.showModal();
  }

  async function mutate(
    action:
      | Omit<DemoThreadMutation, "threadId">
      | {
          action: DemoThreadMutation["action"];
          messageId?: string;
          body?: string;
          reason?: string;
        },
  ) {
    if (!thread.id || sending.current) return false;
    sending.current = true;
    setPending(true);
    setFailure("");
    setFeedback("");
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ threadId: thread.id, ...action }),
      });
      if (!res.ok) throw new Error();
      if (action.action === "report") setFeedback(copy.reportDone);
      onUpdate();
      return true;
    } catch {
      setFailure(copy.actionFailed);
      return false;
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (sending.current || !canSend || !(body || attached)) return;
    if (editing) {
      if (await mutate({ action: "edit", messageId: editing.id, body })) {
        setEditing(undefined);
        setDraft("");
      }
      return;
    }
    const destination = thread.id
      ? { threadId: thread.id }
      : target?.kind === "partner"
        ? { partner: target.id }
        : { exchangeId: exchange };
    const message = {
      ...destination,
      body,
      replyTo: reply?.id,
      material: attached?.input,
    };
    const key = JSON.stringify(message);
    if (replay.current?.key !== key)
      replay.current = { key, id: crypto.randomUUID() };
    sending.current = true;
    setPending(true);
    setFailure("");
    setFeedback("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ ...message, id: replay.current.id }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        message?: Message;
        threadId?: string;
      };
      setDraft("");
      setReply(undefined);
      setAttached(undefined);
      replay.current = null;
      keepEnd.current = true;
      setHistoryAway(false);
      onUpdate(data.message, data.threadId);
    } catch {
      setFailure(t("demoMessageSendError"));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  async function copyText(message: Message) {
    try {
      await navigator.clipboard.writeText(message.body);
      setFeedback(copy.copied);
    } catch {
      setFailure(copy.actionFailed);
    }
  }

  function selectReply(message: Message, edit = false) {
    if (edit) {
      setEditing(message);
      setDraft(message.body);
      setReply(undefined);
      setAttached(undefined);
    } else {
      if (editing) setDraft("");
      setEditing(undefined);
      setReply(message);
    }
    requestAnimationFrame(() => field.current?.focus());
  }

  function messageLink(id: string) {
    const node = document.getElementById("message-" + id);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className={styles.conversation} ref={setPane}>
      <header className={styles.conversationHead}>
        <Link
          href={messagesHref}
          title={t("demoMessageBack")}
          aria-label={t("demoMessageBack")}
          className={styles.mobileBack}
          scroll={false}
        >
          <ArrowLeft size={21} aria-hidden="true" />
        </Link>
        {profile ? (
          <Link
            className={styles.avatarLink}
            title={copy.openProfile}
            aria-label={copy.openProfile + " · " + thread.partner}
            href={profile}
          >
            <ArtPortrait
              name={thread.partner}
              synthetic={thread.synthetic}
              image={thread.avatar}
              size="sm"
            />
          </Link>
        ) : (
          <ArtPortrait
            name={thread.partner}
            synthetic={thread.synthetic}
            image={thread.avatar}
            size="sm"
          />
        )}
        <h2 id="messages-partner">{thread.partner}</h2>
        <IconAction
          label={copy.searchHere}
          icon={Search}
          pressed={searchVisible}
          onClick={() => {
            if (searchVisible) setSearch("");
            setSearchVisible(!searchVisible);
          }}
        />
        {existing && (
          <Actions label={copy.more}>
            {profile && (
              <Link href={profile}>
                <ExternalLink size={17} aria-hidden="true" />
                {copy.openProfile}
              </Link>
            )}
            {profile && canSend && (
              <Link href={profile}>
                <ArrowRight size={17} aria-hidden="true" />
                {copy.offer}
              </Link>
            )}
            {exchange && (
              <Link href={exchangeHref(exchange)}>
                <CalendarDays size={17} aria-hidden="true" />
                {t("demoMessageOpenExchange")}
              </Link>
            )}
            <button
              type="button"
              onClick={() =>
                void mutate({ action: thread.muted ? "unmute" : "mute" })
              }
            >
              {thread.muted ? (
                <Bell size={17} aria-hidden="true" />
              ) : (
                <BellOff size={17} aria-hidden="true" />
              )}
              {thread.muted ? copy.unmute : copy.mute}
            </button>
            <button
              type="button"
              onClick={() =>
                blocked ? void mutate({ action: "unblock" }) : decide("block")
              }
            >
              <Shield size={17} aria-hidden="true" />
              {blocked ? copy.unblock : copy.block}
            </button>
            <button type="button" onClick={() => decide("report")}>
              <Flag size={17} aria-hidden="true" />
              {copy.report}
            </button>
          </Actions>
        )}
      </header>
      {searchVisible && (
        <label className={styles.searchInside}>
          <span className={styles.sr}>{copy.searchHere}</span>
          <input
            aria-label={copy.searchHere}
            type="search"
            value={search}
            onChange={(event) => {
              const next = event.target.value;
              if (!needle && next.trim() && history.current)
                beforeSearch.current = history.current.scrollTop;
              setSearch(next);
            }}
            placeholder={copy.searchHere}
          />
        </label>
      )}
      {thread.nextLesson && (
        <Link className={styles.lesson} href={thread.nextLesson.href}>
          <CalendarDays size={18} aria-hidden="true" />
          <span>{thread.nextLesson.skill}</span>
          <time dateTime={thread.nextLesson.scheduledAt}>
            {formatKazakhstanTime(
              new Date(thread.nextLesson.scheduledAt),
              language,
            )}
          </time>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      )}
      {pinned && !search && (
        <button
          type="button"
          className={styles.pinned}
          onClick={() => messageLink(pinned.id)}
        >
          <Pin size={16} aria-hidden="true" />
          <span className={styles.sr}>{copy.pinned}</span>
          <span>{pinned.body || pinned.material?.title}</span>
        </button>
      )}
      <div
        ref={history}
        className={styles.scrollHistory}
        onScroll={(event) => {
          if (needle) return;
          const node = event.currentTarget;
          const atEnd =
            node.scrollHeight - node.clientHeight - node.scrollTop < 48;
          keepEnd.current = atEnd;
          setHistoryAway(!atEnd);
        }}
      >
        {shown.length > 0 ? (
          <ol
            className={styles.history}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label={t("demoMessageHistory")}
          >
            {shown.map((message, index) => {
              const day = dateLabel(message.sentAt, language);
              const before = shown[index - 1];
              const parent = messages.find(
                (entry) => entry.id === message.replyTo,
              );
              return (
                <li key={message.id} className={styles.entry}>
                  {(!before || dateLabel(before.sentAt, language) !== day) && (
                    <div className={styles.day}>
                      <time dateTime={message.sentAt}>{day}</time>
                    </div>
                  )}
                  <article
                    id={"message-" + message.id}
                    tabIndex={-1}
                    className={styles.message}
                    data-mine={message.mine || undefined}
                  >
                    <div className={styles.bubble}>
                      {parent && (
                        <button
                          type="button"
                          className={styles.parent}
                          onClick={() => messageLink(parent.id)}
                        >
                          <Reply size={16} aria-hidden="true" />
                          <span>
                            <strong>
                              {parent.mine
                                ? t("demoMessageYou")
                                : thread.partner}
                            </strong>
                            <small>
                              {parent.deleted
                                ? copy.deleted
                                : parent.body || parent.material?.title}
                            </small>
                          </span>
                        </button>
                      )}
                      {message.deleted ? (
                        <p className={styles.deleted}>{copy.deleted}</p>
                      ) : (
                        <>
                          {message.body && (
                            <p className={styles.body}>
                              <MessageText value={message.body} />
                            </p>
                          )}
                          {message.material && (
                            <div className={styles.materialCard}>
                              <BookOpen size={20} aria-hidden="true" />
                              <div>
                                <span>{copy[message.material.kind]}</span>
                                <strong>{message.material.title}</strong>
                                {message.material.text && (
                                  <details className={styles.sharedText}>
                                    <summary>{copy.preview}</summary>
                                    <p>{message.material.text}</p>
                                  </details>
                                )}
                                {message.material.href &&
                                  (message.material.href.startsWith(
                                    "/demo?",
                                  ) ? (
                                    <Link href={message.material.href}>
                                      {message.material.kind === "board"
                                        ? copy.openBoard
                                        : copy.openLesson}
                                      <ArrowRight
                                        size={16}
                                        aria-hidden="true"
                                      />
                                    </Link>
                                  ) : (
                                    /^https:\/\//i.test(
                                      message.material.href,
                                    ) && (
                                      <a
                                        href={message.material.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        {copy.resource}
                                        <ExternalLink
                                          size={16}
                                          aria-hidden="true"
                                        />
                                      </a>
                                    )
                                  ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                      <div className={styles.metadata}>
                        {message.editedAt && !message.deleted && (
                          <span>{copy.edited}</span>
                        )}
                        <time
                          dateTime={message.sentAt}
                          title={formatKazakhstanTime(
                            new Date(message.sentAt),
                            language,
                          )}
                        >
                          {clockLabel(message.sentAt, language)}
                        </time>
                        {message.mine && !message.deleted && (
                          <span
                            role="img"
                            aria-label={t(
                              message.readAt
                                ? "demoMessageRead"
                                : "demoMessageSent",
                            )}
                          >
                            {message.readAt ? (
                              <CheckCheck size={16} aria-hidden="true" />
                            ) : (
                              <Check size={16} aria-hidden="true" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                    {!message.deleted && !thread.reason && (
                      <Actions label={copy.details}>
                        {canSend && (
                          <button
                            type="button"
                            onClick={() => selectReply(message)}
                          >
                            <Reply size={17} aria-hidden="true" />
                            {copy.reply}
                          </button>
                        )}
                        {message.body && (
                          <button
                            type="button"
                            onClick={() => void copyText(message)}
                          >
                            <Clipboard size={17} aria-hidden="true" />
                            {copy.copy}
                          </button>
                        )}
                        {existing &&
                          thread.state !== "pending" &&
                          thread.state !== "declined" && (
                            <button
                              type="button"
                              onClick={() =>
                                void mutate({
                                  action: message.pinned ? "unpin" : "pin",
                                  messageId: message.id,
                                })
                              }
                            >
                              <Pin size={17} aria-hidden="true" />
                              {message.pinned ? copy.unpin : copy.pin}
                            </button>
                          )}
                        {message.mine && canSend && message.body && (
                          <button
                            type="button"
                            onClick={() => selectReply(message, true)}
                          >
                            <Pencil size={17} aria-hidden="true" />
                            {copy.edit}
                          </button>
                        )}
                        {message.mine && existing && (
                          <button
                            type="button"
                            onClick={() => decide("delete", message)}
                          >
                            <Trash2 size={17} aria-hidden="true" />
                            {copy.remove}
                          </button>
                        )}
                      </Actions>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className={styles.historyEmpty}>
            {!existing && !needle ? (
              <ArtPortrait
                name={thread.partner}
                image={thread.avatar}
                synthetic={thread.synthetic}
                size="lg"
              />
            ) : (
              <MessageCircle size={29} aria-hidden="true" />
            )}
            <strong>
              {needle
                ? copy.noSearchResults
                : existing
                  ? t("demoMessageThreadEmpty")
                  : copy.newTitle}
            </strong>
            {!existing && !needle && (
              <>
                <span className={styles.introName}>{thread.partner}</span>
                {thread.teaches?.length ? (
                  <div className={styles.introSkills}>
                    {thread.teaches.map((skill) => (
                      <SkillChip key={skill} skill={skill} />
                    ))}
                  </div>
                ) : null}
                {canSend && (
                  <>
                    <p>{copy.newHint}</p>
                    <div className={styles.icebreakers}>
                      {[copy.introLearning, copy.introSwap].map(
                        (suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            className={styles.action}
                            onClick={() => {
                              setDraft((previous) =>
                                [previous.trim(), suggestion]
                                  .filter(Boolean)
                                  .join("\n")
                                  .slice(0, 800),
                              );
                              field.current?.focus();
                            }}
                          >
                            {suggestion}
                          </button>
                        ),
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {historyAway && !needle && (
        <div className={styles.historyActions}>
          <button
            type="button"
            className={styles.action}
            onClick={() => {
              const scroller = history.current;
              if (!scroller) return;
              scroller.scrollTop = scroller.scrollHeight;
              keepEnd.current = true;
              setHistoryAway(false);
            }}
          >
            <ArrowDown size={16} aria-hidden="true" />
            {copy.latest}
          </button>
        </div>
      )}
      {(failure || feedback || networkError) && (
        <p
          className={styles.status}
          role={failure || networkError ? "alert" : "status"}
        >
          {failure || feedback || t("demoMessageLoadError")}
        </p>
      )}
      {thread.reason && (
        <div className={styles.request}>
          <p>{blocked ? copy.blocked : copy.restricted}</p>
          {blocked && (
            <button
              type="button"
              className={styles.action}
              onClick={() => void mutate({ action: "unblock" })}
            >
              {copy.unblock}
            </button>
          )}
        </div>
      )}
      {existing && !thread.reason && thread.state === "pending" && (
        <div className={styles.request}>
          <p>{incoming ? copy.incoming : copy.outgoing}</p>
          {incoming && (
            <>
              <button
                type="button"
                className={styles.action}
                onClick={() => void mutate({ action: "decline" })}
                disabled={pending}
              >
                {copy.decline}
              </button>
              <button
                type="button"
                className={styles.action}
                data-primary=""
                onClick={() => void mutate({ action: "accept" })}
                disabled={pending}
              >
                {copy.accept}
              </button>
            </>
          )}
        </div>
      )}
      {!thread.reason && thread.state === "declined" && (
        <div className={styles.request}>
          <p>{copy.declined}</p>
        </div>
      )}
      {canSend && (
        <form
          className={styles.composer}
          onSubmit={(event) => void send(event)}
          aria-busy={pending}
        >
          {(reply || editing || attached) && (
            <div className={styles.context}>
              <div>
                <span>
                  {editing ? copy.edit : reply ? copy.replying : copy.attach}
                </span>
                <strong>
                  {editing?.body ||
                    reply?.body ||
                    reply?.material?.title ||
                    attached?.title}
                </strong>
              </div>
              <IconAction
                label={copy.cancel}
                icon={X}
                onClick={() => {
                  if (editing) {
                    setEditing(undefined);
                    setDraft("");
                  } else if (reply) setReply(undefined);
                  else setAttached(undefined);
                }}
              />
            </div>
          )}
          <div className={styles.inputRow}>
            {existing && !editing && (
              <MaterialChoice dialog={picker} onChoose={setAttached} />
            )}
            <label className={styles.composeField}>
              <span className={styles.sr}>{t("demoMessageBody")}</span>
              <textarea
                ref={field}
                maxLength={800}
                value={draft}
                aria-label={t("demoMessageBody")}
                placeholder={t("demoMessageBody")}
                rows={1}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setFailure("");
                }}
                onKeyDown={(event) => {
                  if (
                    event.key !== "Enter" ||
                    event.shiftKey ||
                    event.nativeEvent.isComposing ||
                    window.matchMedia("(pointer:coarse)").matches
                  )
                    return;
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }}
              />
            </label>
            {existing && !editing && (
              <DraftCompanion
                chooseText={() => {
                  const input = field.current;
                  if (input && input.selectionEnd > input.selectionStart) {
                    draftSelection.current = {
                      start: input.selectionStart,
                      end: input.selectionEnd,
                    };
                    return draft.slice(
                      input.selectionStart,
                      input.selectionEnd,
                    );
                  }
                  draftSelection.current = null;
                  return draft;
                }}
                onChoose={(value) => {
                  const selection = draftSelection.current;
                  setDraft((current) =>
                    (selection
                      ? current.slice(0, selection.start) +
                        value +
                        current.slice(selection.end)
                      : value
                    ).slice(0, 800),
                  );
                  requestAnimationFrame(() => field.current?.focus());
                }}
              />
            )}
            <button
              className={styles.send}
              type="submit"
              disabled={pending || (!draft.trim() && !attached)}
              title={sendLabel}
              aria-label={sendLabel}
            >
              {editing ? (
                <Check size={21} aria-hidden="true" />
              ) : (
                <Send size={19} aria-hidden="true" />
              )}
            </button>
          </div>
        </form>
      )}
      <dialog
        ref={confirm}
        className={styles.dialog}
        aria-labelledby="message-confirm-title"
      >
        <div className={styles.dialogHead}>
          <h3 id="message-confirm-title">
            {decision === "delete"
              ? copy.confirmDelete
              : decision === "block"
                ? copy.blockPrompt
                : copy.report}
          </h3>
          <IconAction icon={X} label={copy.close} onClick={closeDecision} />
        </div>
        {decision === "report" && (
          <label className={styles.reason}>
            {copy.reportReason}
            <textarea
              maxLength={180}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
        )}
        {failure && <p role="alert">{failure}</p>}
        <div className={styles.dialogFoot}>
          <button
            type="button"
            className={styles.action}
            onClick={closeDecision}
          >
            {copy.cancel}
          </button>
          <button
            type="button"
            className={styles.action}
            data-primary=""
            disabled={
              pending || (decision === "report" && reason.trim().length < 5)
            }
            onClick={() => {
              if (decision)
                void mutate({
                  action: decision,
                  messageId: decisionMessage?.id,
                  reason: decision === "report" ? reason.trim() : undefined,
                }).then((ok) => {
                  if (ok) closeDecision();
                });
            }}
          >
            {decision === "delete"
              ? copy.remove
              : decision === "block"
                ? copy.block
                : copy.report}
          </button>
        </div>
      </dialog>
    </div>
  );
}

function DraftCompanion({
  chooseText,
  onChoose,
}: {
  chooseText: () => string;
  onChoose: (value: string) => void;
}) {
  const { language } = useLanguage();
  const copy = messagesCopy[language];
  const [text, setText] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  async function request(action: CompanionDraftAction) {
    if (loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch("/api/demo/companion", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ action, text: text.trim(), locale: language }),
      });
      if (!res.ok) throw new Error();
      const result = (await res.json()) as CompanionDraftSuggestion;
      if (result.mode !== "local" || !result.suggestion) throw new Error();
      setSuggestion(result.suggestion);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={styles.icon}
        title={copy.assistance}
        aria-label={copy.assistance}
        onClick={() => {
          setText(chooseText());
          setSuggestion("");
          setFailed(false);
          dialog.current?.showModal();
        }}
      >
        <Image src="/pearl/koi-a.svg" alt="" width={22} height={22} />
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="message-assistant-title"
      >
        <div className={styles.dialogHead}>
          <h3 id="message-assistant-title">SkillSwap Companion</h3>
          <IconAction
            icon={X}
            label={copy.close}
            onClick={() => dialog.current?.close()}
          />
        </div>
        <p>{copy.assistanceText}</p>
        <label className={styles.reason}>
          {copy.assistanceSelection}
          <textarea
            maxLength={800}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setSuggestion("");
            }}
          />
        </label>
        <div className={styles.dialogFoot}>
          <button
            type="button"
            className={styles.action}
            disabled={loading || text.trim().length < 2}
            onClick={() => void request("polish")}
          >
            {copy.assistanceImprove}
          </button>
          <button
            type="button"
            className={styles.action}
            disabled={loading}
            onClick={() => void request("questions")}
          >
            {copy.assistanceQuestions}
          </button>
        </div>
        {loading && <p role="status">…</p>}
        {failed && <p role="alert">{copy.assistanceUnavailable}</p>}
        {suggestion && (
          <>
            <div className={styles.draftSuggestion}>
              <span>{copy.assistanceDemo}</span>
              <p>{suggestion}</p>
            </div>
            <div className={styles.dialogFoot}>
              <button
                type="button"
                className={styles.action}
                data-primary=""
                onClick={() => {
                  onChoose(suggestion);
                  dialog.current?.close();
                }}
              >
                {copy.assistanceUse}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
