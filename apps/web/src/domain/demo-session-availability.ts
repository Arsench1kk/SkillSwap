import { exchangeRules } from "@/src/contracts/demo-exchanges";
import {
  demoWeekdays,
  type DemoProfileInput,
} from "@/src/contracts/demo-profile";
import {
  kazakhstanLocalTimeToUtc,
  toKazakhstanDateInput,
} from "@/src/domain/time";

type WeeklyAvailability = DemoProfileInput["availability"];
type BusyStart = number;

export const demoLessonDurationMs = exchangeRules.minutes * 60_000;

function localDay(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return demoWeekdays[(day + 6) % 7];
}

function dailyWindows(date: string, availability: WeeklyAvailability) {
  const weekday = localDay(date);
  return availability
    .filter(({ day }) => day === weekday)
    .map(({ start, end }) => ({
      start: kazakhstanLocalTimeToUtc(`${date}T${start}`)!.getTime(),
      end: kazakhstanLocalTimeToUtc(`${date}T${end}`)!.getTime(),
    }));
}

export function fitsDemoAvailability(
  startsAt: Date,
  participantSchedules: readonly WeeklyAvailability[],
) {
  const start = startsAt.getTime();
  if (!Number.isFinite(start)) return false;
  const localDate = toKazakhstanDateInput(startsAt);
  return participantSchedules.every((availability) =>
    dailyWindows(localDate, availability).some(
      (window) =>
        start >= window.start && start + demoLessonDurationMs <= window.end,
    ),
  );
}

export function overlapsDemoLesson(startsAt: number, bookedAt: BusyStart) {
  return Math.abs(startsAt - bookedAt) < demoLessonDurationMs;
}

export function suggestDemoLessonTimes(
  first: WeeklyAvailability,
  second: WeeklyAvailability,
  busy: readonly BusyStart[],
  now: Date,
) {
  const absoluteNow = now.getTime();
  const localDate = toKazakhstanDateInput(now);
  const currentDay = Date.parse(`${localDate}T00:00:00Z`);
  const limit = absoluteNow + exchangeRules.fulfillmentHours * 3_600_000;
  const step = 15 * 60_000;
  const suggestions = new Set<number>();
  // Search by Kazakhstan calendar day so spans near UTC midnight use the correct weekday.
  for (let day = 0; day <= exchangeRules.fulfillmentHours / 24; day++) {
    const date = new Date(currentDay + day * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const firstWindows = dailyWindows(date, first);
    const secondWindows = dailyWindows(date, second);
    for (const own of firstWindows) {
      for (const peer of secondWindows) {
        const start = Math.max(own.start, peer.start);
        const end = Math.min(own.end, peer.end, limit);
        for (
          let slot = start;
          slot + demoLessonDurationMs <= end;
          slot += step
        ) {
          if (
            slot > absoluteNow &&
            !busy.some((booked) => overlapsDemoLesson(slot, booked))
          )
            suggestions.add(slot);
        }
      }
    }
  }
  return [...suggestions]
    .sort((a, b) => a - b)
    .map((slot) => new Date(slot).toISOString());
}

export function getDemoLessonOpenings(
  schedules: readonly WeeklyAvailability[],
  busy: readonly BusyStart[],
  now: Date,
) {
  const instant = now.getTime();
  const localDate = toKazakhstanDateInput(now);
  const dayStart = kazakhstanLocalTimeToUtc(localDate + "T00:00")!.getTime();
  const limit =
    instant + exchangeRules.fulfillmentHours * 3_600_000 - demoLessonDurationMs;
  const relevant = busy.filter(
    (start) =>
      start >= instant - demoLessonDurationMs &&
      start <= limit + demoLessonDurationMs,
  );
  const step = 5 * 60_000;
  const slotOptions: string[] = [];
  const exceptionSlotOptions: string[] = [];
  for (let midnight = dayStart; midnight <= limit; midnight += 86_400_000) {
    const day = toKazakhstanDateInput(new Date(midnight));
    const windows = schedules.map((availability) =>
      dailyWindows(day, availability),
    );
    const first = Math.max(midnight, (Math.floor(instant / step) + 1) * step);
    for (
      let time = first;
      time < midnight + 86_400_000 && time <= limit;
      time += step
    ) {
      if (relevant.some((booked) => overlapsDemoLesson(time, booked))) continue;
      const normal = windows.every((ranges) =>
        ranges.some(
          ({ start, end }) =>
            time >= start && time + demoLessonDurationMs <= end,
        ),
      );
      (normal ? slotOptions : exceptionSlotOptions).push(
        new Date(time).toISOString(),
      );
    }
  }
  return { slotOptions, exceptionSlotOptions };
}
