import {
  hostedCourseDatabaseUrl,
  isRehearsalDemoDatabase,
} from "./environment";

const hostedFeatures = ["match", "learning-plan"] as const;
export type HostedLiveAiFeature = (typeof hostedFeatures)[number];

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

  const accounts = env.SKILLSWAP_HOSTED_AI_ACCOUNT_IDS?.trim().split(/[\s,]+/);
  const callLimit = env.SKILLSWAP_HOSTED_AI_CALL_LIMIT ?? "";
  const features = env.SKILLSWAP_HOSTED_AI_FEATURES?.trim().split(/[\s,]+/);
  if (
    !accounts?.length ||
    accounts.some((account) => !/^[a-z0-9_-]{1,128}$/i.test(account)) ||
    !/^(?:[5-9]|[12]\d|30)$/.test(callLimit) ||
    !features?.length ||
    !features.every(isHostedLiveAiFeature)
  ) {
    return;
  }
  return { accounts, callLimit: Number(callLimit), features };
}

export function isDemoLiveAiConfigured(env = process.env): boolean {
  return (
    env.SKILLSWAP_AI_MODE === "live" &&
    Boolean(env.DEEPSEEK_API_KEY?.trim()) &&
    (isRehearsalDemoDatabase(env) || Boolean(hostedLiveAiConfiguration(env)))
  );
}
