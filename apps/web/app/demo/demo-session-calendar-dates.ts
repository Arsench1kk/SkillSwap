import {
  toKazakhstanDateTimeInput,
  type SupportedLocale,
} from "@/src/domain/time";
import { offerCalendarLabels } from "./demo-offer-calendar";

const dayMs = 86_400_000;
export const calendarDay = (date: Date) => date.toISOString().slice(0, 10);
export const dayAt = (key: string) => new Date(key + "T12:00:00Z");
export const dateAt = (date: Date, offset: number) =>
  new Date(date.getTime() + offset * dayMs);

export function weekOf(date: Date) {
  const first = dateAt(date, -((date.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => dateAt(first, index));
}

// Preserve D4's Monday-first calendar and local wall-time conversion (#93).
// This history view deliberately has no restriction on selecting older dates.
export function monthOf(date: Date) {
  const first = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12),
  );
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 12),
  );
  const week = weekOf(first);
  const days = Math.round((last.getTime() - week[0].getTime()) / dayMs) + 1;
  return Array.from({ length: Math.ceil(days / 7) * 7 }, (_, index) =>
    dateAt(week[0], index),
  );
}

export function shiftMonth(date: Date, offset: number) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1, 12),
  );
}

export function almatySlot(iso: string) {
  const [day, time] = toKazakhstanDateTimeInput(new Date(iso)).split("T");
  const [hour, minute] = time.split(":").map(Number);
  return { day, time, minute: hour * 60 + minute };
}

export function periodLabel(
  view: "agenda" | "day" | "week" | "month",
  date: Date,
  locale: SupportedLocale,
) {
  const labels = offerCalendarLabels(locale);
  if (view === "week") {
    const days = weekOf(date);
    if (locale !== "kk") {
      return new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).formatRange(days[0], days[6]);
    }
    const first = days[0].getUTCDate();
    const last = days[6].getUTCDate();
    return days[0].getUTCMonth() === days[6].getUTCMonth()
      ? `${first}–${last} ${labels.month(date)}`
      : `${first} ${labels.month(days[0])} – ${last} ${labels.month(days[6])}`;
  }
  return view === "month" ? labels.month(date) : labels.day(date);
}
