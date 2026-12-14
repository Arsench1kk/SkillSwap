import { eq } from "drizzle-orm";
import type { DemoOnboardingDraft } from "@/src/contracts/demo-onboarding";
import type { DemoProfileInput } from "@/src/contracts/demo-profile";
import { authUsers } from "@/src/db/auth-schema";
import { db } from "@/src/db/client";
import { demoOnboardingDrafts, demoProfiles } from "@/src/db/demo-schema";
import { persistDemoProfile } from "./profiles";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockAccount(tx: Transaction, accountId: string) {
  await tx
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(eq(authUsers.id, accountId))
    .for("update");
}

export async function getOnboardingDraft(accountId: string) {
  const [draft] = await db
    .select({ details: demoOnboardingDrafts.details })
    .from(demoOnboardingDrafts)
    .where(eq(demoOnboardingDrafts.accountId, accountId));
  return draft?.details ?? null;
}

export function saveOnboardingDraft(
  accountId: string,
  details: DemoOnboardingDraft,
) {
  return db.transaction(async (tx) => {
    await lockAccount(tx, accountId);
    const [profile] = await tx
      .select({ id: demoProfiles.id })
      .from(demoProfiles)
      .where(eq(demoProfiles.accountId, accountId));
    if (profile) return false;
    await tx
      .insert(demoOnboardingDrafts)
      .values({ accountId, details })
      .onConflictDoUpdate({
        target: demoOnboardingDrafts.accountId,
        set: { details, updatedAt: new Date() },
      });
    return true;
  });
}

export function completeOnboarding(accountId: string, input: DemoProfileInput) {
  return db.transaction(async (tx) => {
    await lockAccount(tx, accountId);
    const profile = await persistDemoProfile(tx, accountId, input, "create");
    await tx
      .delete(demoOnboardingDrafts)
      .where(eq(demoOnboardingDrafts.accountId, accountId));
    return profile;
  });
}
