import { exchangeRules } from "@/src/contracts/demo-exchanges";
import {
  formatKazakhstanTime,
  toKazakhstanDateTimeInput,
  type SupportedLocale,
} from "@/src/domain/time";

const lessonDurationMs = exchangeRules.minutes * 60_000;
export const offerLatestStartOffsetMs =
  exchangeRules.fulfillmentHours * 3_600_000 - lessonDurationMs;
export type DatePickerSlot = {
  local: string;
  startsAt: number;
  exception?: boolean;
};
export type DatePickerSlots = ReadonlyMap<string, readonly DatePickerSlot[]>;

export function isOfferSlotAvailable(
  slot: DatePickerSlot,
  now: number,
  allowException: boolean,
  otherTime?: number,
) {
  return (
    slot.startsAt > now &&
    slot.startsAt <= now + offerLatestStartOffsetMs &&
    (!slot.exception || allowException) &&
    (otherTime === undefined ||
      Math.abs(otherTime - slot.startsAt) >= lessonDurationMs)
  );
}

// Chromium builds with small ICU supply numeric month placeholders for kk.
// Keep the Kazakh labels predictable while using the shared Almaty conversion.
const kazakhMonths = [
  "қаңтар",
  "ақпан",
  "наурыз",
  "сәуір",
  "мамыр",
  "маусым",
  "шілде",
  "тамыз",
  "қыркүйек",
  "қазан",
  "қараша",
  "желтоқсан",
] as const;

const kazakhWeekdays = [
  ["жексенбі", "Жк"],
  ["дүйсенбі", "Дс"],
  ["сейсенбі", "Сс"],
  ["сәрсенбі", "Ср"],
  ["бейсенбі", "Бс"],
  ["жұма", "Жм"],
  ["сенбі", "Сн"],
] as const;

export function offerCalendarLabels(language: SupportedLocale) {
  if (language === "kk") {
    return {
      month: (date: Date) =>
        kazakhMonths[date.getUTCMonth()] + " " + date.getUTCFullYear(),
      day: (date: Date) =>
        kazakhWeekdays[date.getUTCDay()][0] +
        ", " +
        date.getUTCDate() +
        " " +
        kazakhMonths[date.getUTCMonth()],
      weekday: (date: Date) => kazakhWeekdays[date.getUTCDay()][1],
    };
  }
  const dayFormat = new Intl.DateTimeFormat(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const monthFormat = new Intl.DateTimeFormat(language, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const weekdayFormat = new Intl.DateTimeFormat(language, {
    weekday: "short",
    timeZone: "UTC",
  });
  return {
    month: monthFormat.format,
    day: dayFormat.format,
    weekday: weekdayFormat.format,
  };
}

export function formatOfferTime(date: Date, language: SupportedLocale): string {
  if (language !== "kk") return formatKazakhstanTime(date, language);
  const local = toKazakhstanDateTimeInput(date);
  const localDay = new Date(local.slice(0, 10) + "T12:00:00Z");
  return (
    offerCalendarLabels("kk").day(localDay) +
    ", " +
    local.slice(11) +
    " (Алматы уақыты)"
  );
}
