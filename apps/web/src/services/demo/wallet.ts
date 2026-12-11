import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import {
  economy,
  type DemoTopupInput,
  type WalletAmount,
  type WalletKind,
} from "@/src/contracts/demo-economy";
import { db } from "@/src/db/client";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { demoProfiles } from "@/src/db/demo-schema";
import { demoWalletEntries, demoWallets } from "@/src/db/demo-wallet-schema";
import { recordDemoEvent } from "./profiles";

export type DemoTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];
export type LockedWallet = typeof demoWallets.$inferSelect;

type WalletChange = {
  kind: WalletKind;
  operation: string;
  availableDelta: number;
  reservedDelta: number;
  referenceId?: string;
  amountKzt?: number;
};

export class DemoWalletError extends Error {
  constructor(readonly code: "insufficient_coins" | "invalid_package") {
    super(code);
  }
}

export function nextWalletBalance(
  wallet: WalletAmount,
  change: Pick<WalletChange, "availableDelta" | "reservedDelta">,
): WalletAmount {
  const available = wallet.available + change.availableDelta;
  const reserved = wallet.reserved + change.reservedDelta;
  if (
    !Number.isSafeInteger(available) ||
    !Number.isSafeInteger(reserved) ||
    available < 0 ||
    reserved < 0
  )
    throw new DemoWalletError("insufficient_coins");
  return { available, reserved };
}

export async function applyWalletChange(
  tx: DemoTransaction,
  wallet: LockedWallet,
  change: WalletChange,
) {
  const [existing] = await tx
    .select()
    .from(demoWalletEntries)
    .where(
      and(
        eq(demoWalletEntries.walletId, wallet.id),
        eq(demoWalletEntries.operation, change.operation),
      ),
    )
    .limit(1);
  if (existing) return existing;

  const balance = nextWalletBalance(wallet, change);
  const [entry] = await tx
    .insert(demoWalletEntries)
    .values({ walletId: wallet.id, ...change })
    .returning();
  await tx
    .update(demoWallets)
    .set(balance)
    .where(eq(demoWallets.id, wallet.id));
  Object.assign(wallet, balance);

  const issued = change.availableDelta + change.reservedDelta;
  const eventKind =
    change.kind === "reserve"
      ? "coins_reserved"
      : change.kind === "release"
        ? "coins_released"
        : change.kind === "lesson_transfer" ||
            change.kind === "compensation_transfer"
          ? "coins_transferred"
          : issued > 0
            ? "coins_issued"
            : null;
  if (eventKind)
    await recordDemoEvent(tx, eventKind, wallet.id, {
      transactionId: entry.id,
      amount:
        eventKind === "coins_issued"
          ? issued
          : Math.abs(change.availableDelta || change.reservedDelta),
      reason: change.kind,
      incoming: change.availableDelta > 0,
      agreementId: [
        "reserve",
        "release",
        "lesson_transfer",
        "compensation_transfer",
        "swap_bonus",
      ].includes(change.kind)
        ? change.referenceId
        : undefined,
    });
  return entry;
}

export async function lockWallets(
  tx: DemoTransaction,
  owners: readonly string[],
) {
  const ids = [...new Set(owners)].sort();
  if (!ids.length) return new Map<string, LockedWallet>();

  await tx
    .insert(demoWallets)
    .values(ids.map((ownerId) => ({ ownerId })))
    .onConflictDoNothing();
  const wallets = await tx
    .select()
    .from(demoWallets)
    .where(inArray(demoWallets.ownerId, ids))
    .orderBy(asc(demoWallets.ownerId))
    .for("update");
  const profiles = await tx
    .select({ owner: demoProfiles.accountId, id: demoProfiles.id })
    .from(demoProfiles)
    .where(inArray(demoProfiles.accountId, ids));
  const profileIds = new Map(profiles.map(({ owner, id }) => [owner, id]));

  for (const wallet of wallets) {
    await applyWalletChange(tx, wallet, {
      kind: "welcome",
      operation: "welcome",
      availableDelta: economy.welcome,
      reservedDelta: 0,
    });
    const profileId = profileIds.get(wallet.ownerId);
    if (profileId)
      await applyWalletChange(tx, wallet, {
        kind: "profile_reward",
        operation: "completed-profile",
        availableDelta: economy.completedProfile,
        reservedDelta: 0,
        referenceId: profileId,
      });
  }
  return new Map(wallets.map((wallet) => [wallet.ownerId, wallet]));
}

async function snapshot(tx: DemoTransaction, wallet: LockedWallet) {
  const history = await tx
    .select({
      id: demoWalletEntries.id,
      kind: demoWalletEntries.kind,
      availableDelta: demoWalletEntries.availableDelta,
      reservedDelta: demoWalletEntries.reservedDelta,
      referenceId: demoWalletEntries.referenceId,
      amountKzt: demoWalletEntries.amountKzt,
      createdAt: demoWalletEntries.createdAt,
    })
    .from(demoWalletEntries)
    .where(eq(demoWalletEntries.walletId, wallet.id))
    .orderBy(desc(demoWalletEntries.createdAt), desc(demoWalletEntries.id))
    .limit(100);
  const reviewLessons = history.flatMap(({ kind, referenceId }) =>
    kind === "challenge_reward" && referenceId ? [referenceId] : [],
  );
  const relatedLessons = new Map<string, string>();
  if (reviewLessons.length > 0) {
    const references = sql.join(
      reviewLessons.map((id) => sql`${id}`),
      sql`, `,
    );
    const agreements = await tx
      .select({ id: demoAgreements.id, lessons: demoAgreements.lessons })
      .from(demoAgreements)
      .where(
        and(
          or(
            eq(demoAgreements.initiatorId, wallet.ownerId),
            eq(demoAgreements.partnerId, wallet.ownerId),
          ),
          sql`exists (
            select 1 from jsonb_array_elements(${demoAgreements.lessons}) as lesson
            where lesson->>'id' in (${references})
          )`,
        ),
      );
    for (const { id, lessons } of agreements) {
      for (const lesson of lessons) relatedLessons.set(lesson.id, id);
    }
  }
  const holds =
    wallet.reserved > 0
      ? await tx
          .select({
            id: demoAgreements.id,
            initiator: demoAgreements.initiatorId,
            initiatorName: demoAgreements.initiatorName,
            partnerName: demoAgreements.partnerName,
            kind: demoAgreements.kind,
            status: demoAgreements.status,
            partnerId: demoAgreements.partnerId,
            lessons: demoAgreements.lessons,
            amount: sql<number>`sum(${demoWalletEntries.reservedDelta})::int`,
          })
          .from(demoWalletEntries)
          .innerJoin(
            demoAgreements,
            sql`${demoWalletEntries.referenceId} = ${demoAgreements.id}::text`,
          )
          .where(eq(demoWalletEntries.walletId, wallet.id))
          .groupBy(demoAgreements.id)
          .having(sql`sum(${demoWalletEntries.reservedDelta}) > 0`)
      : [];
  const partnerIds = [
    ...new Set(
      holds.map(({ initiator, partnerId }) =>
        initiator === wallet.ownerId ? partnerId : initiator,
      ),
    ),
  ];
  const portraits = partnerIds.length
    ? await tx
        .select({
          accountId: demoProfiles.accountId,
          id: demoProfiles.id,
          synthetic: demoProfiles.synthetic,
          avatar: sql<boolean>`${demoProfiles.details} ? 'avatarImage'`,
        })
        .from(demoProfiles)
        .where(
          and(
            eq(demoProfiles.visible, true),
            inArray(demoProfiles.accountId, partnerIds),
          ),
        )
    : [];
  const portraitsById = new Map(
    portraits.map((profile) => [profile.accountId, profile]),
  );
  const activeHolds = holds.map(
    ({
      id,
      initiator,
      partnerId,
      initiatorName,
      partnerName,
      kind,
      status,
      lessons,
      amount,
    }) => {
      const own = initiator === wallet.ownerId;
      const profile = portraitsById.get(own ? partnerId : initiator);
      const learning = lessons.find(
        ({ teacher }) => teacher === (own ? "partner" : "initiator"),
      );
      const teaching = lessons.find(
        ({ teacher }) => teacher === (own ? "initiator" : "partner"),
      );
      return {
        id,
        partner: own ? partnerName : initiatorName,
        partnerAvatar: profile?.avatar
          ? `/api/demo/profile-media/${profile.id}?kind=avatar`
          : undefined,
        partnerSynthetic: profile?.synthetic,
        kind,
        status,
        skill: learning?.skill ?? lessons[0]?.skill ?? "",
        teachingSkill: kind === "SWAP" ? teaching?.skill : undefined,
        confirmed: lessons.filter(({ status }) => status === "confirmed")
          .length,
        total: lessons.length,
        amount,
      };
    },
  );
  return {
    available: wallet.available,
    reserved: wallet.reserved,
    total: wallet.available + wallet.reserved,
    packages: economy.topups,
    activeHolds,
    history: history.map((entry) => ({
      ...entry,
      relatedLessonExchange:
        entry.kind === "challenge_reward" && entry.referenceId
          ? relatedLessons.get(entry.referenceId)
          : undefined,
    })),
  };
}

export async function getWallet(ownerId: string) {
  return db.transaction(async (tx) => {
    const wallet = (await lockWallets(tx, [ownerId])).get(ownerId)!;
    return snapshot(tx, wallet);
  });
}

export function simulateTopup(ownerId: string, input: DemoTopupInput) {
  const selected = economy.topups.find(({ coins }) => input.coins === coins);
  if (!selected) throw new DemoWalletError("invalid_package");

  return db.transaction(async (tx) => {
    const wallet = (await lockWallets(tx, [ownerId])).get(ownerId)!;
    await recordDemoEvent(
      tx,
      "topup_started",
      wallet.id,
      {
        reason: "simulated",
        amount: selected.coins,
        amountKzt: selected.kzt,
      },
      `topup-start:${wallet.id}:${input.id}`,
    );
    const entry = await applyWalletChange(tx, wallet, {
      kind: `topup_${input.outcome}`,
      operation: `topup:${input.id}`,
      availableDelta: input.outcome === "succeeded" ? selected.coins : 0,
      reservedDelta: 0,
      referenceId: input.id,
      amountKzt: selected.kzt,
    });
    const outcome =
      entry.kind === "topup_succeeded"
        ? "succeeded"
        : entry.kind === "topup_failed"
          ? "failed"
          : "cancelled";
    await recordDemoEvent(
      tx,
      outcome === "succeeded" ? "topup_succeeded" : "topup_failed",
      wallet.id,
      {
        reason: outcome,
        amount: Math.max(0, entry.availableDelta),
        amountKzt: entry.amountKzt ?? 0,
        transactionId: entry.id,
      },
      `topup-result:${entry.id}`,
    );
    return { outcome, wallet: await snapshot(tx, wallet) };
  });
}
