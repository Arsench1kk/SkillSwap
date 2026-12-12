"use client";

import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MessageCircle,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  exchangeRules,
  type DemoExchange,
} from "@/src/contracts/demo-exchanges";
import { toKazakhstanDateInput } from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { ArtPortrait, SkillIcon } from "./demo-art";
import { presentedLessonTitle } from "./demo-lesson-title";
import { formatOfferTime, offerCalendarLabels } from "./demo-offer-calendar";
import {
  sessionCalendarCopy,
  type SessionCalendarLabels,
} from "./demo-session-calendar-copy";
import {
  almatySlot,
  calendarDay,
  dateAt,
  dayAt,
  monthOf,
  periodLabel,
  shiftMonth,
  weekOf,
} from "./demo-session-calendar-dates";
import styles from "./demo-session-calendar.module.css";
import workspace from "./demo-workspace.module.css";

type DemoLesson = DemoExchange["lessons"][number];
type SessionResult = { exchanges: DemoExchange[] } | { failed: true };
type CalendarView = "agenda" | "day" | "week" | "month";
type CalendarSlot = ReturnType<typeof almatySlot> & {
  exchange: DemoExchange;
  lesson: DemoLesson;
};
type Scope = "upcoming" | "past";
const modes = ["agenda", "day", "week", "month"] as const;
const breakpoint = "(width < 768px)";
const navigation = {
  day: ["previousDay", "nextDay"],
  week: ["previousWeek", "nextWeek"],
  month: ["previousMonth", "nextMonth"],
} as const;

export const demoSessionStatusLabel = {
  scheduled: "demoSessionScheduled",
  started: "demoSessionStarted",
  awaiting: "demoSessionAwaiting",
  confirmed: "demoSessionConfirmed",
  cancelled: "demoSessionCancelled",
} as const;

function isPast(exchange: DemoExchange, lesson: DemoLesson) {
  return (
    lesson.status === "confirmed" ||
    lesson.status === "cancelled" ||
    exchange.status === "resolved" ||
    exchange.status === "completed" ||
    exchange.status === "cancelled"
  );
}

export function demoSessionStatusKey(
  exchange: DemoExchange,
  lesson: DemoLesson,
) {
  if (lesson.status === "confirmed" || lesson.status === "cancelled")
    return demoSessionStatusLabel[lesson.status];
  if (exchange.status === "disputed") return "demoSessionOnHold";
  if (isPast(exchange, lesson)) return "demoSessionClosed";
  return demoSessionStatusLabel[lesson.status];
}

export function demoSessionExchangeHref(exchangeId: string) {
  return `/demo?view=exchanges&id=${encodeURIComponent(exchangeId)}`;
}

export function demoSessionRoomHref(exchangeId: string, lessonId: string) {
  return `/demo?view=room&exchange=${encodeURIComponent(exchangeId)}&lesson=${encodeURIComponent(lessonId)}`;
}

function useNarrowCalendar() {
  return useSyncExternalStore(
    function subscribe(callback) {
      const match = window.matchMedia(breakpoint);
      match.addEventListener("change", callback);
      return () => match.removeEventListener("change", callback);
    },
    () => window.matchMedia(breakpoint).matches,
    () => false,
  );
}

function filterAppointments(
  result: SessionResult | null,
  scope: Scope,
): CalendarSlot[] {
  if (!result || !("exchanges" in result)) return [];
  return result.exchanges
    .filter(({ status }) =>
      [
        "scheduled",
        "in_progress",
        "disputed",
        "completed",
        "cancelled",
        "resolved",
      ].includes(status),
    )
    .flatMap((exchange) =>
      exchange.lessons
        .filter((lesson) => isPast(exchange, lesson) === (scope === "past"))
        .map((lesson) => ({
          exchange,
          lesson,
          ...almatySlot(lesson.startsAt),
        })),
    )
    .sort(
      (a, b) =>
        (scope === "past" ? -1 : 1) *
        (Date.parse(a.lesson.startsAt) - Date.parse(b.lesson.startsAt)),
    );
}

function groupByDay(sessions: CalendarSlot[]) {
  const grouped = new Map<string, CalendarSlot[]>();
  for (const session of sessions) {
    const day = grouped.get(session.day) ?? [];
    day.push(session);
    grouped.set(session.day, day);
  }
  return grouped;
}

function LessonStatus({ session }: { session: CalendarSlot }) {
  const t = useTranslations();
  const { exchange, lesson } = session;
  const status = demoSessionStatusKey(exchange, lesson);
  return (
    <span className={styles.status} data-status={status}>
      {t(status)}
    </span>
  );
}

function AppointmentRow({
  session,
  inspect,
  next,
}: {
  session: CalendarSlot;
  next: boolean;
  inspect: (session: CalendarSlot, trigger: HTMLButtonElement) => void;
}) {
  const { language, translate: t } = useLanguage();
  const { exchange, lesson } = session;
  const skill = presentedLessonTitle(lesson.skill);
  const past = isPast(exchange, lesson);
  const roomLabel = t(past ? "demoSessionViewSession" : "demoSessionOpenRoom");

  return (
    <li className={styles.appointment} data-next={next || undefined}>
      <div className={styles.when}>
        <time dateTime={lesson.startsAt}>{session.time}</time>
        <span>
          {sessionCalendarCopy[language].duration.replace(
            "{minutes}",
            String(exchangeRules.minutes),
          )}
        </span>
      </div>
      <button
        type="button"
        className={styles.appointmentDetail}
        aria-haspopup="dialog"
        onClick={(event) => inspect(session, event.currentTarget)}
      >
        <ArtPortrait
          name={exchange.partner}
          synthetic={exchange.partnerSynthetic}
          image={exchange.partnerAvatar}
          size="sm"
        />
        <span className={styles.lessonCopy}>
          <strong>
            <SkillIcon skill={skill} />
            {skill}
          </strong>
          <span>
            {exchange.partner} ·{" "}
            {t(
              lesson.role === "teach"
                ? "demoSessionYouTeach"
                : "demoSessionYouLearn",
            )}
          </span>
          {next && (
            <small className={styles.nextLabel}>
              {sessionCalendarCopy[language].nextLesson}
            </small>
          )}
        </span>
      </button>
      <LessonStatus session={session} />
      <Link
        className={styles.iconButton}
        href={demoSessionRoomHref(exchange.id, lesson.id)}
        aria-label={`${roomLabel} · ${skill}`}
        title={roomLabel}
      >
        <ArrowUpRight size={20} aria-hidden />
      </Link>
    </li>
  );
}

function WeekTimeline({
  week,
  grouped,
  selectedDay,
  selectDay,
  inspect,
}: {
  week: Date[];
  grouped: Map<string, CalendarSlot[]>;
  selectedDay: string;
  selectDay: (date: string) => void;
  inspect: (session: CalendarSlot, trigger: HTMLButtonElement) => void;
}) {
  const { language } = useLanguage();
  const labels = offerCalendarLabels(language);
  const slots = week.flatMap((date) => grouped.get(calendarDay(date)) ?? []);
  const firstHour = slots.length
    ? Math.max(
        0,
        Math.min(
          18,
          Math.floor(Math.min(...slots.map(({ minute }) => minute)) / 60) - 1,
        ),
      )
    : 9;
  const lastHour = Math.min(
    23,
    Math.max(
      firstHour + 5,
      ...slots.map(({ minute }) =>
        Math.ceil((minute + exchangeRules.minutes) / 60),
      ),
    ),
  );
  const hourMarkers = Array.from(
    { length: lastHour - firstHour + 1 },
    (_, index) => firstHour + index,
  );
  const fullMinutes = hourMarkers.length * 60;

  return (
    <div className={styles.timelineFrame}>
      <div
        className={styles.timeline}
        style={{ "--hours": hourMarkers.length } as CSSProperties}
      >
        <div className={styles.axisHead} aria-hidden />
        {week.map((date) => {
          const key = calendarDay(date);
          return (
            <button
              type="button"
              key={key}
              className={styles.timelineHead}
              aria-pressed={key === selectedDay}
              onClick={() => selectDay(key)}
              aria-label={labels.day(date)}
            >
              {labels.weekday(date)} <strong>{date.getUTCDate()}</strong>
            </button>
          );
        })}
        <div className={styles.axis} aria-hidden>
          {hourMarkers.map((hour) => (
            <span key={hour}>{String(hour).padStart(2, "0")}:00</span>
          ))}
        </div>
        {week.map((date) => {
          const key = calendarDay(date);
          const daySlots = grouped.get(key) ?? [];
          return (
            <div
              className={styles.timelineDay}
              key={key}
              data-selected={key === selectedDay}
            >
              {daySlots.map((session) => {
                const { lesson, exchange } = session;
                const skill = presentedLessonTitle(lesson.skill);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    aria-haspopup="dialog"
                    className={styles.block}
                    data-role={lesson.role}
                    style={{
                      top: `${((session.minute - firstHour * 60) / fullMinutes) * 100}%`,
                      height: `${(exchangeRules.minutes / fullMinutes) * 100}%`,
                    }}
                    aria-label={`${session.time} · ${skill} · ${exchange.partner}`}
                    onClick={(event) => inspect(session, event.currentTarget)}
                  >
                    <strong>
                      <SkillIcon skill={skill} />
                      {skill}
                    </strong>
                    <time dateTime={lesson.startsAt}>{session.time}</time>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function dateCount(copy: SessionCalendarLabels, count: number) {
  return copy[count === 1 ? "countOne" : "countMany"].replace(
    "{count}",
    String(count),
  );
}

export function DemoSessions({ initialScope }: { initialScope: Scope }) {
  const { language, translate: t } = useLanguage();
  const mobile = useNarrowCalendar();
  const [scope, setScope] = useState<Scope>(initialScope);
  const [view, setView] = useState<CalendarView | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [selected, setSelected] = useState<CalendarSlot | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SessionResult | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const copy = sessionCalendarCopy[language];
  const labels = offerCalendarLabels(language);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/demo/exchanges", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const resolved: { exchanges: DemoExchange[] } = await response.json();
        if (!controller.signal.aborted) setResult(resolved);
      } catch {
        if (!controller.signal.aborted) setResult({ failed: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  const sessions = filterAppointments(result, scope);
  const byDay = groupByDay(sessions);
  const now = new Date();
  const nextLesson =
    scope === "upcoming"
      ? sessions.find(
          ({ lesson }) =>
            lesson.status === "scheduled" &&
            Date.parse(lesson.startsAt) >= now.getTime(),
        )
      : undefined;
  const today = toKazakhstanDateInput(now);
  const anchor =
    day ??
    (scope === "past"
      ? sessions[0]?.day
      : sessions.find((session) => session.day >= today)?.day) ??
    today;
  const date = dayAt(anchor);
  const week = weekOf(date);
  const month = monthOf(date);
  const mode =
    view === null
      ? mobile
        ? "day"
        : "agenda"
      : mobile && view === "week"
        ? "day"
        : view;
  const rows =
    mode === "agenda"
      ? [...byDay.entries()]
      : [[anchor, byDay.get(anchor) ?? []] as const];
  const known = !!result && "exchanges" in result;

  function viewDay(next: string) {
    setDay(next);
    setView("day");
  }

  useEffect(() => {
    if (!selected || !dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    closeButton.current?.focus();
  }, [selected]);

  function inspect(session: CalendarSlot, trigger: HTMLButtonElement) {
    opener.current = trigger;
    setSelected(session);
  }

  function changePeriod(delta: number) {
    setDay(
      calendarDay(
        mode === "month"
          ? shiftMonth(date, delta)
          : dateAt(date, mode === "week" ? delta * 7 : delta),
      ),
    );
  }

  const dayButton = (item: Date, monthCell = false) => {
    const key = calendarDay(item);
    const events = byDay.get(key) ?? [];
    return (
      <button
        type="button"
        key={key}
        className={monthCell ? styles.monthDay : styles.stripDay}
        aria-label={`${labels.day(item)} · ${dateCount(copy, events.length)}`}
        aria-current={key === today ? "date" : undefined}
        aria-pressed={key === anchor}
        data-outside={monthCell && item.getUTCMonth() !== date.getUTCMonth()}
        onClick={() => viewDay(key)}
      >
        {!monthCell && <span>{labels.weekday(item)}</span>}
        <strong>{item.getUTCDate()}</strong>
        {monthCell ? (
          <span className={styles.monthLessons}>
            {events[0] && (
              <span>{presentedLessonTitle(events[0].lesson.skill)}</span>
            )}
            {events.length > 1 && <span>+{events.length - 1}</span>}
          </span>
        ) : (
          <span className={styles.dayDot} data-visible={events.length > 0} />
        )}
      </button>
    );
  };

  return (
    <section
      className={styles.calendar}
      aria-labelledby="demo-session-list-title"
    >
      <header className={styles.intro}>
        <div>
          <h1 id="demo-session-list-title">{t("demoSessionListTitle")}</h1>
          <p>{copy.subtitle}</p>
        </div>
        <p className={styles.timezone}>
          <Clock3 size={16} aria-hidden />
          {copy.timezone}
        </p>
      </header>

      <div className={styles.sheet}>
        <div className={styles.toolbar}>
          <div
            className={styles.scope}
            role="group"
            aria-label={t("demoSessionListFilter")}
          >
            {(["upcoming", "past"] as const).map((target) => (
              <button
                type="button"
                key={target}
                aria-pressed={target === scope}
                onClick={() => {
                  setScope(target);
                  setDay(null);
                }}
              >
                {t(
                  target === "upcoming"
                    ? "demoSessionUpcoming"
                    : "demoSessionPast",
                )}
              </button>
            ))}
          </div>
          <div className={styles.views} role="group" aria-label={copy.views}>
            {modes.map((target) => (
              <button
                type="button"
                key={target}
                data-view={target}
                aria-pressed={target === mode}
                onClick={() => setView(target)}
              >
                {copy[target]}
              </button>
            ))}
          </div>
        </div>

        {result === null && (
          <p className={styles.empty} role="status">
            {t("demoSessionListLoading")}
          </p>
        )}
        {result && "failed" in result && (
          <div className={styles.empty}>
            <p role="alert">{t("demoSessionListUnavailable")}</p>
            <button
              className={workspace.secondary}
              type="button"
              onClick={() => {
                setResult(null);
                setAttempt((value) => value + 1);
              }}
            >
              {t("prototypeRetry")}
            </button>
          </div>
        )}

        {known && mode !== "agenda" && (
          <div className={styles.period}>
            <h2>{periodLabel(mode, date, language)}</h2>
            <div className={styles.periodActions}>
              <button
                type="button"
                className={styles.today}
                onClick={() => setDay(today)}
              >
                {copy.today}
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={copy[navigation[mode][0]]}
                onClick={() => changePeriod(-1)}
              >
                <ChevronLeft size={20} aria-hidden />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={copy[navigation[mode][1]]}
                onClick={() => changePeriod(1)}
              >
                <ChevronRight size={20} aria-hidden />
              </button>
            </div>
          </div>
        )}

        {known && mode === "day" && (
          <div className={styles.strip} role="group" aria-label={copy.dates}>
            {week.map((item) => dayButton(item))}
          </div>
        )}
        {known && mode === "week" && (
          <>
            <WeekTimeline
              week={week}
              grouped={byDay}
              inspect={inspect}
              selectDay={viewDay}
              selectedDay={anchor}
            />
            {!week.some((item) => byDay.has(calendarDay(item))) && (
              <p className={styles.empty} role="status">
                {copy.emptyWeek}
              </p>
            )}
          </>
        )}
        {known && mode === "month" && (
          <>
            <div className={styles.month} role="group" aria-label={copy.dates}>
              {week.map((item) => (
                <span className={styles.monthHead} key={calendarDay(item)}>
                  {labels.weekday(item)}
                </span>
              ))}
              {month.map((item) => dayButton(item, true))}
            </div>
            {!month.some(
              (item) =>
                item.getUTCMonth() === date.getUTCMonth() &&
                byDay.has(calendarDay(item)),
            ) && (
              <p className={styles.empty} role="status">
                {copy.emptyMonth}
              </p>
            )}
          </>
        )}
        {known && (mode === "agenda" || mode === "day") && (
          <>
            {rows
              .filter(([, events]) => events.length > 0)
              .map(([key, events]) => (
                <section
                  className={styles.scheduleDay}
                  key={key}
                  aria-label={labels.day(dayAt(key))}
                >
                  {mode === "agenda" && (
                    <h2>
                      <CalendarDays size={17} aria-hidden />
                      {labels.day(dayAt(key))}
                    </h2>
                  )}
                  <ul className={styles.appointments}>
                    {events.map((session) => (
                      <AppointmentRow
                        key={session.lesson.id}
                        session={session}
                        next={session.lesson.id === nextLesson?.lesson.id}
                        inspect={inspect}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            {(mode === "agenda" ? rows.length === 0 : !byDay.has(anchor)) && (
              <div className={styles.empty}>
                <p role="status">
                  <CalendarDays size={22} aria-hidden />
                  {mode === "day"
                    ? copy.emptyDay
                    : t(
                        scope === "upcoming"
                          ? "demoSessionEmptyUpcoming"
                          : "demoSessionEmptyPast",
                      )}
                </p>
                {scope === "upcoming" &&
                  (nextLesson ? (
                    <button
                      className={workspace.secondary}
                      type="button"
                      onClick={() => viewDay(nextLesson.day)}
                    >
                      {copy.jumpNext}
                    </button>
                  ) : (
                    <Link
                      className={workspace.secondary}
                      href="/demo?view=explore"
                    >
                      {t("demoWorkspaceExplore")}
                    </Link>
                  ))}
              </div>
            )}
          </>
        )}
      </div>

      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onClose={() => {
          setSelected(null);
          opener.current?.focus();
        }}
      >
        {selected &&
          (() => {
            const { exchange, lesson } = selected;
            const skill = presentedLessonTitle(lesson.skill);
            const href = demoSessionRoomHref(exchange.id, lesson.id);
            const historical = isPast(exchange, lesson);
            const active =
              exchange.status === "scheduled" ||
              exchange.status === "in_progress";
            const booked = active && lesson.status === "scheduled";
            return (
              <div className={styles.dialogBody}>
                <div className={styles.dialogTop}>
                  <span>{copy.details}</span>
                  <button
                    type="button"
                    ref={closeButton}
                    className={styles.iconButton}
                    aria-label={copy.close}
                    onClick={() => dialog.current?.close()}
                  >
                    <X size={20} aria-hidden />
                  </button>
                </div>
                <div className={styles.dialogHeading}>
                  <h2 id={titleId}>
                    <SkillIcon skill={skill} />
                    {skill}
                  </h2>
                  <LessonStatus session={selected} />
                </div>
                <div className={styles.dialogPartner}>
                  <ArtPortrait
                    name={exchange.partner}
                    synthetic={exchange.partnerSynthetic}
                    image={exchange.partnerAvatar}
                  />
                  <div>
                    <strong>{exchange.partner}</strong>
                    <span>
                      {t(
                        lesson.role === "teach"
                          ? "demoSessionYouTeach"
                          : "demoSessionYouLearn",
                      )}
                    </span>
                  </div>
                </div>
                <p className={styles.dialogTime}>
                  <Clock3 size={18} aria-hidden />
                  <time dateTime={lesson.startsAt}>
                    {formatOfferTime(new Date(lesson.startsAt), language)}
                  </time>
                  <span>{t("demoSessionDuration")}</span>
                </p>
                <div className={styles.dialogActions}>
                  <Link
                    className={workspace.primary}
                    href={booked ? href + "&tab=plan" : href}
                  >
                    {booked
                      ? copy.prepare
                      : historical
                        ? copy.recap
                        : copy.open}
                    <ArrowUpRight size={17} aria-hidden />
                  </Link>
                  <Link
                    className={styles.iconButton}
                    href={booked ? href : href + "&tab=plan"}
                    aria-label={booked ? copy.open : copy.plan}
                    title={booked ? copy.open : copy.plan}
                  >
                    <BookOpen size={19} aria-hidden />
                  </Link>
                  <Link
                    className={styles.iconButton}
                    href={`/demo?view=messages&exchange=${encodeURIComponent(exchange.id)}`}
                    aria-label={copy.messages}
                    title={copy.messages}
                  >
                    <MessageCircle size={19} aria-hidden />
                  </Link>
                  {booked && (
                    <Link
                      className={styles.iconButton}
                      href={
                        demoSessionExchangeHref(exchange.id) +
                        "#demo-exchange-actions"
                      }
                      aria-label={copy.reschedule}
                      title={copy.reschedule}
                    >
                      <CalendarClock size={19} aria-hidden />
                    </Link>
                  )}
                </div>
              </div>
            );
          })()}
      </dialog>
    </section>
  );
}
