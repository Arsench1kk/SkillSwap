import { z } from "zod";
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const noticeSettings = z.strictObject({
  messages: z.boolean(),
  offers: z.boolean(),
  reminders: z.boolean(),
  wallet: z.boolean(),
  achievements: z.boolean(),
  recommendations: z.boolean(),
  lead: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  quiet: z.boolean(),
  start: time,
  end: time,
});
export type NoticeSettings = z.infer<typeof noticeSettings>;
export const noticeDefaults: NoticeSettings = {
  messages: true,
  offers: true,
  reminders: true,
  wallet: true,
  achievements: true,
  recommendations: true,
  lead: 30,
  quiet: false,
  start: "22:00",
  end: "08:00",
};
