import { z } from "zod";
import type { DatabaseExecutor } from "@/db/types";
import { currentDataOrigin } from "@/domain/event-context";
import {
  cancelLearnerRequest,
  confirmLearnerMatch,
  declineLearnerMatch,
  updateLearnerRequest,
} from "./request-actions";

export const learnerStatusActionInput = z
  .object({
    action: z.enum(["cancel", "confirm", "decline", "update"]),
    proposal: z
      .object({ matchId: z.uuid(), startsAt: z.iso.datetime() })
      .strict()
      .optional(),
    deadline: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    windows: z
      .array(
        z.object({ start: z.string().min(1), end: z.string().min(1) }).strict(),
      )
      .min(2)
      .max(3)
      .optional(),
  })
  .strict();

export function actOnLearnerStatus(
  database: DatabaseExecutor,
  requestId: string,
  input: z.infer<typeof learnerStatusActionInput>,
  learnerId?: string,
) {
  const context = {
    requestId,
    learnerId,
    dataOrigin: currentDataOrigin(),
    proposal: input.proposal,
  };
  switch (input.action) {
    case "update":
      if (!input.deadline || !input.windows)
        return Promise.resolve({
          ok: false as const,
          error: "state_changed" as const,
        });
      return updateLearnerRequest(
        database,
        { deadline: input.deadline, windows: input.windows },
        context,
      );
    case "cancel":
      return cancelLearnerRequest(database, context);
    case "decline":
      return declineLearnerMatch(database, context);
    case "confirm":
      return confirmLearnerMatch(database, context);
  }
}

export async function learnerActionResponse(
  result: ReturnType<typeof actOnLearnerStatus>,
) {
  const action = await result;
  return Response.json(action.ok ? { ok: true } : { error: action.error }, {
    status: action.ok ? 200 : action.error === "invalid_update" ? 400 : 409,
    headers: { "Cache-Control": "private, no-store" },
  });
}
