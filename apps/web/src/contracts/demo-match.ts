import { z } from "zod";
import type { DemoProfileInput } from "./demo-profile";

export const demoMatchInput = z.strictObject({
  goal: z.string().trim().min(2).max(240),
  skill: z.string().trim().min(1).max(50).optional(),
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
  mode: "local";
  interpretedSkill: string | null;
  candidates: DemoMatchCandidate[];
};
