"use client";

import Link from "next/link";
import {
  Bell,
  CalendarClock,
  CheckCheck,
  Coins,
  Handshake,
  MessageCircle,
  Shield,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/src/i18n/provider";
import { intlLocale } from "@/src/i18n/config";
import { formatKazakhstanTime } from "@/src/domain/time";
import { medalIds, type MedalId } from "@/src/contracts/demo-achievements";
import {
  type NoticeSettings,
  noticeDefaults,
} from "@/src/contracts/demo-notice-settings";
import { ArtPortrait } from "./demo-art";
import { DemoMedal } from "./demo-medal";
import { SettingsSwitch } from "./demo-settings-switch";
import { medalsCopy } from "./demo-rewards";
import { exchangeHref } from "./demo-exchange-fields";
import styles from "./demo-activity.module.css";
import workspace from "./demo-workspace.module.css";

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

const labels = {
  en: {
    all: "All",
    unread: "Unread",
    settings: "Notification settings",
    history: "Full history",
    reminder: "Lesson reminder",
    achievement: "Medallion earned",
    close: "Close notification",
    lead: "Remind me before a lesson",
    mins: "min",
    quiet: "Quiet hours",
    from: "From",
    to: "To",
    save: "Save preferences",
    saved: "Preferences saved",
    error: "Could not change notification preferences.",
    scope: "Reminders appear while SkillSwap is open.",
    categories: [
      "Messages",
      "Exchange offers",
      "Lesson reminders",
      "SkillCoin activity",
      "Medallions",
      "Partner recommendations",
    ],
    nothing: "You’re caught up",
    today: "Today",
    mark: "Mark as read",
  },
  ru: {
    all: "Все",
    unread: "Непрочитанные",
    settings: "Настройки уведомлений",
    history: "Вся история",
    reminder: "Напоминание о занятии",
    achievement: "Получен медальон",
    close: "Закрыть уведомление",
    lead: "Напоминать до занятия",
    mins: "мин",
    quiet: "Тихие часы",
    from: "С",
    to: "До",
    save: "Сохранить настройки",
    saved: "Настройки сохранены",
    error: "Не удалось изменить настройки уведомлений.",
    scope: "Напоминания появляются, пока SkillSwap открыт.",
    categories: [
      "Сообщения",
      "Предложения обмена",
      "Напоминания о занятиях",
      "Операции SkillCoins",
      "Медальоны",
      "Рекомендации партнёров",
    ],
    nothing: "Новых уведомлений нет",
    today: "Сегодня",
    mark: "Отметить прочитанным",
  },
  kk: {
    all: "Барлығы",
    unread: "Оқылмаған",
    settings: "Хабарландыру баптаулары",
    history: "Толық тарих",
    reminder: "Сабақ еске салуы",
    achievement: "Медальон алынды",
    close: "Хабарландыруды жабу",
    lead: "Сабақ алдында еске салу",
    mins: "мин",
    quiet: "Тыныш сағаттар",
    from: "Басталуы",
    to: "Аяқталуы",
    save: "Баптауларды сақтау",
    saved: "Баптаулар сақталды",
    error: "Хабарландыру баптауларын өзгерту мүмкін болмады.",
    scope: "SkillSwap ашық кезде еске салады.",
    categories: [
      "Хабарлар",
      "Алмасу ұсыныстары",
      "Сабақ еске салулары",
      "SkillCoin әрекеттері",
      "Медальондар",
      "Серіктес ұсыныстары",
    ],
    nothing: "Жаңа ескерту жоқ",
    today: "Бүгін",
    mark: "Оқылды деп белгілеу",
  },
} as const;

type Notice = {
  id: string;
  kind: keyof typeof notificationLabels | "reminder" | "achievement";
  exchangeId: string | null;
  threadId: string | null;
  reference: string | null;
  partner: string | null;
  synthetic?: boolean;
  avatar?: string;
  excerpt?: string;
  createdAt: string;
  readAt: string | null;
  lesson?: { id: string; startsAt: string; skill: string };
};
type Inbox = {
  notifications: Notice[];
  unread: number;
  settings?: NoticeSettings;
};
const url = "/api/demo/notifications";

function destination(n: Notice) {
  if (n.kind === "wallet") return "/demo?view=wallet";
  if (n.kind === "achievement") return "/demo?view=rewards";
  if (n.threadId)
    return (
      "/demo?" + new URLSearchParams({ view: "messages", thread: n.threadId })
    );
  if (n.exchangeId) {
    if (n.lesson)
      return (
        "/demo?" +
        new URLSearchParams({
          view: "room",
          exchange: n.exchangeId,
          lesson: n.lesson.id,
          tab: "plan",
        })
      );
    if (n.kind === "message")
      return (
        "/demo?" +
        new URLSearchParams({ view: "messages", exchange: n.exchangeId })
      );
    return exchangeHref(n.exchangeId);
  }
}
function medal(reference: string | null) {
  return medalIds.find((id) => id === reference);
}
function quietAt(prefs: NoticeSettings | undefined) {
  if (!prefs?.quiet) return false;
  const at = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Almaty",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return prefs.start <= prefs.end
    ? at >= prefs.start && at < prefs.end
    : at >= prefs.start || at < prefs.end;
}

export function DemoNoticeToast({
  notice,
  onDismiss,
}: {
  notice: Notice;
  onDismiss: () => void;
}) {
  const { language, translate: t } = useLanguage();
  return (
    <aside className={styles.toast} role="status">
      <NoticeArt notice={notice} />
      <div>
        <strong>
          {notice.kind === "achievement"
            ? labels[language].achievement
            : notice.kind === "reminder"
              ? labels[language].reminder
              : notice.kind === "wallet"
                ? t("demoInboxWallet")
                : t("demoInboxOffer")}
        </strong>
        {destination(notice) && (
          <Link href={destination(notice)!} onClick={onDismiss}>
            {labels[language].history}
          </Link>
        )}
      </div>
      <button
        type="button"
        className={styles.icon}
        aria-label={labels[language].close}
        onClick={onDismiss}
      >
        <X size={18} />
      </button>
    </aside>
  );
}

export function DemoNotifications({
  compact = false,
  onRead,
  watch = false,
}: {
  compact?: boolean;
  onRead?: (n: number) => void;
  watch?: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const copy = labels[language];
  const date = new Intl.DateTimeFormat(intlLocale[language], {
    timeZone: "Asia/Almaty",
    dateStyle: "long",
  });
  const time = new Intl.DateTimeFormat(intlLocale[language], {
    timeZone: "Asia/Almaty",
    timeStyle: "short",
  });
  const [box, setBox] = useState<Inbox>();
  const [only, setOnly] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const epoch = useRef(0);
  const seen = useRef<Set<string>>(null);
  const [toast, setToast] = useState<Notice>();
  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    async function load() {
      if (reading || document.hidden) return;
      const now = epoch.current;
      reading = true;
      try {
        const res = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const data: Inbox = await res.json();
        if (!controller.signal.aborted && now === epoch.current) {
          setError(false);
          setBox(data);
          onRead?.(data.unread);
          if (watch) {
            const current = new Set(data.notifications.map((n) => n.id));
            if (seen.current && !quietAt(data.settings)) {
              const next = data.notifications.find(
                (n) =>
                  !n.readAt &&
                  !seen.current?.has(n.id) &&
                  ["achievement", "reminder", "wallet", "offer"].includes(
                    n.kind,
                  ),
              );
              if (next) setToast(next);
            }
            seen.current = current;
          }
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        reading = false;
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), watch ? 4500 : 2800);
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [onRead, attempt, watch]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(undefined), 6500);
    return () => window.clearTimeout(id);
  }, [toast]);

  async function mark(value: { id: string } | { all: true }) {
    const now = ++epoch.current;
    try {
      const res = await fetch(url, {
        method: "PATCH",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value),
      });
      if (!res.ok) throw Error();
      const data: Inbox = await res.json();
      if (epoch.current === now) {
        setBox(data);
        onRead?.(data.unread);
      }
    } catch {
      setError(true);
    }
  }
  if (watch)
    return toast ? (
      <DemoNoticeToast notice={toast} onDismiss={() => setToast(undefined)} />
    ) : null;
  const shown = box?.notifications
    .filter((row) => !only || !row.readAt)
    .slice(0, compact ? 8 : 100);
  return (
    <section
      className={compact ? styles.compact : styles.activity}
      aria-label={t("demoInboxTitle")}
    >
      <header>
        {compact ? (
          <h2>{t("demoInboxTitle")}</h2>
        ) : (
          <h1>{t("demoInboxTitle")}</h1>
        )}
        {Boolean(box?.unread) && (
          <button
            type="button"
            className={styles.icon}
            title={t("demoInboxMarkAll")}
            aria-label={t("demoInboxMarkAll")}
            onClick={() => void mark({ all: true })}
          >
            <CheckCheck size={20} />
          </button>
        )}
      </header>
      <div className={styles.filters}>
        <button
          type="button"
          aria-pressed={!only}
          onClick={() => setOnly(false)}
        >
          {copy.all}
        </button>
        <button type="button" aria-pressed={only} onClick={() => setOnly(true)}>
          {copy.unread}
          {box?.unread ? ` · ${box.unread}` : ""}
        </button>
      </div>
      {!box && !error && <p role="status">{t("loading")}</p>}
      {error && (
        <p role="alert">
          {t("demoInboxLoadError")}{" "}
          <button type="button" onClick={() => retry((n) => n + 1)}>
            {t("prototypeRetry")}
          </button>
        </p>
      )}
      {shown?.length === 0 && (
        <div className={styles.empty}>
          <Bell size={25} aria-hidden />
          <p>{copy.nothing}</p>
        </div>
      )}
      <ul className={styles.notices}>
        {shown?.map((n, index) => {
          const when = date.format(new Date(n.createdAt));
          const newDay =
            index === 0 ||
            date.format(new Date(shown[index - 1].createdAt)) !== when;
          const title =
            n.kind === "reminder"
              ? copy.reminder
              : n.kind === "achievement"
                ? copy.achievement
                : t(notificationLabels[n.kind]);
          const href = destination(n);
          const award = medal(n.reference);
          const detail = n.lesson
            ? `${n.lesson.skill} · ${formatKazakhstanTime(new Date(n.lesson.startsAt), language)}`
            : award
              ? medalsCopy[language].names[medalIds.indexOf(award)]
              : n.excerpt || n.partner;
          const row = (
            <>
              <NoticeArt notice={n} />
              <span className={styles.noticeText}>
                <strong>{title}</strong>
                {detail && (
                  <span className={styles.noticeDetail}>{detail}</span>
                )}
              </span>
              <time dateTime={n.createdAt}>
                {time.format(new Date(n.createdAt))}
              </time>
            </>
          );
          return (
            <li key={n.id}>
              {newDay && (
                <h3>{when === date.format(new Date()) ? copy.today : when}</h3>
              )}
              <article data-unread={!n.readAt}>
                {href ? (
                  <Link
                    className={styles.noticeRow}
                    aria-label={
                      n.kind === "message" || n.kind === "message_request"
                        ? t("demoInboxOpenMessage")
                        : undefined
                    }
                    title={detail ? `${title} · ${detail}` : title}
                    href={href}
                    onClick={() => {
                      if (!n.readAt) void mark({ id: n.id });
                    }}
                  >
                    {row}
                  </Link>
                ) : (
                  <div className={styles.noticeRow}>{row}</div>
                )}
                {!n.readAt && (
                  <button
                    type="button"
                    className={styles.dot}
                    aria-label={copy.mark}
                    title={copy.mark}
                    onClick={() => void mark({ id: n.id })}
                  />
                )}
              </article>
            </li>
          );
        })}
      </ul>
      <footer>
        {compact && <Link href="/demo?view=notifications">{copy.history}</Link>}
        <Link href="/demo?view=settings&section=notifications">
          {copy.settings}
        </Link>
      </footer>
    </section>
  );
}
function NoticeArt({ notice: n }: { notice: Notice }) {
  const award: MedalId | undefined = medal(n.reference);
  if (award) return <DemoMedal id={award} size={38} />;
  if (
    n.partner &&
    ["message", "message_request", "offer", "session", "accepted"].includes(
      n.kind,
    )
  )
    return (
      <ArtPortrait
        name={n.partner}
        synthetic={Boolean(n.synthetic)}
        image={n.avatar}
        size="sm"
      />
    );
  const Icon =
    n.kind === "reminder" || n.kind === "session"
      ? CalendarClock
      : n.kind === "wallet"
        ? Coins
        : n.kind === "dispute" || n.kind === "resolved"
          ? Shield
          : n.kind === "message" || n.kind === "message_request"
            ? MessageCircle
            : Handshake;
  return (
    <span className={styles.picture}>
      <Icon size={18} aria-hidden />
    </span>
  );
}

const categories = [
  "messages",
  "offers",
  "reminders",
  "wallet",
  "achievements",
] as const;
export function DemoNoticePreferences() {
  const { language, translate: t } = useLanguage();
  const copy = labels[language];
  const [data, setData] = useState<NoticeSettings>();
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch("/api/demo/notification-preferences", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw Error();
        const stored: NoticeSettings = await response.json();
        if (!controller.signal.aborted) setData(stored);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void read();
    return () => controller.abort();
  }, [attempt]);
  function update<Key extends keyof NoticeSettings>(
    key: Key,
    value: NoticeSettings[Key],
  ) {
    setSaved(false);
    setData((previous) => ({ ...(previous ?? noticeDefaults), [key]: value }));
  }
  async function save() {
    if (!data || busy) return;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/demo/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw Error();
      setData(await res.json());
      setSaved(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.preferences} id="notification-preferences">
      <h2>{copy.settings}</h2>
      {!data && !error && <p role="status">{t("loading")}</p>}
      {error && (
        <p role="alert">
          {copy.error}{" "}
          {!data && (
            <button
              type="button"
              onClick={() => {
                setError(false);
                retry((n) => n + 1);
              }}
            >
              {t("prototypeRetry")}
            </button>
          )}
        </p>
      )}
      {data && (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={busy}>
            {categories.map((key, index) => (
              <SettingsSwitch
                key={key}
                label={copy.categories[index]}
                checked={data[key]}
                onChange={(checked) => update(key, checked)}
              />
            ))}
            {data.reminders && (
              <label className={styles.field}>
                {copy.lead}
                <select
                  value={data.lead}
                  onChange={(e) =>
                    update(
                      "lead",
                      Number(e.target.value) as NoticeSettings["lead"],
                    )
                  }
                >
                  {[15, 30, 60].map((n) => (
                    <option key={n} value={n}>
                      {n} {copy.mins}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className={styles.hint}>{copy.scope}</p>
            <SettingsSwitch
              label={copy.quiet}
              checked={data.quiet}
              onChange={(quiet) => update("quiet", quiet)}
            />
            {data.quiet && (
              <div className={styles.timeFields}>
                <label className={styles.field}>
                  {copy.from}
                  <input
                    type="time"
                    value={data.start}
                    required
                    onChange={(e) => update("start", e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  {copy.to}
                  <input
                    type="time"
                    value={data.end}
                    required
                    onChange={(e) => update("end", e.target.value)}
                  />
                </label>
              </div>
            )}
          </fieldset>
          <div className={styles.actions}>
            <button type="submit" className={workspace.primary} disabled={busy}>
              {copy.save}
            </button>
            {saved && <p role="status">{copy.saved}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
