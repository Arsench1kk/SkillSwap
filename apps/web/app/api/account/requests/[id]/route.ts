import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { learnerRequests } from "@/db/schema";
import {
  AccountAccessError,
  findAccountParticipant,
} from "@/domain/account-participants";
import { getAccountLearnerStatus } from "@/domain/learner-status";
import { allowRateLimitedAttempt } from "@/domain/rate-limit";
import { requireAccountSession } from "@/lib/account-session";
import {
  actOnLearnerStatus,
  learnerActionResponse,
  learnerStatusActionInput,
} from "../../../../../src/services/learner/learner-status-action";

type RouteContext = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };

function unavailable() {
  return Response.json(
    { error: "request_unavailable" },
    { status: 404, headers },
  );
}

function failed(error: unknown) {
  if (error instanceof AccountAccessError)
    return Response.json(
      { error: error.code },
      { status: error.code === "unauthorized" ? 401 : 403, headers },
    );
  if (error instanceof z.ZodError) return unavailable();
  return Response.json(
    { error: "action_unavailable" },
    { status: 503, headers },
  );
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { authUserId } = await requireAccountSession(
      request.headers,
      "learner",
    );
    const id = z.uuid().parse((await context.params).id);
    const page = await db.transaction(
      async (tx) => {
        const learner = await findAccountParticipant(tx, {
          authUserId,
          role: "learner",
        });
        return learner
          ? getAccountLearnerStatus(tx, id, learner.participantId)
          : null;
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
    if (!page || page.state === "expired") return unavailable();
    return Response.json({ page }, { headers });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { authUserId } = await requireAccountSession(
      request.headers,
      "learner",
    );
    const id = z.uuid().parse((await context.params).id);
    const input = learnerStatusActionInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success)
      return Response.json(
        { error: "invalid_request" },
        { status: 400, headers },
      );
    if (
      !(await allowRateLimitedAttempt(
        db,
        "learner-status-account-action",
        authUserId,
        10,
      ))
    )
      return Response.json({ error: "rate_limited" }, { status: 429, headers });
    const learner = await findAccountParticipant(db, {
      authUserId,
      role: "learner",
    });
    if (!learner) return unavailable();
    const [owned] = await db
      .select({ id: learnerRequests.id })
      .from(learnerRequests)
      .where(
        and(
          eq(learnerRequests.id, id),
          eq(learnerRequests.participantId, learner.participantId),
        ),
      );
    if (!owned) return unavailable();
    return await learnerActionResponse(
      actOnLearnerStatus(db, id, input.data, learner.participantId),
    );
  } catch (error) {
    return failed(error);
  }
}
