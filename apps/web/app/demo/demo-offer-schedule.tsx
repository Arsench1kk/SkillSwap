import { exchangeRules } from "@/src/contracts/demo-exchanges";
import { parseExchangeSlots } from "./demo-exchange-fields";
import {
  formatKazakhstanTime,
  kazakhstanLocalTimeToUtc,
  toKazakhstanDateTimeInput,
} from "@/src/domain/time";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { useEffect, useRef, useId, useState } from "react";
import { useExchangeCopy } from "./demo-exchange-copy";
import fields from "./demo-profiles.module.css";
import styles from "./demo-exchange.module.css";
import { TimeWheel } from "./demo-exchange-time-wheel";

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
  marked,
  selected,
  onChange,
}: {
  days: ReturnType<typeof exchangeDays>;
  marked: Set<string>;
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
  const monthName = formatter({ month: "long", year: "numeric" }).format(first);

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
                  aria-label={
                    dayLabel.format(date) +
                    (marked.has(key) ? " · " + copy("demoScheduleOverlap") : "")
                  }
                  checked={selected === key}
                  disabled={!available.has(key)}
                  onChange={() => onChange(key)}
                />
                <span aria-hidden="true">
                  {index + 1}
                  {marked.has(key) && <sup>•</sup>}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </fieldset>
  );
}

export function DemoScheduleEditor({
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
  const [active, setActive] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<
    "demoExchangeInvalidTime" | "demoExchangeOverlappingTimes"
  >();
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (active !== null) dialog.current?.showModal();
  }, [active]);
  const [days, setDays] = useState(() => exchangeDays(Date.now()));
  const valuesAsDates = values
    .slice(0, lessons.length)
    .map(kazakhstanLocalTimeToUtc);
  const openings = suggestedSlots.flatMap((slot) => {
    const date = new Date(slot);
    if (Number.isNaN(date.getTime())) return [];
    const value = toKazakhstanDateTimeInput(date);
    return [{ date, value }];
  });
  const duration = exchangeRules.minutes * 60_000;

  return (
    <fieldset className={fields.optionGroup} aria-describedby={id}>
      <legend>{t("demoExchangeLessonTimes")}</legend>
      <p id={id} className={fields.hint}>
        {t("demoSessionDuration")} · {t("demoProfileTimeZone")}{" "}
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
          const value = draft;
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
          const selected = kazakhstanLocalTimeToUtc(value);
          const [hour = "", minute = ""] = value.slice(11).split(":");
          const minuteOptions =
            minute && !minutes.includes(minute)
              ? [...minutes, minute].sort()
              : minutes;
          return (
            <div key={role} className={styles.slotField}>
              <strong>
                {label} · {skill}
              </strong>
              <span>
                {valuesAsDates[index]
                  ? formatKazakhstanTime(valuesAsDates[index]!, language)
                  : copy("demoScheduleDay")}
              </span>
              <button
                type="button"
                className={styles.editSlot}
                onClick={(event) => {
                  opener.current = event.currentTarget;
                  setDraft(values[index] || "");
                  setProblem(undefined);
                  setDays(exchangeDays(Date.now()));
                  setActive(index);
                }}
              >
                {copy("offerEditTime")}
              </button>
              {active === index && (
                <dialog
                  className={styles.editor}
                  aria-labelledby={id + "-edit"}
                  ref={dialog}
                  onClose={() => {
                    setActive(null);
                    opener.current?.focus();
                  }}
                >
                  <fieldset className={styles.slotField}>
                    <legend id={id + "-edit"}>
                      {label} · {skill}
                    </legend>
                    <ExchangeCalendar
                      days={days}
                      marked={
                        new Set(openings.map((o) => o.value.slice(0, 10)))
                      }
                      selected={selectedDay?.key}
                      onChange={(day) => setDraft(day + "T" + value.slice(11))}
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
                              setDraft(
                                selectedDay.key +
                                  "T" +
                                  next +
                                  ":" +
                                  (minute || "00"),
                              )
                            }
                          />
                          <TimeWheel
                            label={copy("demoScheduleMinute")}
                            options={minuteOptions}
                            value={minute}
                            disabled={disabled || !hour}
                            onChange={(next) =>
                              setDraft(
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
                                    onChange={() => setDraft(option.value)}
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
                  {problem && <p role="alert">{t(problem)}</p>}
                  <div className={styles.editorActions}>
                    <button
                      type="button"
                      onClick={() => dialog.current?.close()}
                    >
                      {t("prototypeCancel")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const checked = parseExchangeSlots(
                          values
                            .slice(0, lessons.length)
                            .map((slot, i) => (i === index ? draft : slot))
                            .filter((slot, i) => i === index || !!slot),
                        );
                        if ("error" in checked) {
                          setProblem(
                            checked.error === "demoExchangeOverlappingTimes"
                              ? checked.error
                              : "demoExchangeInvalidTime",
                          );
                          return;
                        }
                        onChange(index, draft);
                        dialog.current?.close();
                      }}
                    >
                      {copy("offerApply")}
                    </button>
                  </div>
                </dialog>
              )}
            </div>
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
