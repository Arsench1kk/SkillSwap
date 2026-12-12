import {
  hostedCourseDatabaseUrl,
  isRehearsalDemoDatabase,
} from "./environment";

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
  if (
    !accounts?.length ||
    accounts.some((account) => !/^[a-z0-9_-]{1,128}$/i.test(account)) ||
    !/^(?:[5-9]|[12]\d|30)$/.test(callLimit)
  ) {
    return;
  }
  return { accounts, callLimit: Number(callLimit) };
}

export function isDemoLiveAiConfigured(env = process.env): boolean {
  return (
    env.SKILLSWAP_AI_MODE === "live" &&
    Boolean(env.DEEPSEEK_API_KEY?.trim()) &&
    (isRehearsalDemoDatabase(env) || Boolean(hostedLiveAiConfiguration(env)))
  );
}
