import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { learnerRequests } from "@/db/schema";
import { verifyPrivateLink } from "@/domain/private-links";
import { allowRateLimitedAttempt } from "@/domain/rate-limit";
import {
  actOnLearnerStatus,
  learnerActionResponse,
  learnerStatusActionInput,
} from "../../../../src/services/learner/learner-status-action";

const actionSchema = learnerStatusActionInput.extend({
  token: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  try {
    if (
      !(await allowRateLimitedAttempt(
        db,
        "learner-status-action",
        parsed.data.token,
        10,
      ))
    ) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    const verified = await verifyPrivateLink(db, parsed.data.token);
    if (
      verified.status !== "valid" ||
      verified.purpose !== "learner_status" ||
      verified.subjectType !== "learner_request"
    ) {
      return NextResponse.json({ error: "link_unavailable" }, { status: 410 });
    }
    const [requestRow] = await db
      .select({ id: learnerRequests.id })
      .from(learnerRequests)
      .where(eq(learnerRequests.id, verified.subjectId))
      .limit(1);
    if (!requestRow)
      return NextResponse.json({ error: "link_unavailable" }, { status: 410 });

    return await learnerActionResponse(
      actOnLearnerStatus(db, requestRow.id, parsed.data),
    );
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      const details = error as {
        name?: unknown;
        code?: unknown;
        constraint?: unknown;
      };
      console.error("[request-status] action failed", {
        name: details?.name,
        code: details?.code,
        constraint: details?.constraint,
      });
    }
    return NextResponse.json({ error: "action_unavailable" }, { status: 503 });
  }
}
