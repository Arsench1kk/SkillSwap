import { z } from "zod";
import { containsContactData } from "@/src/domain/events";

const finishReasons = z.enum([
  "stop",
  "length",
  "content_filter",
  "tool_calls",
  "insufficient_system_resource",
  "function_call",
]);
const completion = z.object({
  model: z.string().optional(),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional(),
      total_tokens: z.number().int().nonnegative().optional(),
      prompt_cache_hit_tokens: z.number().int().nonnegative().optional(),
      prompt_cache_miss_tokens: z.number().int().nonnegative().optional(),
      completion_tokens_details: z
        .object({
          reasoning_tokens: z.number().int().nonnegative().optional(),
          safety_tokens: z.number().int().nonnegative().optional(),
        })
        .optional(),
    })
    .optional()
    .catch(undefined),
  choices: z.unknown(),
});
const responseChoices = z.array(
  z.object({
    finish_reason: z.unknown(),
    message: z.object({ content: z.unknown() }),
  }),
);

// Keep diagnostic paths limited to the fields defined in our own contracts.
const publicFields = new Set([
  "focus",
  "steps",
  "outcome",
  "skill",
  "level",
  "title",
  "body",
  "kind",
  "items",
]);
export type ProviderValidationIssue = {
  code: string;
  path: (number | string)[];
  receivedType?: string;
  unknownFieldCount?: number;
};

type Metadata = {
  providerModel?: string;
  finishReason?: z.infer<typeof finishReasons> | "unknown";
  contentBytes?: number;
  usage?: z.infer<typeof completion>["usage"];
};
type Rejection =
  | "INVALID_ENVELOPE"
  | "INCOMPLETE_RESPONSE"
  | "EMPTY_RESPONSE"
  | "TRUNCATED_RESPONSE"
  | "INVALID_JSON"
  | "SCHEMA_VALIDATION_FAILED"
  | "UNSUPPORTED_CONTENT";
type Inspection<T> =
  | { value: T; metadata: Metadata }
  | {
      reason: Rejection;
      metadata: Metadata;
      issues?: ProviderValidationIssue[];
    };

function receivedFieldType(json: unknown, key: string) {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return;
  const fields = json as Record<string, unknown>;
  if (!Object.hasOwn(fields, key)) return "missing";
  const received = fields[key];
  if (received === null) return "null";
  return Array.isArray(received) ? "array" : typeof received;
}

export function isSafeLearningText(value: string): boolean {
  return !containsContactData(value) && !/(?:https?:\/\/|www\.)/i.test(value);
}

export function inspectDeepSeekCompletion<T>(
  payload: unknown,
  schema: z.ZodType<T>,
): Inspection<T> {
  const parsed = completion.safeParse(payload);
  if (!parsed.success) return { reason: "INVALID_ENVELOPE", metadata: {} };
  const { model, usage } = parsed.data;
  const metadata: Metadata = {
    providerModel:
      model === "deepseek-flash" ||
      (model && /^DeepSeek-V4\.1-Flash-(?:1017|1214)$/i.test(model))
        ? model
        : undefined,
    usage,
  };
  const parsedChoices = responseChoices.safeParse(parsed.data.choices);
  if (!parsedChoices.success) return { reason: "INVALID_ENVELOPE", metadata };
  const choices = parsedChoices.data;
  if (!choices.length) return { reason: "EMPTY_RESPONSE", metadata };
  if (choices.length !== 1) return { reason: "INVALID_ENVELOPE", metadata };
  const { finish_reason, message } = choices[0];
  metadata.finishReason =
    finishReasons.safeParse(finish_reason).data ?? "unknown";
  const content = message.content;
  if (typeof content === "string")
    metadata.contentBytes = Buffer.byteLength(content);
  if (metadata.finishReason === "length")
    return { reason: "TRUNCATED_RESPONSE", metadata };
  if (metadata.finishReason === "content_filter")
    return { reason: "UNSUPPORTED_CONTENT", metadata };
  if (metadata.finishReason !== "stop")
    return { reason: "INCOMPLETE_RESPONSE", metadata };
  if (content === null || (typeof content === "string" && !content.trim()))
    return { reason: "EMPTY_RESPONSE", metadata };
  if (typeof content !== "string")
    return { reason: "INVALID_ENVELOPE", metadata };
  if (content.trim().length > 6000)
    return { reason: "UNSUPPORTED_CONTENT", metadata };

  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch {
    return { reason: "INVALID_JSON", metadata };
  }
  const value = schema.safeParse(json);
  if (!value.success) {
    return {
      reason: "SCHEMA_VALIDATION_FAILED",
      metadata,
      issues: value.error.issues.slice(0, 8).map((issue) => {
        const { code, path } = issue;
        const root = path[0];
        const receivedType =
          path.length === 1 &&
          typeof root === "string" &&
          publicFields.has(root)
            ? receivedFieldType(json, root)
            : undefined;
        return {
          code,
          path: path.map((key) =>
            typeof key === "number"
              ? key
              : typeof key === "string" && publicFields.has(key)
                ? key
                : "*",
          ),
          ...(receivedType && { receivedType }),
          ...(code === "unrecognized_keys" && {
            unknownFieldCount: issue.keys.length,
          }),
        };
      }),
    };
  }
  if (!isSafeLearningText(JSON.stringify(value.data)))
    return { reason: "UNSUPPORTED_CONTENT", metadata };
  return { value: value.data, metadata };
}
