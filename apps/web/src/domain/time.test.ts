import { describe, expect, it } from "vitest";
import {
  formatKazakhstanTime,
  kazakhstanLocalTimeToUtc,
  toKazakhstanDateTimeInput,
  toUtc,
} from "./time";

describe("Kazakhstan time helpers", () => {
  it("formats the same UTC instant in Almaty time with a localized zone label", () => {
    const instant = new Date("2026-10-20T09:00:00.000Z");
    expect(formatKazakhstanTime(instant, "en")).toMatch(/14:00.*Almaty time/);
    expect(formatKazakhstanTime(instant, "ru")).toMatch(/время Алматы/);
    expect(formatKazakhstanTime(instant, "kk")).toMatch(/Алматы уақыты/);
  });

  it("formats Kazakh dates without relying on the browser's ICU data", () => {
    // Every month and weekday, compared with Node's full ICU where available.
    for (let day = 0; day < 366; day += 1) {
      const instant = new Date(Date.UTC(2026, 0, 1, 19, 5) + day * 86_400_000);
      const full = new Intl.DateTimeFormat("kk", {
        timeZone: "Asia/Almaty",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(instant);
      const expected = full.startsWith("M")
        ? expect.stringMatching(
            /^\d{1,2} [а-яәіңғүұқөһ]+\., [а-яә]{2}, \d{2}:\d{2} /,
          )
        : `${full} (Алматы уақыты)`;
      expect(formatKazakhstanTime(instant, "kk")).toEqual(expected);
    }
    expect(
      formatKazakhstanTime(new Date("2026-12-11T07:58:00.000Z"), "kk"),
    ).toBe("11 жел., жм, 12:58 (Алматы уақыты)");
  });

  it("keeps the instant in UTC and rejects invalid dates", () => {
    const instant = new Date("2026-10-20T09:00:00.000Z");
    expect(toUtc(instant).toISOString()).toBe(instant.toISOString());
    expect(() => toUtc(new Date("invalid"))).toThrow("Invalid date");
  });

  it("converts Almaty wall-clock values to UTC", () => {
    expect(kazakhstanLocalTimeToUtc("2026-10-22T18:00")?.toISOString()).toBe(
      "2026-10-22T13:00:00.000Z",
    );
    expect(kazakhstanLocalTimeToUtc("not-a-date")).toBeNull();
    expect(kazakhstanLocalTimeToUtc("2026-02-31T18:00")).toBeNull();
    expect(
      toKazakhstanDateTimeInput(new Date("2026-10-22T13:00:00.000Z")),
    ).toBe("2026-10-22T18:00");
  });
});
