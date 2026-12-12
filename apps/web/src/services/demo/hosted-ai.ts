import { createHash } from "node:crypto";
import { and, eq, lte, sql } from "drizzle-orm";
import { authUsers } from "@/src/db/auth-schema";
import { db } from "@/src/db/client";
import { rateLimitCounters } from "@/src/db/schema";
import { allowRateLimitedAttempt } from "@/src/domain/rate-limit";
import type { ApplicationDatabase } from "@/src/db/types";
import { isSafeLearningText } from "./deepseek-completion";
import type { HostedAiAccountAdmission } from "./ai-mode";

export const deepSeekOutputLimit = 650;
const inputTokenCeiling = 1_100_000;
// Integer tenths of a micro-dollar, using the published Flash peak prices.
const inputTokenPrice = 3;
const outputTokenPrice = 12;
const budgetLimit = 10_000_000;
const reservation =
  inputTokenCeiling * inputTokenPrice + deepSeekOutputLimit * outputTokenPrice;
const budgetKey = createHash("sha256")
  .update("skillswap:rr04:hosted-ai-budget")
  .digest("hex");
const budgetStart = new Date(0);
const budgetExpiry = new Date("2100-01-01T00:00:00Z");

class HostedAiLimitReached extends Error {}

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
  { accounts, newAccountsSince }: HostedAiAccountAdmission,
): Promise<boolean> {
  const listed = accounts.includes(accountId);
  if (!listed && !newAccountsSince) return false;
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
    (listed || (newAccountsSince && account.createdAt >= newAccountsSince)),
  );
}

/** Reserve an attempt and its maximum tariff cost before the provider call. */
export async function reserveHostedAiAttempt(
  database: ApplicationDatabase,
  accountId: string,
  requestKey: string,
  callLimit: number,
  now = new Date(),
): Promise<boolean> {
  try {
    await database.transaction(async (tx) => {
      if (
        !(await allowRateLimitedAttempt(
          tx,
          "demo-ai-hosted-duplicate",
          requestKey,
          1,
          now,
        )) ||
        !(await allowRateLimitedAttempt(
          tx,
          "demo-ai-hosted-account",
          accountId,
          10,
          now,
        )) ||
        !(await allowRateLimitedAttempt(
          tx,
          "demo-ai-hosted-global",
          "rr04",
          30,
          now,
        )) ||
        !(await allowRateLimitedAttempt(
          tx,
          "demo-ai-hosted-pilot",
          "rr04",
          callLimit,
          now,
        ))
      ) {
        throw new HostedAiLimitReached();
      }

      const [budget] = await tx
        .insert(rateLimitCounters)
        .values({
          keyHash: budgetKey,
          windowStartedAt: budgetStart,
          count: reservation,
          expiresAt: budgetExpiry,
        })
        .onConflictDoUpdate({
          target: [
            rateLimitCounters.keyHash,
            rateLimitCounters.windowStartedAt,
          ],
          set: { count: sql`${rateLimitCounters.count} + ${reservation}` },
          where: lte(rateLimitCounters.count, budgetLimit - reservation),
        })
        .returning({ count: rateLimitCounters.count });
      if (!budget) throw new HostedAiLimitReached();
    });
    return true;
  } catch (error) {
    if (error instanceof HostedAiLimitReached) return false;
    throw error;
  }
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
    output > deepSeekOutputLimit
  ) {
    return;
  }
  const unused =
    reservation - prompt * inputTokenPrice - output * outputTokenPrice;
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
