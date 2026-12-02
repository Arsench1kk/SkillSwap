import { t } from "@/messages/en";

export function opsReplyMessage(
  configuredHours = process.env.OPS_REPLY_HOURS,
  translate: (key: "briefOpsReplyHours") => string = t,
): string | null {
  if (!configuredHours || !/^\d+$/.test(configuredHours)) return null;
  return translate("briefOpsReplyHours").replace("{hours}", configuredHours);
}
