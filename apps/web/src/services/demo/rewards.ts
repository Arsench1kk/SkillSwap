import { and, asc, eq, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { economy } from "@/src/contracts/demo-economy";
import { db } from "@/src/db/client";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { demoProfiles } from "@/src/db/demo-schema";
import { demoReferrals } from "@/src/db/demo-growth-schema";
import { demoReviews } from "@/src/db/demo-communications-schema";
import { demoWalletEntries, demoWallets } from "@/src/db/demo-wallet-schema";
import { recordDemoEvent } from "./profiles";
import { earnedMedals } from "./achievements";
import { notifyDemoRecipients } from "./notices";
import {
  applyWalletChange,
  lockWallets,
  type DemoTransaction,
  type LockedWallet,
} from "./wallet";

export async function recordDemoSignup(owner: string, code?: string) {
  await db.transaction(async (tx) => {
    const wallet = (await lockWallets(tx, [owner])).get(owner)!;
    const [inviter] = code
      ? await tx
          .select({ owner: demoWallets.ownerId })
          .from(demoWallets)
          .where(and(eq(demoWallets.id, code), ne(demoWallets.ownerId, owner)))
      : [];
    const [referral] = inviter
      ? await tx
          .insert(demoReferrals)
          .values({ invitedId: owner, inviterId: inviter.owner })
          .onConflictDoNothing()
          .returning({ id: demoReferrals.id })
      : [];
    await recordDemoEvent(
      tx,
      "signup_completed",
      wallet.id,
      {
        source: referral ? "referral" : "direct",
      },
      `signup:${wallet.id}`,
    );
    if (referral)
      await recordDemoEvent(
        tx,
        "referral_attributed",
        wallet.id,
        {},
        `referral-attributed:${referral.id}`,
      );
  });
}

export async function referralWalletOwners(
  tx: DemoTransaction,
  owners: string[],
) {
  const referrals = await tx
    .select({ owner: demoReferrals.inviterId })
    .from(demoReferrals)
    .where(
      and(
        inArray(demoReferrals.invitedId, owners),
        isNull(demoReferrals.qualifiedAt),
      ),
    );
  return [...owners, ...referrals.map(({ owner }) => owner)];
}

async function paidInWindow(tx: DemoTransaction, owner: string) {
  const since = new Date(Date.now() - economy.referralRollingDays * 86_400_000);
  const [recent] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(demoReferrals)
    .where(
      and(eq(demoReferrals.inviterId, owner), gte(demoReferrals.paidAt, since)),
    );
  return recent.count;
}

export async function qualifyReferrals(
  tx: DemoTransaction,
  owners: string[],
  agreementId: string,
  wallets: ReadonlyMap<string, LockedWallet>,
) {
  const rows = await tx
    .update(demoReferrals)
    .set({ qualifiedAt: new Date() })
    .where(
      and(
        inArray(demoReferrals.invitedId, owners),
        isNull(demoReferrals.qualifiedAt),
      ),
    )
    .returning();
  for (const referral of rows) {
    const invited = wallets.get(referral.invitedId);
    const inviter = wallets.get(referral.inviterId);
    if (!invited || !inviter) throw new Error("Referral wallet missing");
    await recordDemoEvent(
      tx,
      "referral_qualified",
      invited.id,
      { agreementId },
      `referral-qualified:${referral.id}`,
    );
    if ((await paidInWindow(tx, referral.inviterId)) >= economy.referralLimit)
      continue;
    await applyWalletChange(tx, inviter, {
      kind: "referral_reward",
      operation: `referral:${referral.id}`,
      availableDelta: economy.referral,
      reservedDelta: 0,
      referenceId: referral.id,
    });
    await tx
      .update(demoReferrals)
      .set({ paidAt: new Date() })
      .where(eq(demoReferrals.id, referral.id));
    await recordDemoEvent(tx, "reward_claimed", inviter.id, {
      amount: economy.referral,
      reason: "referral",
    });
    await notifyDemoRecipients(tx, [referral.inviterId], "wallet");
  }
}

export function readRewards(owner: string, claimFeedback: boolean) {
  return db.transaction(async (tx) => {
    const wallet = (await lockWallets(tx, [owner])).get(owner)!;
    const paid = await paidInWindow(tx, owner);

    const [entry] = await tx
      .select({ id: demoWalletEntries.id })
      .from(demoWalletEntries)
      .where(
        and(
          eq(demoWalletEntries.walletId, wallet.id),
          eq(demoWalletEntries.operation, "feedback-reward"),
        ),
      );
    const [review] = entry
      ? []
      : await tx
          .select({ lesson: demoReviews.lessonId })
          .from(demoReviews)
          .where(
            and(
              eq(demoReviews.reviewerId, owner),
              sql`length(trim(${demoReviews.outcome})) > 0`,
            ),
          )
          .orderBy(asc(demoReviews.createdAt))
          .limit(1);
    if (review && claimFeedback) {
      await applyWalletChange(tx, wallet, {
        kind: "challenge_reward",
        operation: "feedback-reward",
        availableDelta: economy.feedbackReward,
        reservedDelta: 0,
        referenceId: review.lesson,
      });
      await recordDemoEvent(tx, "reward_claimed", wallet.id, {
        amount: economy.feedbackReward,
        reason: "feedback",
      });
    }
    const [referrals] = await tx
      .select({
        invited: sql<number>`count(*)::int`,
        qualified: sql<number>`count(${demoReferrals.qualifiedAt})::int`,
        paid: sql<number>`count(${demoReferrals.paidAt})::int`,
      })
      .from(demoReferrals)
      .where(eq(demoReferrals.inviterId, owner));
    const [profile] = await tx
      .select({ visible: demoProfiles.visible, details: demoProfiles.details })
      .from(demoProfiles)
      .where(eq(demoProfiles.accountId, owner));
    const [milestones] = await tx
      .select({
        agreed: sql<boolean>`coalesce(bool_or(${demoAgreements.status} in ('scheduled','in_progress','disputed','completed','resolved')), false)`,
        learned: sql<boolean>`coalesce(bool_or(exists (
          select 1 from jsonb_array_elements(${demoAgreements.lessons}) as item
          where item->>'status' = 'confirmed'
          and item->>'teacher' = case when ${demoAgreements.initiatorId} = ${owner}
             then 'partner' else 'initiator' end
        )), false)`,
      })
      .from(demoAgreements)
      .where(
        or(
          eq(demoAgreements.initiatorId, owner),
          eq(demoAgreements.partnerId, owner),
        ),
      );
    const medals = await earnedMedals(owner, tx);
    const showcased =
      profile?.visible && !profile.details.achievementsHidden
        ? medals
            .filter(({ id }) => profile.details.showcase?.includes(id))
            .map(({ id }) => id)
        : [];
    return {
      medals,
      showcased,
      milestones: { published: Boolean(profile?.visible), ...milestones },
      available: wallet.available,
      reserved: wallet.reserved,
      referralCode: wallet.id,
      referrals: { ...referrals, capped: paid >= economy.referralLimit },
      feedback: {
        status:
          entry || (review && claimFeedback)
            ? "claimed"
            : review
              ? "eligible"
              : "locked",
        coins: economy.feedbackReward,
      },
      referral: {
        coins: economy.referral,
        limit: economy.referralLimit,
        windowDays: economy.referralRollingDays,
      },
      walletUrl: "/demo?view=wallet",
    };
  });
}
