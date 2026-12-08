import { randomUUID } from "node:crypto";
import { db, pool } from "@/src/db/client";
import {
  demoEvents,
  type DemoEventKind,
  type DemoEventProperties,
} from "@/src/db/demo-schema";
import { isProductDemoDatabase } from "@/src/services/demo/environment";

const categories = [
  "design",
  "data",
  "programming",
  "languages",
  "other",
] as const;
const hour = 3_600_000;

async function seed() {
  if (!isProductDemoDatabase())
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
