import { z } from "zod";

export const demoExchangeKinds = ["SWAP", "LESSON"] as const;
export const demoExchangeStatuses = [
  "proposed",
  "scheduled",
  "in_progress",
  "disputed",
  "completed",
  "cancelled",
  "declined",
  "expired",
  "resolved",
] as const;
export const demoLessonStatuses = [
  "scheduled",
  "started",
  "awaiting",
  "confirmed",
  "cancelled",
] as const;
export const demoDisputeDecisions = [
  "initiator_fulfilled",
  "partner_fulfilled",
  "refund_all",
  "fulfill",
] as const;

export const exchangeRules = {
  offerHours: 48,
  fulfillmentHours: 14 * 24,
  confirmationHours: 48,
  minutes: 45,
} as const;

const slots = z
  .array(z.iso.datetime({ offset: true }))
  .min(1)
  .max(2);
const revision = z.number().int().min(1);
const allowOutsideAvailability = z.boolean().optional();

export const demoExchangeMilestones = [
  "offer_sent",
  "offer_revised",
  "offer_accepted",
  "offer_declined",
  "offer_expired",
  "session_started",
  "session_confirmed",
  "session_no_show_verified",
  "exchange_completed",
  "exchange_cancelled",
  "dispute_opened",
  "dispute_resolved",
] as const;

export const demoExchangeInput = z.strictObject({
  id: z.uuid(),
  partner: z.uuid(),
  match: z.uuid(),
  skill: z.string().trim().min(1).max(50),
  kind: z.enum(demoExchangeKinds),
  slots,
  allowOutsideAvailability,
  goal: z.string().trim().min(1).max(280),
});

export const demoExchangeAction = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("accept"),
    revision,
    acknowledgeOutsideAvailability: z.boolean().optional(),
  }),
  z.strictObject({ action: z.literal("decline"), revision }),
  z.strictObject({
    action: z.literal("counter"),
    revision,
    slots,
    allowOutsideAvailability,
  }),
  z.strictObject({
    action: z.literal("reschedule"),
    revision,
    slots,
    allowOutsideAvailability,
  }),
  z.strictObject({ action: z.literal("cancel") }),
  z.strictObject({ action: z.literal("start"), lessonId: z.uuid() }),
  z.strictObject({ action: z.literal("teach_complete"), lessonId: z.uuid() }),
  z.strictObject({ action: z.literal("confirm"), lessonId: z.uuid() }),
  z.strictObject({
    action: z.literal("dispute"),
    reason: z.string().trim().min(5).max(280),
  }),
]);

export const demoDisputeInput = z.strictObject({
  decision: z.enum(demoDisputeDecisions),
  note: z.string().trim().min(5).max(280),
  noShowLessonId: z.uuid().optional(),
  previewToken: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

export type DemoExchangeKind = (typeof demoExchangeKinds)[number];
export type DemoExchangeStatus = (typeof demoExchangeStatuses)[number];
export type DemoLessonStatus = (typeof demoLessonStatuses)[number];
export type DemoDisputeDecision = (typeof demoDisputeDecisions)[number];
export type DemoExchangeInput = z.infer<typeof demoExchangeInput>;
export type DemoExchangeAction = z.infer<typeof demoExchangeAction>;
export type DemoDisputeInput = z.infer<typeof demoDisputeInput>;

export const demoDisputePreviewInput = z.strictObject({
  decision: z.enum(demoDisputeDecisions),
  noShowLessonId: z.uuid().optional(),
});

export type DemoSettlementParty = {
  side: "initiator" | "partner";
  reserved: number;
  returned: number;
  transfer: number;
  bonus: number;
};

export type DemoDecisionPreview = {
  decision: DemoDisputeDecision;
  allowed: boolean;
  status: "resolved";
  reason?: "changed" | "not_allowed";
  token?: string;
  parties?: [DemoSettlementParty, DemoSettlementParty];
};

type Dispute = {
  reason: string;
  decision: DemoDisputeDecision | null;
  note: string | null;
  noShowLessonId?: string;
};

export type DemoExchange = {
  id: string;
  kind: DemoExchangeKind;
  status: DemoExchangeStatus;
  revision: number;
  partner: string;
  partnerSynthetic?: boolean;
  partnerAvatar?: string;
  self?: string;
  selfSynthetic?: boolean;
  selfAvatar?: string;
  isInitiator: boolean;
  needsDecision: boolean;
  cost: number;
  goal: string;
  createdAt: string;
  expiresAt: string;
  deadlineAt: string | null;
  lessons: {
    id: string;
    skill: string;
    role: "teach" | "learn";
    startsAt: string;
    startedAt?: string;
    status: DemoLessonStatus;
    outsideAvailability?: boolean;
  }[];
  cancellation: "none" | "requested_by_you" | "requested_by_partner";
  dispute: Dispute | null;
  resolution: string | null;
  held: number;
  partnerHeld?: number;
  suggestedSlots?: string[];
  history?: {
    id: string;
    event: (typeof demoExchangeMilestones)[number];
    occurredAt: string;
    revision?: number;
    sessionId?: string;
  }[];
  financialResult?: {
    returned: number;
    bonus: number;
    transfer: number;
  };
};

export type DemoDispute = {
  id: string;
  kind: DemoExchangeKind;
  status: DemoExchangeStatus;
  createdAt: string;
  dispute: Dispute | null;
  parties: [string, string];
  openedAt?: string;
  resolvedAt?: string;
  reviewer?: string;
  availableDecisions?: Partial<Record<DemoDisputeDecision, boolean>>;
  people?: {
    name: string;
    avatar?: string;
    synthetic?: boolean;
    held: number;
  }[];
  history?: {
    id: string;
    event: string;
    occurredAt: string;
    sessionId?: string;
  }[];
  financialResult?: [DemoSettlementParty, DemoSettlementParty];
  lessons: {
    id: string;
    skill: string;
    teacher: string;
    startsAt: string;
    status: DemoLessonStatus;
    canVerifyNoShow: boolean;
  }[];
  cost: number;
};
