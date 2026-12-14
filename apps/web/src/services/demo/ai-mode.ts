import { z } from "zod";
import { isHostedPublicSignup } from "@/src/lib/pilot-signup";
import {
  hostedCourseDatabaseUrl,
  isRehearsalDemoDatabase,
} from "./environment";

const hostedFeatures = [
  "match",
  "learning-plan",
  "learning-next",
  "learning-assistant",
  "companion",
  "board",
] as const;
const smokeFeatures = new Set<string>(["match", "learning-plan"]);
export type HostedUsagePolicy =
  { kind: "product" } | { kind: "smoke"; callLimit: number };
export type HostedLiveAiFeature = (typeof hostedFeatures)[number];
export type HostedAiAccountAdmission = {
  accounts: readonly string[];
  newAccountsSince?: Date;
  allVerified?: boolean;
};

export function isHostedLiveAiFeature(
  feature: string,
): feature is HostedLiveAiFeature {
  return hostedFeatures.some((allowed) => allowed === feature);
}

export function hostedLiveAiConfiguration(env = process.env) {
  if (
    env.SKILLSWAP_AI_MODE !== "live" ||
    !env.DEEPSEEK_API_KEY?.trim() ||
    !hostedCourseDatabaseUrl(env)
  ) {
    return;
  }

  const features = env.SKILLSWAP_HOSTED_AI_FEATURES?.trim().split(/[\s,]+/);
  if (!features?.length || !features.every(isHostedLiveAiFeature)) return;

  const kind = env.SKILLSWAP_HOSTED_AI_USAGE_POLICY;
  if (kind === "product") {
    return {
      accounts: [],
      allVerified: true,
      policy: { kind } satisfies HostedUsagePolicy,
      features,
    };
  }
  if (kind && kind !== "smoke") return;

  const accounts = env.SKILLSWAP_HOSTED_AI_ACCOUNT_IDS?.trim().split(/[\s,]+/);
  const callLimit = env.SKILLSWAP_HOSTED_AI_CALL_LIMIT ?? "";
  if (
    !accounts?.length ||
    accounts.some((account) => !/^[a-z0-9_-]{1,128}$/i.test(account)) ||
    !/^(?:[5-9]|[12]\d|30)$/.test(callLimit) ||
    !features.every((feature) => smokeFeatures.has(feature))
  ) {
    return;
  }
  const cutoff = z.iso
    .datetime()
    .safeParse(env.SKILLSWAP_HOSTED_AI_NEW_ACCOUNTS_SINCE);
  const newAccountsSince =
    isHostedPublicSignup(env) && cutoff.success
      ? new Date(cutoff.data)
      : undefined;
  return {
    accounts,
    newAccountsSince,
    policy: {
      kind: "smoke",
      callLimit: Number(callLimit),
    } satisfies HostedUsagePolicy,
    features,
  };
}

export function isDemoLiveAiConfigured(env = process.env): boolean {
  return (
    env.SKILLSWAP_AI_MODE === "live" &&
    Boolean(env.DEEPSEEK_API_KEY?.trim()) &&
    (isRehearsalDemoDatabase(env) || Boolean(hostedLiveAiConfiguration(env)))
  );
}
