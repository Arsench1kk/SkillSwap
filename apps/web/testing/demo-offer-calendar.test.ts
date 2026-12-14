import { describe, expect, it } from "vitest";
import { toKazakhstanDateTimeInput } from "@/src/domain/time";
import {
  isOfferSlotAvailable,
  offerCalendarLabels,
  offerLatestStartOffsetMs,
} from "../app/demo/demo-offer-calendar";

const now = Date.parse("2026-12-31T18:00:00Z");
const slot = (minutes: number, exception = false) => {
  const startsAt = now + minutes * 60_000;
  return {
    startsAt,
    local: toKazakhstanDateTimeInput(new Date(startsAt)),
    exception,
  };
};

describe("offer calendar availability", () => {
  it("keeps exactly one compatible shared slot and reveals another only with consent", () => {
    const choices = [slot(90), slot(95, true), slot(100)];
    const remaining = (first: number, consent: boolean) =>
      choices.filter((choice) =>
        isOfferSlotAvailable(choice, now, consent, slot(first).startsAt),
      );
    expect(remaining(55, false)).toEqual([slot(100)]);
    expect(remaining(60, false)).toEqual([]);
    expect(remaining(50, true)).toEqual([slot(95, true), slot(100)]);
  });

  it("keeps Almaty month boundaries, future times, and the end of the booking window", () => {
    expect(slot(60).local).toBe("2027-01-01T00:00");
    expect(offerCalendarLabels("kk").month(new Date("2027-01-01"))).toBe(
      "қаңтар 2027",
    );
    expect(isOfferSlotAvailable(slot(0), now, true)).toBe(false);
    const last = offerLatestStartOffsetMs / 60_000;
    expect(isOfferSlotAvailable(slot(last), now, true)).toBe(true);
    expect(isOfferSlotAvailable(slot(last + 5), now, true)).toBe(false);
  });
});
