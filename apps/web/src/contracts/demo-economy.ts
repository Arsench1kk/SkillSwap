import { z } from "zod";

export const economy = {
  welcome: 300,
  completedProfile: 20,
  swapGuarantee: 100,
  lessonPrice: 100,
  swapBonus: 10,
  swapBonusRollingDays: 7,
  swapBonusUserLimit: 2,
  swapBonusPairLimit: 1,
  referral: 50,
  referralRollingDays: 30,
  referralLimit: 3,
  feedbackReward: 10,
  topups: [
    { coins: 100, kzt: 500 },
    { coins: 300, kzt: 1500 },
    { coins: 600, kzt: 3000 },
  ],
} as const;

export const topupOutcomes = ["succeeded", "failed", "cancelled"] as const;

export const demoTopupInput = z.strictObject({
  id: z.uuid(),
  coins: z.number().int().positive(),
  outcome: z.enum(topupOutcomes),
});

export const walletKinds = [
  "welcome",
  "profile_reward",
  "reserve",
  "release",
  "lesson_transfer",
  "compensation_transfer",
  "swap_bonus",
  "referral_reward",
  "challenge_reward",
  "topup_succeeded",
  "topup_failed",
  "topup_cancelled",
] as const;

export type DemoTopupInput = z.infer<typeof demoTopupInput>;
export type WalletKind = (typeof walletKinds)[number];
export type WalletAmount = { available: number; reserved: number };
