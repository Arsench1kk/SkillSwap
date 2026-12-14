import { createHash, randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/src/db/schema";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { authUsers } from "@/src/db/auth-schema";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { boardChange } from "@/src/contracts/learning-workspace";
import { demoAiJson } from "./deepseek";
import { readBoard, updateBoard } from "./study";
import { db, pool } from "@/src/db/client";
import { rateLimitCounters } from "@/src/db/schema";
import {
  canUseHostedLiveAi,
  reconcileHostedAiAttempt,
  releaseHostedUsage,
  reserveHostedUsage,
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

    it("admits verified accounts in the public cohort or explicit roster", async () => {
      const existing = randomUUID();
      const newVerified = randomUUID();
      const pending = randomUUID();
      const newAccountsSince = new Date("2026-12-12T06:54:03Z");
      users.add(existing);
      users.add(newVerified);
      users.add(pending);
      await db.insert(authUsers).values([
        {
          id: existing,
          name: "Existing verified student",
          email: existing + "@example.test",
          emailVerified: true,
          createdAt: new Date(newAccountsSince.getTime() - 1),
        },
        {
          id: newVerified,
          name: "New verified student",
          email: newVerified + "@example.test",
          emailVerified: true,
          createdAt: newAccountsSince,
        },
        {
          id: pending,
          name: "New unverified student",
          email: pending + "@example.test",
          createdAt: newAccountsSince,
        },
      ]);

      const cohort = { accounts: [], newAccountsSince };
      const product = { accounts: [], allVerified: true };
      await expect(canUseHostedLiveAi(existing, product)).resolves.toBe(true);
      await expect(canUseHostedLiveAi(pending, product)).resolves.toBe(false);
      await expect(canUseHostedLiveAi(newVerified, cohort)).resolves.toBe(true);
      await expect(canUseHostedLiveAi(existing, cohort)).resolves.toBe(false);
      await expect(canUseHostedLiveAi(pending, cohort)).resolves.toBe(false);
      await expect(canUseHostedLiveAi(randomUUID(), cohort)).resolves.toBe(
        false,
      );
      await expect(
        canUseHostedLiveAi(newVerified, { accounts: [] }),
      ).resolves.toBe(false);
      await expect(
        canUseHostedLiveAi(pending, { accounts: [pending] }),
      ).resolves.toBe(false);
      await expect(
        canUseHostedLiveAi(existing, { accounts: [existing] }),
      ).resolves.toBe(true);
    });

    it("leaves existing budget and manual Board editing independent of selective Live", async () => {
      const learner = randomUUID();
      const partner = randomUUID();
      users.add(learner);
      users.add(partner);
      await db.insert(authUsers).values(
        [learner, partner].map((id) => ({
          id,
          name: "Board participant",
          email: id + "@example.test",
          emailVerified: true,
        })),
      );
      const ref = { exchange: randomUUID(), lesson: randomUUID() };
      await db.insert(demoAgreements).values({
        id: ref.exchange,
        initiatorId: learner,
        partnerId: partner,
        initiatorName: "Learner",
        partnerName: "Partner",
        kind: "LESSON",
        status: "scheduled",
        goal: "Compare component variants",
        authorId: learner,
        cost: 100,
        expiresAt: nextDay,
        lessons: [
          {
            id: ref.lesson,
            skill: "Figma",
            startsAt: day.toISOString(),
            teacher: "partner",
            status: "scheduled",
          },
        ],
      });
      const config = {
        NODE_ENV: "production",
        SKILLSWAP_PRODUCT_DEMO: "true",
        SKILLSWAP_HOSTED_COURSE: "true",
        SKILLSWAP_DATA_ORIGIN: "real_pilot",
        SKILLSWAP_AI_MODE: "live",
        SKILLSWAP_HOSTED_AI_FEATURES: "match,learning-plan",
        SKILLSWAP_HOSTED_AI_ACCOUNT_IDS: learner,
        SKILLSWAP_HOSTED_AI_CALL_LIMIT: "20",
        AUTH_REQUIRE_EMAIL_VERIFICATION: "true",
        AUTH_DEV_SKIP_EMAIL_VERIFICATION: "false",
        BETTER_AUTH_SECRET: "test-only-placeholder".repeat(2),
        BETTER_AUTH_URL: "https://skillswap.example.test",
        NEXT_PUBLIC_APP_URL: "https://skillswap.example.test",
        DATABASE_URL: "postgres://fixture:fixture@postgres.example.test/course",
        SKILLSWAP_DATABASE_CA_FILE: "/fixture/rds-ca.pem",
        AUTH_EMAIL_FROM: "no-reply@example.test",
        DEEPSEEK_API_KEY: "mock-only",
        RESEND_API_KEY: "mock-only",
      };
      const provider = vi
        .fn()
        .mockRejectedValue(new Error("Unexpected provider call"));
      try {
        await expect(reserve(learner, randomUUID(), 20)).resolves.toBe(true);
        await settle();
        const counters = () =>
          db
            .select()
            .from(rateLimitCounters)
            .where(
              inArray(rateLimitCounters.keyHash, [...shared, ...fixtures]),
            );
        const before = await counters();
        expect(before).toHaveLength(5);
        for (const [name, value] of Object.entries(config))
          vi.stubEnv(name, value);
        vi.stubGlobal("fetch", provider);

        await expect(
          demoAiJson({
            flow: "companion",
            accountId: learner,
            mode: "live",
            locale: "en",
            instruction: "Generate a diagram.",
            data: { goal: "A practice diagram" },
            schema: boardChange,
          }),
        ).resolves.toEqual({ mode: "local", fallback: "configuration" });

        const first = boardChange.parse({
          id: randomUUID(),
          version: 0,
          object: {
            kind: "sticky",
            x: 0,
            y: 0,
            width: 96,
            height: 48,
            color: "blue",
            stroke: 1,
            text: "Default",
          },
        });
        await expect(updateBoard(learner, ref, [first])).resolves.toMatchObject(
          { conflict: false },
        );
        await expect(readBoard(partner, ref)).resolves.toMatchObject({
          editable: true,
          entries: [{ ...first, version: 1 }],
        });
        const edited = boardChange.parse({
          ...first,
          version: 1,
          object: { ...first.object, text: "Hover" },
        });
        await expect(
          updateBoard(partner, ref, [edited]),
        ).resolves.toMatchObject({ conflict: false });
        await expect(readBoard(learner, ref)).resolves.toMatchObject({
          editable: true,
          entries: [{ ...edited, version: 2 }],
        });
        expect(provider).not.toHaveBeenCalled();
        expect(await counters()).toEqual(expect.arrayContaining(before));
        expect(await counters()).toHaveLength(before.length);
      } finally {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        await db
          .delete(demoAgreements)
          .where(eq(demoAgreements.id, ref.exchange));
      }
    });

    it("preserves accrued usage and enforces atomic per-account concurrency on product policy", async () => {
      const account = randomUUID();
      const policy = { kind: "product" } as const;
      const at = new Date("2026-12-12T11:00:00Z");
      for (const scope of [
        "demo-ai-hosted-account",
        "demo-ai-hosted-minute",
        "demo-ai-hosted-lease",
      ]) {
        fixtures.add(hash(scope + ":" + account));
      }
      const historical = {
        keyHash: shared[1],
        windowStartedAt: new Date(0),
        count: 20,
        expiresAt: new Date("2100-01-01"),
      };
      await db.insert(rateLimitCounters).values(historical);
      const results = await Promise.all(
        Array.from({ length: 4 }, () =>
          reserveHostedUsage(db, account, randomUUID(), policy, 650, at),
        ),
      );
      const [active] = results.filter((result) => result.allowed);
      expect(results.filter((result) => result.allowed)).toHaveLength(1);
      expect(results.filter((result) => !result.allowed)).toEqual(
        Array(3).fill({ allowed: false, reason: "busy" }),
      );
      if (!active?.lease) throw new Error("Missing account lease");
      await releaseHostedUsage(db, account, active.lease);
      await settle();
      for (let index = 0; index < 5; index++) {
        const result = await reserveHostedUsage(
          db,
          account,
          randomUUID(),
          policy,
          650,
          at,
        );
        if (!result.allowed || !result.lease)
          throw new Error("Unexpected product limit");
        await releaseHostedUsage(db, account, result.lease);
        await settle();
      }
      await expect(
        reserveHostedUsage(db, account, randomUUID(), policy, 650, at),
      ).resolves.toEqual({ allowed: false, reason: "rate" });
      const [unchanged] = await db
        .select()
        .from(rateLimitCounters)
        .where(eq(rateLimitCounters.keyHash, shared[1]));
      expect(unchanged).toMatchObject(historical);
    });

    it("uses existing daily key and $20 balance with Almaty rollover", async () => {
      const account = randomUUID();
      const policy = { kind: "product" } as const;
      const dailyKey = hash("demo-ai-hosted-account:" + account);
      for (const scope of [
        "demo-ai-hosted-account",
        "demo-ai-hosted-minute",
        "demo-ai-hosted-lease",
      ]) {
        fixtures.add(hash(scope + ":" + account));
      }
      await db.insert(rateLimitCounters).values([
        {
          keyHash: dailyKey,
          windowStartedAt: new Date("2026-12-11T19:00:00Z"),
          count: 100,
          expiresAt: nextDay,
        },
        {
          keyHash: shared[2],
          windowStartedAt: new Date(0),
          count: 196_000_000,
          expiresAt: new Date("2100-01-01"),
        },
      ]);
      await expect(
        reserveHostedUsage(db, account, randomUUID(), policy, 650, day),
      ).resolves.toEqual({ allowed: false, reason: "daily" });
      const opened = await reserveHostedUsage(
        db,
        account,
        randomUUID(),
        policy,
        650,
        nextDay,
      );
      if (!opened.allowed || !opened.lease)
        throw new Error("Midnight did not restore daily allowance");
      await releaseHostedUsage(db, account, opened.lease);
      await expect(
        reserveHostedUsage(db, account, randomUUID(), policy, 650, nextDay),
      ).resolves.toEqual({ allowed: false, reason: "budget" });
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
