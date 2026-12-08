import { and, eq, gte, sql } from "drizzle-orm";
import { economy } from "@/src/contracts/demo-economy";
import type { DemoDisputeDecision } from "@/src/contracts/demo-exchanges";
import type { demoAgreements } from "@/src/db/demo-exchange-schema";
import { demoWalletEntries } from "@/src/db/demo-wallet-schema";
import {
  applyWalletChange,
  lockWallets,
  type DemoTransaction,
  type LockedWallet,
} from "./wallet";

export type Agreement = typeof demoAgreements.$inferSelect;

function isPayer(agreement: Agreement, owner: string) {
  return agreement.kind === "SWAP" || owner === agreement.initiatorId;
}

export async function reserveAgreement(
  tx: DemoTransaction,
  agreement: Agreement,
  wallets: ReadonlyMap<string, LockedWallet>,
) {
  if (agreement.funded) return;
  for (const wallet of wallets.values()) {
    if (!isPayer(agreement, wallet.ownerId)) continue;
    await applyWalletChange(tx, wallet, {
      kind: "reserve",
      operation: `reserve:${agreement.id}`,
      referenceId: agreement.id,
      availableDelta: -agreement.cost,
      reservedDelta: agreement.cost,
    });
  }
}

async function maybeBonus(
  tx: DemoTransaction,
  wallet: LockedWallet,
  peer: LockedWallet,
  agreement: Agreement,
) {
  const since = new Date(
    Date.now() - economy.swapBonusRollingDays * 86_400_000,
  );
  const [awards] = await tx
    .select({
      total: sql<number>`count(*)::int`,
      pair: sql<number>`count(*) FILTER (WHERE starts_with(${demoWalletEntries.operation}, ${`swap-bonus:${peer.id}:`}))::int`,
    })
    .from(demoWalletEntries)
    .where(
      and(
        eq(demoWalletEntries.walletId, wallet.id),
        eq(demoWalletEntries.kind, "swap_bonus"),
        gte(demoWalletEntries.createdAt, since),
      ),
    );
  if (
    awards.total >= economy.swapBonusUserLimit ||
    awards.pair >= economy.swapBonusPairLimit
  )
    return;

  await applyWalletChange(tx, wallet, {
    kind: "swap_bonus",
    operation: `swap-bonus:${peer.id}:${agreement.id}`,
    availableDelta: economy.swapBonus,
    reservedDelta: 0,
    referenceId: agreement.id,
  });
}

export async function settleAgreement(
  tx: DemoTransaction,
  agreement: Agreement,
  decision: DemoDisputeDecision,
) {
  if (!agreement.funded) return;
  const wallets = await lockWallets(tx, [
    agreement.initiatorId,
    agreement.partnerId,
  ]);
  const initiator = wallets.get(agreement.initiatorId)!;
  const partner = wallets.get(agreement.partnerId)!;
  const winner =
    decision === "initiator_fulfilled"
      ? initiator
      : decision === "partner_fulfilled"
        ? partner
        : agreement.kind === "LESSON" && decision === "fulfill"
          ? partner
          : null;
  const kind =
    agreement.kind === "LESSON" ? "lesson_transfer" : "compensation_transfer";

  for (const wallet of wallets.values()) {
    if (!isPayer(agreement, wallet.ownerId)) continue;
    const forfeits = winner !== null && winner.id !== wallet.id;
    await applyWalletChange(tx, wallet, {
      kind: forfeits ? kind : "release",
      operation: `settle:${agreement.id}`,
      availableDelta: forfeits ? 0 : agreement.cost,
      reservedDelta: -agreement.cost,
      referenceId: agreement.id,
    });
    if (forfeits)
      await applyWalletChange(tx, winner, {
        kind,
        operation: `receive:${agreement.id}`,
        availableDelta: agreement.cost,
        reservedDelta: 0,
        referenceId: agreement.id,
      });
  }
  if (decision === "fulfill" && agreement.kind === "SWAP") {
    await maybeBonus(tx, initiator, partner, agreement);
    await maybeBonus(tx, partner, initiator, agreement);
  }
}
