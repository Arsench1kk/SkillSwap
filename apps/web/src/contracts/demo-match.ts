import { z } from "zod";
import {
  demoAiInput,
  demoAiLevel,
  type DemoAiFallback,
  type DemoAiMode,
} from "./demo-ai";
import type { DemoProfileInput } from "./demo-profile";

export const maxPriorMatchClarifications = 8;

const clarification = z.string().trim().min(2).max(160);

export const demoMatchInput = z.strictObject({
  ...demoAiInput,
  goal: z.string().trim().min(2).max(240),
  skill: z.string().trim().min(1).max(50).optional(),
  partner: z.uuid().optional(),
  clarification: clarification.optional(),
  clarifications: z
    .array(clarification)
    .max(maxPriorMatchClarifications)
    .optional(),
});

export const demoOfferPreviewInput = z.strictObject({
  partner: z.uuid(),
  skill: z.string().trim().min(1).max(50),
  match: z.uuid(),
});

export type DemoMatchCandidate = {
  id: string;
  name: string;
  city: DemoProfileInput["city"];
  kind: "SWAP" | "LESSON";
  score: number;
  bookable: boolean;
  synthetic?: boolean;
  saved?: boolean;
  level?: DemoProfileInput["teachSkills"][number]["level"];
  sharedAvailability?: DemoProfileInput["availability"];
  availability: DemoProfileInput["availability"];
  learn: string;
  teach: string | null;
  factors: {
    goal: number;
    mutual: number;
    time: number;
    language: number;
    reliability: number;
  };
};

export type DemoMatchResult = {
  id: string;
  mode: DemoAiMode;
  fallback?: DemoAiFallback;
  intent?: { focus: string; level: z.infer<typeof demoAiLevel> | null };
  interpretedSkill: string | null;
  candidates: DemoMatchCandidate[];
};
