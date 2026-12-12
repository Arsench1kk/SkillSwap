export const medalIds = [
  "chapter",
  "trust",
  "lesson",
  "reflection",
  "connector",
  "canvas",
] as const;
export type MedalId = (typeof medalIds)[number];
export type MedalAward = { id: MedalId; earnedAt: string | null };
