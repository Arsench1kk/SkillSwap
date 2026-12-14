import { z } from "zod";

export const demoNoticeKinds = [
  "offer",
  "accepted",
  "message",
  "message_request",
  "session",
  "wallet",
  "dispute",
  "resolved",
  "reminder",
  "achievement",
] as const;
export type DemoNoticeKind = (typeof demoNoticeKinds)[number];

export const messagePrivacy = z.enum(["everyone", "requests", "partners"]);
export type MessagePrivacy = z.infer<typeof messagePrivacy>;

export const sharedMaterialInput = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.enum(["board", "lesson", "plan"]),
    exchange: z.uuid(),
    lesson: z.uuid(),
  }),
  z.strictObject({
    kind: z.literal("resource"),
    exchange: z.uuid(),
    lesson: z.uuid(),
    id: z.uuid(),
  }),
  z.strictObject({ kind: z.literal("explanation"), id: z.uuid() }),
]);
export type SharedMaterialInput = z.infer<typeof sharedMaterialInput>;
export type SharedMaterial = {
  kind: SharedMaterialInput["kind"];
  title: string;
  href?: string;
  text?: string;
  stages?: number;
};

const messageBody = z.string().trim().max(800);
export const sendDemoMessage = z
  .strictObject({
    exchangeId: z.uuid().optional(),
    threadId: z.uuid().optional(),
    partner: z.uuid().optional(),
    id: z.uuid(),
    body: messageBody,
    replyTo: z.uuid().optional(),
    material: sharedMaterialInput.optional(),
  })
  .refine(
    ({ exchangeId, threadId, partner, body, material }) =>
      [exchangeId, threadId, partner].filter(Boolean).length === 1 &&
      Boolean(body || material),
  );
export const demoMessageTarget = z
  .strictObject({
    exchange: z.uuid().optional(),
    thread: z.uuid().optional(),
    partner: z.uuid().optional(),
  })
  .refine((target) => Object.values(target).filter(Boolean).length <= 1);
export const updateDemoThread = z.discriminatedUnion("action", [
  z.strictObject({
    threadId: z.uuid(),
    action: z.enum(["accept", "decline", "block", "unblock", "mute", "unmute"]),
  }),
  z.strictObject({
    threadId: z.uuid(),
    action: z.literal("report"),
    reason: z.string().trim().min(5).max(180),
  }),
  z.strictObject({
    threadId: z.uuid(),
    action: z.literal("edit"),
    messageId: z.uuid(),
    body: messageBody.min(1),
  }),
  z.strictObject({
    threadId: z.uuid(),
    action: z.enum(["delete", "pin", "unpin"]),
    messageId: z.uuid(),
  }),
]);
export const updateMessagePrivacy = z.strictObject({ privacy: messagePrivacy });
export type DemoThreadMutation = z.infer<typeof updateDemoThread>;
export type DemoMessageTarget = z.infer<typeof demoMessageTarget>;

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
