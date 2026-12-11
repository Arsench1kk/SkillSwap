import { isRehearsalDemoDatabase } from "./environment";

export function isDemoLiveAiConfigured(env = process.env): boolean {
  return (
    env.SKILLSWAP_AI_MODE === "live" &&
    isRehearsalDemoDatabase(env) &&
    Boolean(env.DEEPSEEK_API_KEY?.trim())
  );
}
