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

export function ExchangeSlots({
  lessons,
  values,
  onChange,
  suggestedSlots = [],
  allowOutsideAvailability,
  onException,
}: {
  lessons: readonly { skill: string; role: "teach" | "learn" }[];
  values: readonly string[];
  onChange: (index: number, value: string) => void;
  suggestedSlots?: readonly string[];
  allowOutsideAvailability: boolean;
  onException: (allowed: boolean) => void;
}) {
  const t = useTranslations();
  const copy = useExchangeCopy();
  const { language } = useLanguage();
  const id = useId();
  const [days] = useState(() => exchangeDays(Date.now()));
  const dayLabel = new Intl.DateTimeFormat(language, {
    timeZone: "Asia/Almaty",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const dateNumber = new Intl.DateTimeFormat(language, {
    timeZone: "Asia/Almaty",
    day: "numeric",
  });
  const weekdayLabel = new Intl.DateTimeFormat(language, {
    timeZone: "Asia/Almaty",
    weekday: "short",
  });
  const monthLabel = new Intl.DateTimeFormat(language, {
    timeZone: "Asia/Almaty",
    month: "long",
  });
  const months = [
    ...new Set(days.map(({ date }) => monthLabel.format(date))),
  ].join(" / ");
  const firstDayOffset = (days[0].date.getUTCDay() + 6) % 7;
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
              <fieldset className={styles.slotChoices}>
                <legend>{copy("demoScheduleDay")}</legend>
                <p className={styles.calendarMonths}>{months}</p>
                <div className={styles.calendarScroll}>
                  <div className={styles.dayChoices}>
                    {calendarWeek.map((date) => (
                      <span
                        className={styles.calendarWeekday}
                        key={date.toISOString()}
                        aria-hidden="true"
                      >
                        {weekdayLabel.format(date)}
                      </span>
                    ))}
                    {days.map(({ date, key }, dayIndex) => (
                      <label
                        className={styles.slotChoice}
                        key={key}
                        style={
                          dayIndex === 0
                            ? { gridColumnStart: firstDayOffset + 1 }
                            : undefined
                        }
                      >
                        <input
                          type="radio"
                          name={`${id}-day-${role}`}
                          value={key}
                          aria-label={dayLabel.format(date)}
                          checked={selectedDay?.key === key}
                          onChange={() => onChange(index, key + "T")}
                        />
                        <span aria-hidden="true">
                          {dateNumber.format(date)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </fieldset>
              {selectedDay && (
                <>
                  <div className={styles.clockChoices}>
                    <label className={fields.field}>
                      <span id={`${id}-hour-${role}`}>
                        {copy("demoScheduleHour")}
                      </span>
                      <select
                        aria-labelledby={`${id}-hour-${role}`}
                        value={hour}
                        onChange={(event) =>
                          onChange(
                            index,
                            selectedDay.key +
                              "T" +
                              event.currentTarget.value +
                              ":" +
                              (minutes.includes(minute) ? minute : "00"),
                          )
                        }
                      >
                        <option value="" disabled>
                          —
                        </option>
                        {hours.map((number) => (
                          <option key={number} value={number}>
                            {number}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={fields.field}>
                      <span id={`${id}-minute-${role}`}>
                        {copy("demoScheduleMinute")}
                      </span>
                      <select
                        aria-labelledby={`${id}-minute-${role}`}
                        value={minute}
                        disabled={!hour}
                        onChange={(event) =>
                          onChange(
                            index,
                            selectedDay.key +
                              "T" +
                              hour +
                              ":" +
                              event.currentTarget.value,
                          )
                        }
                      >
                        <option value="" disabled>
                          —
                        </option>
                        {minuteOptions.map((number) => (
                          <option key={number} value={number}>
                            {number}
                          </option>
                        ))}
                      </select>
                    </label>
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
