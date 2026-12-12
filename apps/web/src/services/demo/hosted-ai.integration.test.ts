import { createHash, randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/src/db/schema";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { authUsers } from "@/src/db/auth-schema";
import { db, pool } from "@/src/db/client";
import { rateLimitCounters } from "@/src/db/schema";
import {
  canUseHostedLiveAi,
  reconcileHostedAiAttempt,
  reserveHostedAiAttempt,
} from "./hosted-ai";

describe.skipIf(!process.env.DATABASE_URL)(
  "hosted AI limits in PostgreSQL",
  () => {
    const day = new Date("2026-12-12T18:59:59.000Z");
    const nextDay = new Date("2026-12-12T19:00:00.000Z");
    const hash = (key: string) =>
      createHash("sha256").update(key).digest("hex");
    const shared = [
      hash("demo-ai-hosted-global:rr04"),
      hash("demo-ai-hosted-pilot:rr04"),
      hash("skillswap:rr04:hosted-ai-budget"),
    ];
    const fixtures = new Set<string>();
    const users = new Set<string>();

    function reserve(account: string, key: string, cap = 30, now = day) {
      fixtures.add(hash("demo-ai-hosted-account:" + account));
      fixtures.add(hash("demo-ai-hosted-duplicate:" + key));
      return reserveHostedAiAttempt(db, account, key, cap, now);
    }

    function settle() {
      return reconcileHostedAiAttempt(db, {
        prompt_tokens: 800,
        completion_tokens: 200,
        total_tokens: 1000,
        completion_tokens_details: { reasoning_tokens: 40, safety_tokens: 10 },
      });
    }

    afterEach(async () => {
      await db
        .delete(rateLimitCounters)
        .where(inArray(rateLimitCounters.keyHash, [...shared, ...fixtures]));
      fixtures.clear();
      if (users.size) {
        await db.delete(authUsers).where(inArray(authUsers.id, [...users]));
        users.clear();
      }
    });
    afterAll(() => pool.end());

    it("requires both an explicit eligible account and a verified identity", async () => {
      const verified = randomUUID();
      const pending = randomUUID();
      users.add(verified);
      users.add(pending);
      await db.insert(authUsers).values([
        {
          id: verified,
          name: "Synthetic verified student",
          email: verified + "@example.test",
          emailVerified: true,
        },
        {
          id: pending,
          name: "Synthetic unverified student",
          email: pending + "@example.test",
        },
      ]);
      await expect(canUseHostedLiveAi(verified, [])).resolves.toBe(false);
      await expect(canUseHostedLiveAi(pending, [pending])).resolves.toBe(false);
      await expect(canUseHostedLiveAi(verified, [verified])).resolves.toBe(
        true,
      );
    });

    it("reserves budget before concurrent calls and retains it when usage is unknown", async () => {
      const account = randomUUID();
      const admission = await Promise.all(
        Array.from({ length: 9 }, () => reserve(account, randomUUID(), 5)),
      );
      expect(admission.filter(Boolean)).toHaveLength(3);
      await reconcileHostedAiAttempt(db);
      await reconcileHostedAiAttempt(db, {
        prompt_tokens: 800,
        completion_tokens: 200,
      });
      await reconcileHostedAiAttempt(db, {
        prompt_tokens: 800,
        completion_tokens: 200,
        total_tokens: 1000,
        completion_tokens_details: { reasoning_tokens: 201 },
      });
      await expect(reserve(account, randomUUID(), 5)).resolves.toBe(false);
      const secondPool = new Pool({
        connectionString: process.env.DATABASE_URL,
      });
      try {
        const restarted = drizzle(secondPool, { schema });
        const reconnectAttempt = randomUUID();
        fixtures.add(hash("demo-ai-hosted-duplicate:" + reconnectAttempt));
        await expect(
          reserveHostedAiAttempt(
            restarted,
            account,
            reconnectAttempt,
            5,
            nextDay,
          ),
        ).resolves.toBe(false);
      } finally {
        await secondPool.end();
      }
      await settle();
      const attempt = randomUUID();
      const concurrent = await Promise.all([
        reserve(account, attempt, 5),
        reserve(account, attempt, 5),
      ]);
      expect(concurrent.filter(Boolean)).toHaveLength(1);
      await settle();
      await expect(reserve(account, randomUUID(), 5)).resolves.toBe(true);
      await settle();
      await expect(reserve(account, randomUUID(), 5, nextDay)).resolves.toBe(
        false,
      );
    });

    it("opens the account window at Almaty midnight without resetting the pilot cap", async () => {
      const account = randomUUID();
      for (let index = 0; index < 10; index++) {
        await expect(reserve(account, randomUUID())).resolves.toBe(true);
        await settle();
      }
      const sameRequest = randomUUID();
      await expect(reserve(account, sameRequest)).resolves.toBe(false);
      await expect(reserve(account, sameRequest, 30, nextDay)).resolves.toBe(
        true,
      );
      await settle();
      await expect(reserve(account, randomUUID(), 5, nextDay)).resolves.toBe(
        false,
      );
    });

    it("shares a maximum of 30 daily attempts across accounts", async () => {
      for (const account of Array.from({ length: 3 }, () => randomUUID())) {
        for (let index = 0; index < 10; index++) {
          await expect(reserve(account, randomUUID())).resolves.toBe(true);
          await settle();
        }
      }
      await expect(reserve(randomUUID(), randomUUID())).resolves.toBe(false);
      await expect(
        reserve(randomUUID(), randomUUID(), 30, nextDay),
      ).resolves.toBe(false);
    });
  },
);
