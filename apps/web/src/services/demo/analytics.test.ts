import { describe, expect, it } from "vitest";
import { aggregateAnalytics } from "./analytics";

type Event = Parameters<typeof aggregateAnalytics>[0][number];
const now = new Date("2026-12-16T12:00:00Z");
const filters = {
  dataset: "observed_demo",
  days: "30",
} as const;

function fixture() {
  const events: Event[] = [];
  function add(
    eventName: Event["eventName"],
    actorProfileId: Event["actorProfileId"],
    timestamp: string,
    properties: Event["properties"] = {},
  ) {
    events.push({
      id: String(events.length),
      eventName,
      actorProfileId,
      occurredAt: new Date(timestamp),
      properties,
    });
  }
  return { events, add };
}

describe("demo analytics activity and outcomes", () => {
  it("counts distinct successful learners in the confirmation week after rating", () => {
    const { events, add } = fixture();
    add("session_confirmed", "a", "2026-12-08T09:00:00Z", {
      sessionId: "early",
    });
    add("feedback_submitted", "a", "2026-12-11T09:00:00Z", {
      sessionId: "early",
      reviewerRole: "learner",
      usefulScore: 4,
      trustScore: 5,
    });
    add("session_confirmed", "a", "2026-12-10T10:00:00Z", {
      sessionId: "later",
    });
    add("feedback_submitted", "a", "2026-12-10T10:30:00Z", {
      sessionId: "later",
      reviewerRole: "learner",
      usefulScore: 5,
      trustScore: 4,
    });
    add("session_confirmed", "a", "2026-12-12T10:00:00Z", {
      sessionId: "repeat",
    });
    add("feedback_submitted", "a", "2026-12-12T10:30:00Z", {
      sessionId: "repeat",
      reviewerRole: "learner",
      usefulScore: 5,
      trustScore: 3,
    });
    add("session_confirmed", "b", "2026-12-13T10:00:00Z", {
      sessionId: "unrated",
    });
    add("feedback_submitted", "c", "2026-12-13T11:30:00Z", {
      sessionId: "unrated",
      reviewerRole: "teacher",
      usefulScore: 5,
      trustScore: 5,
    });

    const report = aggregateAnalytics(events, filters, now);
    expect(report.learnerTrend.map(({ count }) => count)).toEqual([
      0, 0, 0, 1, 1,
    ]);
    expect(report.kpis).toMatchObject({
      weeklySuccessfulLearners: 1,
      confirmedLessons: 4,
      feedbackCoverage: 0.75,
    });
    expect(report.quality.distribution).toEqual([
      { score: 1, usefulness: 0, trust: 0 },
      { score: 2, usefulness: 0, trust: 0 },
      { score: 3, usefulness: 0, trust: 1 },
      { score: 4, usefulness: 1, trust: 1 },
      { score: 5, usefulness: 2, trust: 1 },
    ]);
  });

  it("counts only distinct verified no-show evidence and excludes disputes and ordinary cancellation", () => {
    const { events, add } = fixture();
    add("session_confirmed", "a", "2026-12-14T10:00:00Z", {
      sessionId: "confirmed",
    });
    add("session_no_show_verified", "admin", "2026-12-14T11:00:00Z", {
      sessionId: "missed",
    });
    add("session_no_show_verified", "admin", "2026-12-14T11:01:00Z", {
      sessionId: "missed",
    });
    add("session_no_show_verified", "admin", "2026-12-14T11:02:00Z", {
      sessionId: "confirmed",
    });
    add("dispute_opened", "a", "2026-12-14T12:00:00Z", {
      sessionId: "dispute",
    });
    add("dispute_resolved", "admin", "2026-12-14T13:00:00Z", {
      sessionId: "dispute",
      reason: "refund_all",
    });
    add("exchange_cancelled", "a", "2026-12-14T14:00:00Z", {
      sessionId: "cancelled",
    });
    expect(aggregateAnalytics(events, filters, now).outcomes).toMatchObject({
      verifiedMissed: 1,
      verifiedAttendance: 2,
      noShowRate: 0.5,
    });
    expect(aggregateAnalytics([], filters, now).outcomes.noShowRate).toBeNull();
  });

  it("attributes both attendance outcomes to the offer creator under a signup source filter", () => {
    const { events, add } = fixture();
    const shown = { agreementId: "exchange-a", sessionId: "shown" };
    const missed = { agreementId: "exchange-b", sessionId: "missed" };
    add("signup_completed", "initiator", "2026-12-08T10:00:00Z", {
      source: "referral",
    });
    add("signup_completed", "learner", "2026-12-08T11:00:00Z", {
      source: "direct",
    });
    add("offer_sent", "initiator", "2026-12-10T10:00:00Z", shown);
    add("offer_sent", "initiator", "2026-12-12T10:00:00Z", missed);
    add("session_confirmed", "learner", "2026-12-14T10:00:00Z", shown);
    add("session_no_show_verified", "admin", "2026-12-15T10:00:00Z", missed);
    expect(
      aggregateAnalytics(events, { ...filters, source: "referral" }, now)
        .outcomes,
    ).toMatchObject({
      verifiedMissed: 1,
      verifiedAttendance: 2,
      noShowRate: 0.5,
    });
    expect(
      aggregateAnalytics(events, { ...filters, source: "direct" }, now).outcomes
        .noShowRate,
    ).toBeNull();
  });

  it("uses separate eligibility windows for D7 and W1", () => {
    const { events, add } = fixture();
    add("signup_completed", "older", "2026-12-01T00:00:00Z");
    add("offer_sent", "older", "2026-12-08T00:00:00Z");
    add("signup_completed", "newer", "2026-12-08T00:00:00Z");
    add("offer_sent", "newer", "2026-12-15T00:00:00Z");
    add("signup_completed", "too-new", "2026-12-15T00:00:00Z");

    expect(aggregateAnalytics(events, filters, now).retention[0]).toEqual({
      cohort: "signup",
      size: 3,
      d7: 1,
      w1: 1,
      daySeven: { eligible: 2, returned: 2, rate: 1 },
      nextWeek: { eligible: 1, returned: 1, rate: 1 },
    });
  });

  it("keeps checkout outcomes and SC issuance distinct from simulated payment volume", () => {
    const { events, add } = fixture();
    add("coins_issued", "a", "2026-11-01T10:00:00Z", {
      reason: "welcome",
      amount: 300,
    });
    add("topup_started", "a", "2026-12-14T10:00:00Z");
    add("topup_failed", "a", "2026-12-14T11:00:00Z", {
      reason: "failed",
      amountKzt: 500,
    });
    add("topup_started", "a", "2026-12-14T12:00:00Z");
    add("topup_succeeded", "a", "2026-12-14T12:01:00Z", { amountKzt: 500 });
    add("coins_issued", "a", "2026-12-14T12:01:00Z", {
      reason: "topup_succeeded",
      amount: 100,
    });
    add("topup_started", "b", "2026-12-14T13:00:00Z");
    add("topup_failed", "b", "2026-12-14T13:05:00Z", {
      reason: "cancelled",
      amountKzt: 1_500,
    });
    add("coins_transferred", "a", "2026-12-14T15:00:00Z", {
      amount: 100,
      incoming: true,
      reason: "lesson_transfer",
    });
    add("coins_transferred", "b", "2026-12-14T15:00:00Z", {
      amount: 100,
      incoming: false,
      reason: "lesson_transfer",
    });

    const { growth, wallet } = aggregateAnalytics(events, filters, now);
    expect(growth).toMatchObject({
      topupStarted: 2,
      topupSucceeded: 1,
      topupConversion: 0.5,
      checkoutOrders: { started: 3, succeeded: 1, failed: 1, cancelled: 1 },
      simulatedKzt: 500,
    });
    expect(wallet).toMatchObject({
      opening: 300,
      issued: 100,
      closing: 400,
      transfers: 100,
    });
    expect(
      wallet.issuance.find(({ reason }) => reason === "topup_succeeded")?.coins,
    ).toBe(100);
  });
});
