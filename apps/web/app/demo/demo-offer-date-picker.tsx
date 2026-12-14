"use client";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  X,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { exchangeRules } from "@/src/contracts/demo-exchanges";
import {
  kazakhstanLocalTimeToUtc,
  toKazakhstanDateInput,
} from "@/src/domain/time";
import { useLanguage } from "@/src/i18n/provider";
import { formatOfferTime, offerCalendarLabels } from "./demo-offer-calendar";
import { useExchangeCopy } from "./demo-exchange-copy";
import { useOfferCopy } from "./demo-offer-copy";
import styles from "./demo-offer.module.css";

const dayMs = 86_400_000;
const durationMs = exchangeRules.minutes * 60_000;
const rangeMs = exchangeRules.fulfillmentHours * 3_600_000 - durationMs;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const dayAt = (key: string) => new Date(key + "T12:00:00Z");
const dayKey = (time: number) => isoDay(new Date(time));
const calendarNow = () => Date.now();

export type DatePickerSlot = {
  local: string;
  startsAt: number;
  exception?: boolean;
};
export type DatePickerSlots = ReadonlyMap<string, readonly DatePickerSlot[]>;

type Position = CSSProperties & {
  "--picker-left": string;
  "--picker-top": string;
};

function calendarBounds(now: number) {
  return {
    first: toKazakhstanDateInput(new Date(now)),
    last: toKazakhstanDateInput(new Date(now + rangeMs)),
  };
}

export function DemoDatePicker({
  label,
  value,
  slots,
  otherTime,
  allowException,
  onChange,
}: {
  label: string;
  value: string;
  slots: DatePickerSlots;
  otherTime?: number;
  allowException: boolean;
  onChange: (value: string) => void;
}) {
  const { language } = useLanguage();
  const copy = useExchangeCopy();
  const t = useOfferCopy();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<string>(null);
  const [opened, setOpened] = useState(false);
  const [now, setNow] = useState(calendarNow);
  const { first, last } = calendarBounds(now);
  const lastMonth = last.slice(0, 7);
  const firstMonth = first.slice(0, 7);
  const [month, setMonth] = useState(firstMonth);
  const [selectedDay, setSelectedDay] = useState("");
  const [focusedDay, setFocusedDay] = useState(first);
  const [anchor, setAnchor] = useState<Position>();
  useEffect(() => {
    if (!opened) return;
    const timer = window.setInterval(() => setNow(calendarNow()), 30_000);
    return () => window.clearInterval(timer);
  }, [opened]);
  const valueTime = kazakhstanLocalTimeToUtc(value);
  const labels = useMemo(() => offerCalendarLabels(language), [language]);
  function available(date: string, at = now) {
    return (slots.get(date) ?? []).filter(
      ({ startsAt, exception }) =>
        startsAt > at &&
        startsAt <= at + rangeMs &&
        (!exception || allowException) &&
        (otherTime === undefined ||
          Math.abs(otherTime - startsAt) >= durationMs),
    );
  }

  function availableDays(at: number) {
    return [...slots.keys()].filter((day) => available(day, at).length).sort();
  }

  const openDays = availableDays(now);
  const monthOpenDays = openDays.filter((day) => day.startsWith(month));
  const tabDay = monthOpenDays.includes(focusedDay)
    ? focusedDay
    : monthOpenDays[0];

  function showCalendar() {
    const current = calendarNow();
    const bounds = calendarBounds(current);
    const saved = value.slice(0, 10);
    const daysWithTime = availableDays(current);
    const savedAvailable = daysWithTime.includes(saved);
    const next = savedAvailable ? saved : daysWithTime[0];
    const rect = trigger.current?.getBoundingClientRect();
    if (rect) {
      setAnchor({
        "--picker-left":
          Math.min(rect.left, Math.max(16, innerWidth - 488)) + "px",
        "--picker-top":
          Math.max(16, Math.min(rect.bottom + 8, innerHeight - 630)) + "px",
      });
    }
    pendingFocus.current = next ?? null;
    setFocusedDay(next ?? "");
    setSelectedDay(savedAvailable ? saved : "");
    setMonth((next ?? bounds.first).slice(0, 7));
    setNow(current);
    setOpened(true);
    dialog.current?.showModal();
  }

  function moveFocus(day: string) {
    pendingFocus.current = day;
    setMonth(day.slice(0, 7));
    setFocusedDay(day);
    const control = dialog.current?.querySelector<HTMLButtonElement>(
      "button[data-day='" + day + "']:enabled",
    );
    if (control && document.activeElement !== control) {
      control.focus();
      pendingFocus.current = null;
    }
  }

  function switchMonth(offset: number) {
    const next = dayAt(month + "-01");
    next.setUTCMonth(next.getUTCMonth() + offset);
    const nextMonth = isoDay(next).slice(0, 7);
    if (nextMonth < firstMonth || nextMonth > lastMonth) return;
    const firstOpen = openDays.find((day) => day.startsWith(nextMonth));
    if (firstOpen) moveFocus(firstOpen);
    else {
      setMonth(nextMonth);
      setFocusedDay("");
      close.current?.focus();
    }
  }

  function onCalendarKey(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const date = dayAt(day).getTime();
    const shifts = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -((dayAt(day).getUTCDay() + 6) % 7),
      End: 6 - ((dayAt(day).getUTCDay() + 6) % 7),
    } as Record<string, number>;
    if (Object.hasOwn(shifts, event.key)) {
      event.preventDefault();
      const shift = shifts[event.key];
      const target = dayKey(date + shift * dayMs);
      const next =
        shift < 0
          ? openDays.findLast((candidate) => candidate <= target)
          : openDays.find((candidate) => candidate >= target);
      if (next) moveFocus(next);
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      switchMonth(event.key === "PageUp" ? -1 : 1);
    }
  }

  function dismissOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      event.currentTarget.close();
    }
  }

  const monthStart = dayAt(month + "-01");
  const offset = (monthStart.getUTCDay() + 6) % 7;
  const nextMonth = new Date(monthStart);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const days = Math.round((nextMonth.getTime() - monthStart.getTime()) / dayMs);
  const availableTimes = selectedDay ? available(selectedDay) : [];

  return (
    <div className={styles.picker}>
      <button
        type="button"
        className={styles.dateTrigger}
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-controls={id}
        aria-label={label + ", " + t("chooseDate")}
        aria-describedby={id + "-value"}
        onClick={showCalendar}
      >
        <span className={styles.dateIcon}>
          <CalendarDays size={19} aria-hidden />
        </span>
        <span>
          <strong>{label}</strong>
          {valueTime ? (
            <time id={id + "-value"} dateTime={valueTime.toISOString()}>
              {formatOfferTime(valueTime, language)}
            </time>
          ) : (
            <span id={id + "-value"}>
              {t("chooseDate")} · {t("chooseTime")}
            </span>
          )}
        </span>
        <ChevronRight size={17} aria-hidden />
      </button>
      <dialog
        id={id}
        className={styles.dateDialog}
        ref={dialog}
        aria-labelledby={id + "-heading"}
        style={anchor}
        onClose={() => {
          setOpened(false);
          trigger.current?.focus();
        }}
        onClick={dismissOnBackdrop}
      >
        <header className={styles.calendarTitle}>
          <h3 id={id + "-heading"}>{label}</h3>
          <button
            type="button"
            className={styles.iconButton}
            ref={close}
            aria-label={t("close")}
            onClick={() => dialog.current?.close()}
          >
            <X size={19} aria-hidden />
          </button>
        </header>
        <div className={styles.monthBar}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={copy("demoSchedulePreviousMonth")}
            disabled={month <= firstMonth}
            onClick={() => switchMonth(-1)}
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <strong aria-live="polite">{labels.month(monthStart)}</strong>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={copy("demoScheduleNextMonth")}
            disabled={month >= lastMonth}
            onClick={() => switchMonth(1)}
          >
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <div
          className={styles.days}
          role="group"
          aria-label={copy("demoScheduleDay")}
        >
          {Array.from({ length: 7 }, (_, index) => (
            <span key={index} aria-hidden className={styles.weekday}>
              {labels.weekday(new Date(Date.UTC(2024, 0, index + 1, 12)))}
            </span>
          ))}
          {Array.from({ length: days }, (_, index) => {
            const date = new Date(monthStart.getTime() + index * dayMs);
            const key = isoDay(date);
            const inRange = key >= first && key <= last;
            const hasTime = openDays.includes(key);
            return (
              <button
                key={key}
                ref={(element) => {
                  if (
                    element &&
                    pendingFocus.current === key &&
                    dialog.current?.open
                  ) {
                    element.focus();
                    pendingFocus.current = null;
                  }
                }}
                type="button"
                data-day={key}
                tabIndex={key === tabDay ? 0 : -1}
                disabled={!hasTime}
                data-availability={
                  inRange ? (hasTime ? "available" : "unavailable") : undefined
                }
                aria-pressed={selectedDay === key}
                aria-current={key === first ? "date" : undefined}
                aria-label={
                  labels.day(date) +
                  (key === first ? ", " + t("today") : "") +
                  (inRange ? ", " + t(hasTime ? "time" : "noTimes") : "")
                }
                style={
                  index === 0 ? { gridColumnStart: offset + 1 } : undefined
                }
                className={styles.day}
                onClick={() => {
                  setFocusedDay(key);
                  setSelectedDay(key);
                }}
                onKeyDown={(event) => onCalendarKey(event, key)}
              >
                {index + 1}
              </button>
            );
          })}
        </div>
        <p className={styles.dateLegend}>{t("datesWithTimes")}</p>
        <section aria-labelledby={id + "-time"} className={styles.timeSection}>
          <h4 id={id + "-time"}>
            <Clock3 size={16} aria-hidden /> {t("time")}
          </h4>
          {!availableTimes.length ? (
            <p className={styles.muted} role="status">
              {selectedDay
                ? t("noTimes")
                : t(
                    monthOpenDays.length
                      ? "timePlaceholder"
                      : "noDatesThisMonth",
                  )}
            </p>
          ) : (
            <>
              {availableTimes.some((slot) => slot.exception) && (
                <p className={styles.muted}>
                  <abbr title={t("exception")}>◦</abbr> {t("exceptionTimes")}
                </p>
              )}
              <ul className={styles.available}>
                {availableTimes.map(({ local, exception }) => (
                  <li key={local}>
                    <button
                      type="button"
                      aria-pressed={local === value}
                      aria-label={
                        local.slice(11) +
                        ", " +
                        t(exception ? "exception" : "shared")
                      }
                      data-exception={exception || undefined}
                      onClick={() => {
                        onChange(local);
                        dialog.current?.close();
                      }}
                    >
                      {local.slice(11)}
                      {exception && <span aria-hidden> ◦</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <p className={styles.calendarLimit}>
          {t("dateRange").replace(
            "{days}",
            String(exchangeRules.fulfillmentHours / 24),
          )}
        </p>
      </dialog>
    </div>
  );
}
