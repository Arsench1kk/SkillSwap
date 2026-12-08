export function isDemoLiveAiConfigured(env = process.env): boolean {
  return (
    Boolean(env.DEEPSEEK_API_KEY?.trim()) && env.SKILLSWAP_AI_MODE !== "demo"
  );
}
