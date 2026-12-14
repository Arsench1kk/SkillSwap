import { createHash } from "node:crypto";
import { and, eq, lte, sql } from "drizzle-orm";
import { authUsers } from "@/src/db/auth-schema";
import { db } from "@/src/db/client";
import { rateLimitCounters } from "@/src/db/schema";
import { allowRateLimitedAttempt } from "@/src/domain/rate-limit";
import type { ApplicationDatabase } from "@/src/db/types";
import { isSafeLearningText } from "./deepseek-completion";
import type { HostedAiAccountAdmission, HostedUsagePolicy } from "./ai-mode";

export const deepSeekOutputLimit = 650;
export const deepSeekInteractiveOutputLimit = 1050;
const inputTokenCeiling = 1_100_000;
// Integer tenths of a micro-dollar, using the published Flash peak prices.
const inputTokenPrice = 3;
const outputTokenPrice = 12;
const smokeBudgetLimit = 10_000_000;
const productBudgetLimit = 200_000_000;
const productPerMinute = 6;
const accountLeaseMs = 45_000;
const worstCaseTariff = (maxOutput: number) =>
  inputTokenCeiling * inputTokenPrice + maxOutput * outputTokenPrice;
const budgetKey = createHash("sha256")
  .update("skillswap:rr04:hosted-ai-budget")
  .digest("hex");
const budgetStart = new Date(0);
const budgetExpiry = new Date("2100-01-01T00:00:00Z");

type ProductRejection = "busy" | "rate" | "daily" | "budget";
class HostedAiLimitReached extends Error {
  constructor(readonly reason: ProductRejection) {
    super(reason);
  }
}

type Attempt =
  | { allowed: true; lease?: Date }
  | { allowed: false; reason: ProductRejection };

function leaseKey(accountId: string) {
  return createHash("sha256")
    .update(`demo-ai-hosted-lease:${accountId}`)
    .digest("hex");
}

export function isSafeHostedAiContext(value: string): boolean {
  return (
    isSafeLearningText(value) &&
    !/(?:(?:\b(?:password|passphrase|passwd|access[_ -]?token|refresh[_ -]?token|api[_ -]?key|secret)|парол[ьяе]|құпия[ _-]?сөз)\s*["']?\s*[:=]|\b(?:bearer\s+\S+|sk-[a-z0-9_-]{12,}|gh[pousr]_[a-z0-9]{20,}|re_[a-z0-9_]{20,})|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i.test(
      value,
    )
  );
}

export async function canUseHostedLiveAi(
  accountId: string,
  { accounts, newAccountsSince, allVerified }: HostedAiAccountAdmission,
): Promise<boolean> {
  const listed = accounts.includes(accountId);
  if (!allVerified && !listed && !newAccountsSince) return false;
  const [account] = await db
    .select({
      verified: authUsers.emailVerified,
      createdAt: authUsers.createdAt,
    })
    .from(authUsers)
    .where(eq(authUsers.id, accountId))
    .limit(1);
  return Boolean(
    account?.verified &&
    (allVerified ||
      listed ||
      (newAccountsSince && account.createdAt >= newAccountsSince)),
  );
}

/** Preserve the historical smoke entry point and its original counter keys. */
export async function reserveHostedAiAttempt(
  database: ApplicationDatabase,
  accountId: string,
  requestKey: string,
  callLimit: number,
  now = new Date(),
): Promise<boolean> {
  const result = await reserveHostedUsage(
    database,
    accountId,
    requestKey,
    { kind: "smoke", callLimit },
    deepSeekOutputLimit,
    now,
  );
  return result.allowed;
}

/** Commit the account lease, quota counters and worst-case cost together. */
export async function reserveHostedUsage(
  database: ApplicationDatabase,
  accountId: string,
  requestKey: string,
  policy: HostedUsagePolicy,
  maxOutput: number,
  now = new Date(),
): Promise<Attempt> {
  const isProduct = policy.kind === "product";
  const reservedCost = worstCaseTariff(maxOutput);
  const budgetLimit = isProduct ? productBudgetLimit : smokeBudgetLimit;
  const lease = isProduct
    ? new Date(now.getTime() + accountLeaseMs)
    : undefined;
  try {
    await database.transaction(async (tx) => {
      if (lease) {
        const [locked] = await tx
          .insert(rateLimitCounters)
          .values({
            keyHash: leaseKey(accountId),
            windowStartedAt: budgetStart,
            expiresAt: lease,
          })
          .onConflictDoUpdate({
            target: [
              rateLimitCounters.keyHash,
              rateLimitCounters.windowStartedAt,
            ],
            set: { expiresAt: lease },
            where: lte(rateLimitCounters.expiresAt, now),
          })
          .returning({ id: rateLimitCounters.id });
        if (!locked) throw new HostedAiLimitReached("busy");
        if (
          !(await allowRateLimitedAttempt(
            tx,
            "demo-ai-hosted-minute",
            accountId,
            productPerMinute,
            now,
          ))
        ) {
          throw new HostedAiLimitReached("rate");
        }
      } else if (
        !(await allowRateLimitedAttempt(
          tx,
          "demo-ai-hosted-duplicate",
          requestKey,
          1,
          now,
        ))
      ) {
        throw new HostedAiLimitReached("rate");
      }

      if (
        !(await allowRateLimitedAttempt(
          tx,
          "demo-ai-hosted-account",
          accountId,
          isProduct ? 100 : 10,
          now,
        )) ||
        !(await allowRateLimitedAttempt(
          tx,
          "demo-ai-hosted-global",
          "rr04",
          isProduct ? 1000 : 30,
          now,
        )) ||
        (policy.kind === "smoke" &&
          !(await allowRateLimitedAttempt(
            tx,
            "demo-ai-hosted-pilot",
            "rr04",
            policy.callLimit,
            now,
          )))
      ) {
        throw new HostedAiLimitReached("daily");
      }

      const [budget] = await tx
        .insert(rateLimitCounters)
        .values({
          keyHash: budgetKey,
          windowStartedAt: budgetStart,
          count: reservedCost,
          expiresAt: budgetExpiry,
        })
        .onConflictDoUpdate({
          target: [
            rateLimitCounters.keyHash,
            rateLimitCounters.windowStartedAt,
          ],
          set: { count: sql`${rateLimitCounters.count} + ${reservedCost}` },
          where: lte(rateLimitCounters.count, budgetLimit - reservedCost),
        })
        .returning({ count: rateLimitCounters.count });
      if (!budget) throw new HostedAiLimitReached("budget");
    });
    return { allowed: true, lease };
  } catch (error) {
    if (error instanceof HostedAiLimitReached)
      return { allowed: false, reason: error.reason };
    throw error;
  }
}

/** A delayed request can release only its own lease. */
export async function releaseHostedUsage(
  database: ApplicationDatabase,
  accountId: string,
  lease: Date,
) {
  await database
    .delete(rateLimitCounters)
    .where(
      and(
        eq(rateLimitCounters.keyHash, leaseKey(accountId)),
        eq(rateLimitCounters.windowStartedAt, budgetStart),
        eq(rateLimitCounters.expiresAt, lease),
      ),
    );
}

/** Call once after a provider envelope. Retain the reserve when cost is unknown. */
export async function reconcileHostedAiAttempt(
  database: ApplicationDatabase,
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    completion_tokens_details?: {
      reasoning_tokens?: number;
      safety_tokens?: number;
    };
  },
  maxOutput = deepSeekOutputLimit,
): Promise<void> {
  const prompt = usage?.prompt_tokens;
  const output = usage?.completion_tokens;
  // DeepSeek reports reasoning and safety as a breakdown of completion tokens.
  const reasoning = usage?.completion_tokens_details?.reasoning_tokens ?? 0;
  const safety = usage?.completion_tokens_details?.safety_tokens ?? 0;
  if (
    prompt === undefined ||
    output === undefined ||
    !Number.isSafeInteger(prompt) ||
    !Number.isSafeInteger(output) ||
    !Number.isSafeInteger(reasoning) ||
    !Number.isSafeInteger(safety) ||
    reasoning < 0 ||
    safety < 0 ||
    reasoning + safety > output ||
    usage?.total_tokens !== prompt + output ||
    prompt <= 0 ||
    output < 0 ||
    prompt > inputTokenCeiling ||
    output > maxOutput
  ) {
    return;
  }
  const unused =
    worstCaseTariff(maxOutput) -
    prompt * inputTokenPrice -
    output * outputTokenPrice;
  await database
    .update(rateLimitCounters)
    .set({ count: sql`${rateLimitCounters.count} - ${unused}` })
    .where(
      and(
        eq(rateLimitCounters.keyHash, budgetKey),
        eq(rateLimitCounters.windowStartedAt, budgetStart),
        sql`${rateLimitCounters.count} >= ${unused}`,
      ),
    );
}
