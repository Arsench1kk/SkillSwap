import {
  exchangeRules,
  type DemoExchange,
} from "@/src/contracts/demo-exchanges";
import type { MessageKey } from "@/messages/en";
import {
  formatKazakhstanTime,
  kazakhstanLocalTimeToUtc,
  toKazakhstanDateTimeInput,
} from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { useId, useState } from "react";
import { useExchangeCopy, type ExchangeMessageKey } from "./demo-exchange-copy";
import fields from "./demo-profiles.module.css";
import styles from "./demo-exchange.module.css";
import { TimeWheel } from "./demo-exchange-time-wheel";

export const exchangeStatusLabels = {
  proposed: "demoExchangeStatusProposed",
  scheduled: "demoExchangeStatusScheduled",
  in_progress: "demoExchangeStatusProgress",
  disputed: "demoExchangeStatusDisputed",
  completed: "demoExchangeStatusCompleted",
  cancelled: "demoExchangeStatusCancelled",
  declined: "demoExchangeStatusDeclined",
  expired: "demoExchangeStatusExpired",
  resolved: "demoExchangeStatusResolved",
} as const satisfies Record<DemoExchange["status"], MessageKey>;

export const exchangeLessonLabels = {
  scheduled: "demoExchangeLessonScheduled",
  started: "demoExchangeLessonStarted",
  awaiting: "demoExchangeLessonAwaiting",
  confirmed: "demoExchangeLessonConfirmed",
  cancelled: "demoExchangeStatusCancelled",
} as const satisfies Record<
  DemoExchange["lessons"][number]["status"],
  MessageKey
>;

export function exchangeHref(id: string) {
  return `/demo?${new URLSearchParams({ view: "exchanges", id })}`;
}

export function roomHref(exchange: string, lesson: string) {
  return `/demo?${new URLSearchParams({ view: "room", exchange, lesson })}`;
}

export async function exchangeError(
  response: Response,
): Promise<ExchangeMessageKey> {
  const body: { error?: string } = await response.json().catch(() => ({}));
  switch (body.error) {
    case "insufficient_coins":
      return "demoExchangeFundsError";
    case "time_conflict":
      return "demoExchangeConflictError";
    case "outside_availability":
      return "demoScheduleOutsideError";
    case "availability_confirmation":
      return "demoScheduleConfirmationError";
    case "changed":
      return "demoExchangeChangedError";
    case "not_allowed":
      return "demoExchangeNotAllowed";
    case "initiator_profile_hidden":
      return "demoScheduleInitiatorHidden";
    case "partner_unavailable":
      return "demoExchangePartnerUnavailable";
    case "invalid_offer":
      return "demoExchangeInvalidOffer";
    default:
      return "demoExchangeSaveError";
  }
}

export function parseExchangeSlots(
  values: readonly string[],
): { slots: string[] } | { error: MessageKey } {
  const dates = values.map(kazakhstanLocalTimeToUtc);
  const now = Date.now();
  const lesson = exchangeRules.minutes * 60_000;
  const windowEnds = now + exchangeRules.fulfillmentHours * 3_600_000;
  if (
    !dates.every(
      (date): date is Date =>
        date !== null &&
        date.getTime() > now &&
        date.getTime() + lesson <= windowEnds,
    )
  )
    return { error: "demoExchangeInvalidTime" };
  if (
    dates.length === 2 &&
    Math.abs(dates[0].getTime() - dates[1].getTime()) < lesson
  )
    return { error: "demoExchangeOverlappingTimes" };
  return { slots: dates.map((date) => date.toISOString()) };
}

function exchangeDays(now: number) {
  const dayMs = 24 * 60 * 60_000;
  const latest =
    now +
    exchangeRules.fulfillmentHours * 60 * 60_000 -
    exchangeRules.minutes * 60_000;
  const today = toKazakhstanDateTimeInput(new Date(now)).slice(0, 10);
  const lastDay = toKazakhstanDateTimeInput(new Date(latest)).slice(0, 10);
  const start = Date.parse(today + "T12:00:00Z");
  const count =
    Math.round((Date.parse(lastDay + "T12:00:00Z") - start) / dayMs) + 1;
  return Array.from({ length: count }, (_, offset) => {
    const date = new Date(start + offset * dayMs);
    return { date, key: date.toISOString().slice(0, 10) };
  });
}

const clockValue = (value: number) => String(value).padStart(2, "0");

const hours = Array.from({ length: 24 }, (_, hour) => clockValue(hour));
const minutes = Array.from({ length: 12 }, (_, minute) =>
  clockValue(minute * 5),
);
const calendarWeek = Array.from(
  { length: 7 },
  (_, index) => new Date(Date.UTC(2026, 0, 5 + index, 12)),
);

function ExchangeCalendar({
  days,
  selected,
  onChange,
}: {
  days: ReturnType<typeof exchangeDays>;
  selected?: string;
  onChange: (value: string) => void;
}) {
  const { language } = useLanguage();
  const copy = useExchangeCopy();
  const id = useId();
  const months = [...new Set(days.map(({ key }) => key.slice(0, 7)))];
  const [monthIndex, setMonthIndex] = useState(() =>
    Math.max(0, months.indexOf(selected?.slice(0, 7) ?? "")),
  );
  const [year, month] = months[monthIndex].split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const available = new Set(days.map(({ key }) => key));
  const formatter = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, { timeZone: "Asia/Almaty", ...options });
  const dayLabel = formatter({
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const shortWeekday = formatter({ weekday: "narrow" });
  const monthName = formatter({ month: "long" }).format(first);

  return (
    <fieldset className={styles.slotChoices}>
      <legend className={styles.calendarLegend}>
        {copy("demoScheduleDay")}
      </legend>
      <div className={styles.calendarScroll}>
        <div className={styles.calendarHeader}>
          <span className={styles.calendarMonths} aria-live="polite">
            {monthName}
          </span>
          {months.length > 1 && (
            <div className={styles.calendarNav}>
              <button
                type="button"
                aria-label={copy("demoSchedulePreviousMonth")}
                disabled={monthIndex === 0}
                onClick={() => setMonthIndex(monthIndex - 1)}
              >
                <span aria-hidden="true">‹</span>
              </button>
              <button
                type="button"
                aria-label={copy("demoScheduleNextMonth")}
                disabled={monthIndex === months.length - 1}
                onClick={() => setMonthIndex(monthIndex + 1)}
              >
                <span aria-hidden="true">›</span>
              </button>
            </div>
          )}
        </div>
        <div className={styles.dayChoices}>
          {calendarWeek.map((date) => (
            <span
              className={styles.calendarWeekday}
              key={date.toISOString()}
              aria-hidden="true"
            >
              {shortWeekday.format(date)}
            </span>
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const date = new Date(Date.UTC(year, month - 1, index + 1, 12));
            const key = date.toISOString().slice(0, 10);
            return (
              <label
                className={styles.slotChoice}
                key={key}
                style={
                  index === 0 ? { gridColumnStart: offset + 1 } : undefined
                }
              >
                <input
                  type="radio"
                  name={id}
                  value={key}
                  aria-label={dayLabel.format(date)}
                  checked={selected === key}
                  disabled={!available.has(key)}
                  onChange={() => onChange(key)}
                />
                <span aria-hidden="true">{index + 1}</span>
              </label>
            );
          })}
        </div>
      </div>
    </fieldset>
  );
}

export function ExchangeSlots({
  lessons,
  values,
  onChange,
  suggestedSlots = [],
  allowOutsideAvailability,
  onException,
  disabled = false,
}: {
  lessons: readonly { skill: string; role: "teach" | "learn" }[];
  values: readonly string[];
  onChange: (index: number, value: string) => void;
  suggestedSlots?: readonly string[];
  allowOutsideAvailability: boolean;
  onException: (allowed: boolean) => void;
  disabled?: boolean;
}) {
  const t = useTranslations();
  const copy = useExchangeCopy();
  const { language } = useLanguage();
  const id = useId();
  const [days] = useState(() => exchangeDays(Date.now()));
  const valuesAsDates = values
    .slice(0, lessons.length)
    .map(kazakhstanLocalTimeToUtc);
  const openings = suggestedSlots.flatMap((slot) => {
    const date = new Date(slot);
    if (Number.isNaN(date.getTime())) return [];
    const value = toKazakhstanDateTimeInput(date);
    return minutes.includes(value.slice(14)) ? [{ date, value }] : [];
  });
  const duration = exchangeRules.minutes * 60_000;

  return (
    <fieldset className={fields.optionGroup} aria-describedby={id}>
      <legend>{t("demoExchangeLessonTimes")}</legend>
      <p id={id} className={fields.hint}>
        {t("demoProfileTimeZone")}{" "}
        {t("demoExchangeTimeWindow").replace(
          "{days}",
          String(exchangeRules.fulfillmentHours / 24),
        )}
      </p>
      {!suggestedSlots.length && (
        <p className={fields.hint}>{copy("demoScheduleNoOverlap")}</p>
      )}
      <div className={styles.times}>
        {lessons.map(({ skill, role }, index) => {
          const value = values[index] ?? "";
          const selectedDay = days.find(
            (day) => day.key === value.slice(0, 10),
          );
          const options = openings.filter(
            (candidate) =>
              candidate.value.slice(0, 10) === selectedDay?.key &&
              valuesAsDates.every(
                (other, position) =>
                  position === index ||
                  other === null ||
                  Math.abs(other.getTime() - candidate.date.getTime()) >=
                    duration,
              ),
          );
          const label = t(
            role === "teach"
              ? "demoExchangeTeachTime"
              : "demoExchangeLearnTime",
          );
          const selected = valuesAsDates[index];
          const [hour = "", minute = ""] = value.slice(11).split(":");
          const minuteOptions =
            minute && !minutes.includes(minute)
              ? [...minutes, minute].sort()
              : minutes;
          return (
            <fieldset className={styles.slotField} key={role}>
              <legend>
                {label} · {skill}
              </legend>
              <ExchangeCalendar
                days={days}
                selected={selectedDay?.key}
                onChange={(day) => onChange(index, day + "T")}
              />
              {selectedDay && (
                <>
                  <div className={styles.clockChoices}>
                    <TimeWheel
                      label={copy("demoScheduleHour")}
                      options={hours}
                      value={hour}
                      disabled={disabled}
                      onChange={(next) =>
                        onChange(
                          index,
                          selectedDay.key +
                            "T" +
                            next +
                            ":" +
                            (minutes.includes(minute) ? minute : "00"),
                        )
                      }
                    />
                    <TimeWheel
                      label={copy("demoScheduleMinute")}
                      options={minuteOptions}
                      value={minute}
                      disabled={disabled || !hour}
                      onChange={(next) =>
                        onChange(
                          index,
                          selectedDay.key + "T" + hour + ":" + next,
                        )
                      }
                    />
                  </div>
                  <fieldset className={styles.slotChoices}>
                    <legend>{copy("demoScheduleTime")}</legend>
                    {options.length ? (
                      <div className={styles.hourChoices}>
                        {options.map((option) => (
                          <label
                            className={styles.slotChoice}
                            key={option.value}
                          >
                            <input
                              type="radio"
                              name={`${id}-time-${role}`}
                              value={option.value}
                              checked={value === option.value}
                              onChange={() => onChange(index, option.value)}
                            />
                            <span>{option.value.slice(11)}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className={fields.hint} role="status">
                        {copy("demoScheduleEmptyDay")}
                      </p>
                    )}
                  </fieldset>
                </>
              )}
              {selected && (
                <p className={styles.selectedTime} role="status">
                  <time dateTime={selected.toISOString()}>
                    {formatKazakhstanTime(selected, language)}
                  </time>
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
      <label className={styles.exception}>
        <input
          type="checkbox"
          checked={allowOutsideAvailability}
          onChange={(event) => onException(event.target.checked)}
        />
        <span>
          <strong>{copy("demoScheduleException")}</strong>
          <small>{copy("demoScheduleExceptionHint")}</small>
        </span>
      </label>
    </fieldset>
  );
}
