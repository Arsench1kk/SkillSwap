import { randomUUID } from "node:crypto";
import { db, pool } from "@/src/db/client";
import {
  demoEvents,
  type DemoEventKind,
  type DemoEventProperties,
} from "@/src/db/demo-schema";
import { isRehearsalDemoDatabase } from "@/src/services/demo/environment";

const categories = [
  "design",
  "data",
  "programming",
  "languages",
  "other",
] as const;
const hour = 3_600_000;

async function seed() {
  if (!isRehearsalDemoDatabase())
    throw new Error("Use an explicitly enabled isolated demo database.");
  const anchor = Math.floor(Date.now() / (24 * hour)) * 24 * hour;
  const rows: (typeof demoEvents.$inferInsert)[] = [];
  for (let index = 0; index < 44; index += 1) {
    const kind = index % 3 === 0 ? "LESSON" : "SWAP";
    const category = categories[index % categories.length];
    const source = index % 5 === 1 ? "referral" : "direct";
    const actor = randomUUID();
    const agreementId = randomUUID();
    const matchRequestId = randomUUID();
    const origin = anchor - (54 - index) * 24 * hour;
    let ordinal = 0;
    const add = (
      name: DemoEventKind,
      offset: number,
      properties: DemoEventProperties = {},
    ) => {
      rows.push({
        operationKey: `synthetic-v1:${index}:${ordinal++}`,
        dataset: "synthetic_history",
        actorProfileId: actor,
        eventName: name,
        occurredAt: new Date(origin + offset * hour),
        properties,
      });
    };
    const agreement = { agreementId, category, offerKind: kind } as const;
    add("signup_completed", 0, { source });
    add("coins_issued", 0, { amount: 300, reason: "welcome" });
    if (source === "referral") add("referral_attributed", 0);
    if (index % 6 === 0) continue;
    add("onboarding_completed", 1, { category });
    add("coins_issued", 1, { amount: 20, reason: "profile_reward" });
    add("search_performed", 2, { resultCount: 2, category });
    add("match_requested", 3, { matchRequestId, category });
    add("match_results_shown", 3, {
      matchRequestId,
      resultCount: index % 8 === 0 ? 0 : 2,
      mutualCount: kind === "SWAP" && index % 8 !== 0 ? 1 : 0,
      category,
    });
    if (index % 8 === 0 || index % 10 === 0) continue;
    add("match_selected", 4, { matchRequestId, category, offerKind: kind });
    add("offer_sent", 5, agreement);
    if (index % 7 === 0) {
      add("offer_declined", 8, agreement);
      continue;
    }
    add("offer_accepted", 10, agreement);
    add("coins_reserved", 10, { ...agreement, amount: 100, reason: "reserve" });
    const lesson = { ...agreement, sessionId: randomUUID() };
    add("session_scheduled", 10, lesson);
    if (index % 11 === 0) {
      add("dispute_opened", 36, agreement);
      add("dispute_resolved", 48, { ...agreement, reason: "refund_all" });
      add("coins_released", 48, {
        ...agreement,
        amount: 100,
        reason: "release",
      });
      continue;
    }
    add("session_started", 15, lesson);
    add("session_confirmed", 16, lesson);
    if (kind === "SWAP") {
      const reciprocal = { ...agreement, sessionId: randomUUID() };
      add("session_scheduled", 10, reciprocal);
      add("session_started", 19, reciprocal);
      add("session_confirmed", 20, reciprocal);
      add("coins_released", 20, { ...agreement, amount: 100 });
      add("coins_issued", 20, {
        ...agreement,
        amount: 10,
        reason: "swap_bonus",
      });
    } else {
      add("coins_transferred", 16, {
        ...agreement,
        amount: 100,
        reason: "lesson_transfer",
        incoming: true,
      });
    }
    add("exchange_completed", 20, agreement);
    if (index % 4 !== 0)
      add("feedback_submitted", 25, {
        ...lesson,
        reviewerRole: "learner",
        usefulScore: index % 5 === 0 ? 3 : 5,
        trustScore: 4,
      });
    if (source === "referral") {
      add("referral_qualified", 25);
      add("reward_claimed", 25, { amount: 50, reason: "referral" });
      add("coins_issued", 25, { amount: 50, reason: "referral_reward" });
    }
    if (index % 7 === 3) {
      add("topup_started", 26, { amount: 100, amountKzt: 500 });
      add("topup_succeeded", 26, { amount: 100, amountKzt: 500 });
      add("coins_issued", 26, { amount: 100, reason: "topup_succeeded" });
    }
    if (index % 3 === 1)
      add("search_performed", 7 * 24 + 2, { resultCount: 2, category });
  }
  // Separate operation keys extend installations seeded before the analytics
  // expansion without mutating the earlier synthetic cohort.
  const recent = [
    { age: 2, rating: 5, trust: 5, checkout: "succeeded" },
    { age: 4, rating: 3, trust: 4, checkout: "failed" },
    { age: 6, rating: 5, trust: 4, checkout: "cancelled" },
    { age: 9, rating: 4, trust: 5, checkout: "succeeded" },
    { age: 16, rating: 2, trust: 3, checkout: null },
    { age: 22, rating: 4, trust: 4, checkout: null },
    { age: 31, rating: null, trust: null, checkout: null },
    { age: 42, rating: 1, trust: 2, checkout: null },
  ] as const;
  recent.forEach(({ age, rating, trust, checkout }, index) => {
    const actor = randomUUID();
    const subject = {
      agreementId: randomUUID(),
      sessionId: randomUUID(),
      offerKind: "LESSON",
      category: categories[index % categories.length],
    } as const;
    const origin = anchor - age * 24 * hour;
    const source = index % 4 === 0 ? "referral" : "direct";
    let ordinal = 0;
    const add = (
      eventName: DemoEventKind,
      offset: number,
      properties: DemoEventProperties = {},
    ) =>
      rows.push({
        operationKey: `synthetic-v2:${index}:${ordinal++}`,
        dataset: "synthetic_history",
        actorProfileId: actor,
        eventName,
        occurredAt: new Date(origin + offset * hour),
        properties,
      });
    add("signup_completed", 0, { source });
    add("coins_issued", 0, { amount: 300, reason: "welcome" });
    if (source === "referral") add("referral_attributed", 0);
    add("onboarding_completed", 1);
    add("coins_issued", 1, { amount: 20, reason: "profile_reward" });
    add("search_performed", 2, { resultCount: 2, category: subject.category });
    add("offer_sent", 4, subject);
    add("offer_accepted", 5, subject);
    add("coins_reserved", 5, { ...subject, amount: 100, reason: "reserve" });
    add("session_scheduled", 5, subject);
    if (rating === null) {
      add("dispute_opened", 30, subject);
      add("session_no_show_verified", 35, subject);
      add("dispute_resolved", 35, { ...subject, reason: "refund_all" });
      add("coins_released", 35, { ...subject, amount: 100, reason: "release" });
      return;
    }
    add("session_started", 22, subject);
    add("session_confirmed", 23, subject);
    add("coins_transferred", 23, {
      ...subject,
      amount: 100,
      reason: "lesson_transfer",
      incoming: true,
    });
    add("exchange_completed", 23, subject);
    add("feedback_submitted", 26, {
      ...subject,
      reviewerRole: "learner",
      usefulScore: rating,
      trustScore: trust,
    });
    if (source === "referral") add("referral_qualified", 26, subject);
    if (checkout) {
      add("topup_started", 27, { amount: 100, amountKzt: 500 });
      if (checkout === "succeeded") {
        add("topup_succeeded", 28, {
          reason: "succeeded",
          amount: 100,
          amountKzt: 500,
        });
        add("coins_issued", 28, { amount: 100, reason: "topup_succeeded" });
      } else {
        add("topup_failed", 28, {
          reason: checkout,
          amount: 0,
          amountKzt: 500,
        });
      }
    }
  });
  const inserted = await db
    .insert(demoEvents)
    .values(rows)
    .onConflictDoNothing()
    .returning({ id: demoEvents.id });
  console.log(`Added ${inserted.length} labeled synthetic analytics events.`);
}

seed()
  .catch(() => {
    console.error("Could not seed the isolated analytics dataset.");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
