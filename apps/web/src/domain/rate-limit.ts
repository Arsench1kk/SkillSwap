import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { DatabaseExecutor } from "@/db/types";
import { rateLimitCounters } from "@/db/schema";

const WINDOW_MS = 15 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ALMATY_OFFSET_MS = 5 * 60 * 60 * 1000;
const PILOT_START = new Date(0);
const PILOT_EXPIRY = new Date("2100-01-01T00:00:00Z");
const rateLimitScopeSchema = z.enum([
  "mentor-brief-action",
  "mentor-brief-action-ip",
  "mentor-brief-account-action",
  "mentor-brief-page-ip",
  "mentor-join-ip",
  "session-action",
  "rating-action",
  "report-action",
  "mentor-profile-report-account",
  "learner-status-action",
  "learner-status-account-action",
  "learner-request-ip",
  "learner-request-account",
  "hosted-public-signup",
  "demo-ai-account",
  "demo-ai-global",
  "demo-ai-hosted-account",
  "demo-ai-hosted-global",
  "demo-ai-hosted-pilot",
  "demo-ai-hosted-duplicate",
  "demo-ai-hosted-minute",
]);
export type RateLimitScope = z.infer<typeof rateLimitScopeSchema>;

const rateLimitInputSchema = z.object({
  scope: rateLimitScopeSchema,
  value: z
    .string()
    .min(1)
    .refine((key) => key.trim().length > 0),
  // The persisted counter is a PostgreSQL integer; never allow an overflow limit.
  maximum: z.number().int().min(1).max(2_147_483_647),
  now: z.date(),
});

/**
 * Stores only a one-way hash of the token or IP-derived key.
 * Call outside the business-action transaction so failed actions retain their
 * attempts. Invalid server configuration and DB errors throw, never allow.
 */
export async function allowRateLimitedAttempt(
  database: DatabaseExecutor,
  scope: RateLimitScope,
  value: string,
  maximum: number,
  now = new Date(),
): Promise<boolean> {
  rateLimitInputSchema.parse({ scope, value, maximum, now });
  const daily =
    scope === "demo-ai-hosted-account" || scope === "demo-ai-hosted-global";
  const pilot = scope === "demo-ai-hosted-pilot";
  const interval = daily
    ? DAY_MS
    : scope === "demo-ai-hosted-minute"
      ? 60_000
      : WINDOW_MS;
  const offset = daily ? ALMATY_OFFSET_MS : 0;
  const windowStartedAt = pilot
    ? PILOT_START
    : new Date(
        Math.floor((now.getTime() + offset) / interval) * interval - offset,
      );
  const keyHash = createHash("sha256")
    .update(`${scope}:${value}`)
    .digest("hex");
  const [counter] = await database
    .insert(rateLimitCounters)
    .values({
      keyHash,
      windowStartedAt,
      count: 1,
      expiresAt: pilot
        ? PILOT_EXPIRY
        : new Date(windowStartedAt.getTime() + interval),
    })
    .onConflictDoUpdate({
      target: [rateLimitCounters.keyHash, rateLimitCounters.windowStartedAt],
      set: { count: sql`${rateLimitCounters.count} + 1` },
      where: lt(rateLimitCounters.count, maximum),
    })
    .returning({ count: rateLimitCounters.count });
  return Boolean(counter);
}
