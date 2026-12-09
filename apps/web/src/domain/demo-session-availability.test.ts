import { describe, expect, it } from "vitest";
import {
  fitsDemoAvailability,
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
