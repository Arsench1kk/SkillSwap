import { describe, expect, it } from "vitest";
import {
  demoLessonDurationMs,
  fitsDemoAvailability,
  getDemoLessonOpenings,
  overlapsDemoLesson,
  suggestDemoLessonTimes,
} from "./demo-session-availability";

const first = [{ day: "mon", start: "17:00", end: "19:00" }] as const;
const second = [{ day: "mon", start: "18:00", end: "20:00" }] as const;

describe("shared lesson availability", () => {
  it("requires the entire lesson to fit each participant's Kazakhstan window", () => {
    const schedules = [[...first], [...second]];
    expect(
      fitsDemoAvailability(new Date("2026-12-07T13:15:00Z"), schedules),
    ).toBe(true);
    expect(
      fitsDemoAvailability(new Date("2026-12-07T13:15:01Z"), schedules),
    ).toBe(false);
    expect(
      fitsDemoAvailability(new Date("2026-12-07T12:59:00Z"), schedules),
    ).toBe(false);
    expect(
      fitsDemoAvailability(new Date("2026-12-08T13:15:00Z"), schedules),
    ).toBe(false);
  });

  it("publishes future five-minute choices without bookable conflicts", () => {
    const now = new Date("2026-12-06T18:31:00Z");
    const midnight = [{ day: "mon", start: "00:00", end: "01:30" }] as const;
    const busy = Date.parse("2026-12-06T20:00:00Z");
    const { slotOptions, exceptionSlotOptions } = getDemoLessonOpenings(
      [[...midnight], [...midnight]],
      [busy],
      now,
    );
    expect(slotOptions).toContain("2026-12-06T19:15:00.000Z");
    expect(slotOptions).not.toContain("2026-12-06T19:20:00.000Z");
    expect(exceptionSlotOptions).not.toContain("2026-12-06T19:20:00.000Z");
    expect(exceptionSlotOptions[0]).toBe("2026-12-06T18:35:00.000Z");
    expect(new Set(slotOptions).size).toBe(slotOptions.length);
  });

  it("distinguishes short overlaps and an empty schedule from an occupied booking window", () => {
    const now = new Date("2026-12-06T18:31:00Z");
    const short = [{ day: "mon", start: "18:30", end: "20:00" }] as const;
    for (const partner of [[...short], []]) {
      const openings = getDemoLessonOpenings([[...first], partner], [], now);
      expect(openings.slotOptions).toEqual([]);
      expect(openings.exceptionSlotOptions.length).toBeGreaterThan(0);
    }
    const busy = Array.from(
      { length: (14 * 24 * 60) / 45 },
      (_, index) => now.getTime() + index * demoLessonDurationMs,
    );
    expect(getDemoLessonOpenings([[...first], [...first]], busy, now)).toEqual({
      slotOptions: [],
      exceptionSlotOptions: [],
    });
  });

  it("uses the local weekday near midnight and excludes overlapping lessons", () => {
    const midnight = [{ day: "mon", start: "00:00", end: "01:15" }] as const;
    const now = new Date("2026-12-06T18:30:00Z");
    const busy = Date.parse("2026-12-06T19:45:00Z");
    const suggestions = suggestDemoLessonTimes(
      [...midnight],
      [...midnight],
      [busy],
      now,
    );
    expect(suggestions.slice(0, 2)).toEqual([
      "2026-12-06T19:00:00.000Z",
      "2026-12-13T19:00:00.000Z",
    ]);
    expect(overlapsDemoLesson(Date.parse(suggestions[0]), busy)).toBe(false);
    expect(overlapsDemoLesson(Date.parse(suggestions[0]) + 1, busy)).toBe(true);
  });
});
