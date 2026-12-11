// Offline only. Feed a separately authorized synthetic response on stdin.
// This command has no provider client and never writes the original content.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { demoGeneratedLearningAdvice } from "../../src/contracts/demo-ai";
import { companionResponse } from "../../src/contracts/demo-companion";
import {
  inspectDeepSeekCompletion,
  isSafeLearningText,
} from "../../src/services/demo/deepseek-completion";

const flows = z.enum(["plan", "companion", "board"]);
const knownFields = new Set([
  "focus",
  "steps",
  "outcome",
  "title",
  "body",
  "items",
  "kind",
]);
const companionKinds = companionResponse.shape.kind;

function redact(value: unknown, key?: string): unknown {
  if (typeof value === "string") {
    if (key === "kind" && companionKinds.safeParse(value).success) return value;
    const masked = value.replace(/\S/g, "x");
    return isSafeLearningText(value) ? masked : "@xx" + masked.slice(3);
  }
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([field, item], index) => [
        knownFields.has(field) ? field : `extra_${index}`,
        redact(item, field),
      ]),
    );
  }
  return typeof value === "number" ? 0 : value;
}

function redactContent(content: string) {
  if (content.length > 6000 || !content.trim())
    return content.replace(/\S/g, "x");
  try {
    return JSON.stringify(redact(JSON.parse(content)));
  } catch {
    // Preserve JSON punctuation, never the unparsed words or digits.
    return content.replace(/[^\s{}[\],:"\\]/g, "x");
  }
}

function schemaFor(flow: z.infer<typeof flows>): z.ZodType {
  return flow === "plan" ? demoGeneratedLearningAdvice : companionResponse;
}

function summary(inspection: ReturnType<typeof inspectDeepSeekCompletion>) {
  return "reason" in inspection
    ? { code: inspection.reason, issues: inspection.issues }
    : { code: "ACCEPTED" };
}

const candidate = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.unknown() }) })),
});
const stored = z.object({
  flow: flows,
  envelope: z.unknown(),
});

function main() {
  const [action, arg, confirmation] = process.argv.slice(2);
  if (action === "capture" && confirmation === "--synthetic") {
    const flow = flows.parse(arg);
    const input = readFileSync(0, "utf8");
    if (Buffer.byteLength(input) > 128_000) throw Error();
    const payload: unknown = JSON.parse(input);
    const schema = schemaFor(flow);
    const original = inspectDeepSeekCompletion(payload, schema);
    const parsed = candidate.safeParse(payload);
    const envelope = parsed.success
      ? {
          model: original.metadata.providerModel,
          usage: original.metadata.usage,
          choices: parsed.data.choices.map(({ message: { content } }) => ({
            finish_reason: original.metadata.finishReason,
            message: {
              content:
                typeof content === "string"
                  ? redactContent(content)
                  : redact(content),
            },
          })),
        }
      : undefined;
    const expected = summary(original);
    const samePath =
      envelope !== undefined &&
      JSON.stringify(summary(inspectDeepSeekCompletion(envelope, schema))) ===
        JSON.stringify(expected);
    const output = join(
      mkdtempSync(join(tmpdir(), "skillswap-deepseek-replay-")),
      "capture.json",
    );
    writeFileSync(
      output,
      JSON.stringify(
        {
          flow,
          expected,
          metadata: original.metadata,
          ...(samePath && { envelope }),
        },
        null,
        2,
      ) + "\n",
      { flag: "wx", mode: 0o600 },
    );
    console.log(output);
    return;
  }

  if (action === "replay" && arg) {
    const data = stored.parse(JSON.parse(readFileSync(arg, "utf8")));
    if (data.envelope === undefined) {
      console.error(
        "Capture has diagnostics only. The redacted response could not reproduce the same path.",
      );
      process.exitCode = 1;
      return;
    }
    console.log(
      JSON.stringify(
        summary(inspectDeepSeekCompletion(data.envelope, schemaFor(data.flow))),
      ),
    );
    return;
  }
  throw Error();
}

try {
  main();
} catch {
  console.error(
    "Offline replay failed. Use capture <plan|companion|board> --synthetic or replay <capture-file>.",
  );
  process.exitCode = 1;
}
