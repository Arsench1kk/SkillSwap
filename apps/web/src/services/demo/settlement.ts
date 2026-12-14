import { and, eq, gte, sql } from "drizzle-orm";
import { economy } from "@/src/contracts/demo-economy";
import type {
  DemoDisputeDecision,
  DemoSettlementParty,
} from "@/src/contracts/demo-exchanges";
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

type SettlementChange = Parameters<typeof applyWalletChange>[2];

export type Settlement = {
  parties: [DemoSettlementParty, DemoSettlementParty];
  entries: { wallet: LockedWallet; change: SettlementChange }[];
};

async function canAwardBonus(
  tx: DemoTransaction,
  wallet: LockedWallet,
  peer: LockedWallet,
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
  return (
    awards.total < economy.swapBonusUserLimit &&
    awards.pair < economy.swapBonusPairLimit
  );
}

export async function planSettlement(
  tx: DemoTransaction,
  agreement: Agreement,
  decision: DemoDisputeDecision,
  initiator: LockedWallet,
  partner: LockedWallet,
): Promise<Settlement> {
  const parties: Settlement["parties"] = [
    { side: "initiator", reserved: 0, returned: 0, transfer: 0, bonus: 0 },
    { side: "partner", reserved: 0, returned: 0, transfer: 0, bonus: 0 },
  ];
  const [first, second] = parties;
  const entries: Settlement["entries"] = [];
  const winner =
    decision === "initiator_fulfilled"
      ? initiator
      : decision === "partner_fulfilled" ||
          (agreement.kind === "LESSON" && decision === "fulfill")
        ? partner
        : null;
  const transfer =
    agreement.kind === "LESSON" ? "lesson_transfer" : "compensation_transfer";

  for (const wallet of [initiator, partner]) {
    if (!isPayer(agreement, wallet.ownerId)) continue;
    const party = wallet === initiator ? first : second;
    const forfeits = winner !== null && winner.id !== wallet.id;
    party.reserved = agreement.cost;
    party.returned = forfeits ? 0 : agreement.cost;
    entries.push({
      wallet,
      change: {
        kind: forfeits ? transfer : "release",
        operation: `settle:${agreement.id}`,
        availableDelta: party.returned,
        reservedDelta: -agreement.cost,
        referenceId: agreement.id,
      },
    });
    if (forfeits) {
      party.transfer -= agreement.cost;
      const recipient = winner === initiator ? first : second;
      recipient.transfer += agreement.cost;
      entries.push({
        wallet: winner,
        change: {
          kind: transfer,
          operation: `receive:${agreement.id}`,
          availableDelta: agreement.cost,
          reservedDelta: 0,
          referenceId: agreement.id,
        },
      });
    }
  }

  if (decision === "fulfill" && agreement.kind === "SWAP") {
    for (const wallet of [initiator, partner]) {
      const peer = wallet === initiator ? partner : initiator;
      if (!(await canAwardBonus(tx, wallet, peer))) continue;
      const party = wallet === initiator ? first : second;
      party.bonus = economy.swapBonus;
      entries.push({
        wallet,
        change: {
          kind: "swap_bonus",
          operation: `swap-bonus:${peer.id}:${agreement.id}`,
          availableDelta: economy.swapBonus,
          reservedDelta: 0,
          referenceId: agreement.id,
        },
      });
    }
  }
  return { parties, entries };
}

export async function applySettlement(tx: DemoTransaction, plan: Settlement) {
  for (const { wallet, change } of plan.entries) {
    await applyWalletChange(tx, wallet, change);
  }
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
  const plan = await planSettlement(
    tx,
    agreement,
    decision,
    wallets.get(agreement.initiatorId)!,
    wallets.get(agreement.partnerId)!,
  );
  await applySettlement(tx, plan);
}
