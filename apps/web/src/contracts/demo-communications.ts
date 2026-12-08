import { z } from "zod";

export const demoNoticeKinds = [
  "offer",
  "accepted",
  "message",
  "session",
  "wallet",
  "dispute",
  "resolved",
] as const;
export type DemoNoticeKind = (typeof demoNoticeKinds)[number];

export const sendDemoMessage = z.strictObject({
  exchangeId: z.uuid(),
  id: z.uuid(),
  body: z.string().trim().min(1).max(800),
});

export const readDemoNotice = z.union([
  z.strictObject({ id: z.uuid() }),
  z.strictObject({ all: z.literal(true) }),
]);

export const demoFeedbackTarget = z.strictObject({
  exchange: z.uuid(),
  lesson: z.uuid(),
});
export const demoFeedbackInput = z.strictObject({
  useful: z.number().int().min(1).max(5),
  trust: z.number().int().min(1).max(5),
  outcome: z.string().trim().max(280),
  publicReview: z.boolean(),
});

export type DemoMessageInput = z.infer<typeof sendDemoMessage>;
export type DemoFeedbackInput = z.infer<typeof demoFeedbackInput>;
