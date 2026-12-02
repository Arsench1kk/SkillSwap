import { db } from "@/db/client";
import { AccountAccessError } from "@/domain/account-participants";
import { containsContactData } from "@/domain/events";
import { allowRateLimitedAttempt } from "@/domain/rate-limit";
import { requireAccountSession } from "@/lib/account-session";
import {
  profileReportInput,
  submitProfileReport,
} from "../../../../src/services/operator/profile-reports";

const headers = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  try {
    const account = await requireAccountSession(request.headers);
    const input = profileReportInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success)
      return Response.json(
        { error: "invalid_request" },
        { status: 400, headers },
      );

    if (input.data.details && containsContactData(input.data.details))
      return Response.json(
        { error: "contact_details" },
        { status: 400, headers },
      );

    if (
      !(await allowRateLimitedAttempt(
        db,
        "mentor-profile-report-account",
        account.authUserId,
        5,
      ))
    )
      return Response.json({ error: "rate_limited" }, { status: 429, headers });

    const stored = await submitProfileReport(db, account, input.data);
    return stored
      ? Response.json({ ok: true }, { status: 201, headers })
      : Response.json(
          { error: "profile_unavailable" },
          { status: 404, headers },
        );
  } catch (error) {
    if (error instanceof AccountAccessError) {
      return Response.json(
        { error: error.code },
        {
          status: error.code === "unauthorized" ? 401 : 403,
          headers,
        },
      );
    }
    return Response.json(
      { error: "report_unavailable" },
      { status: 503, headers },
    );
  }
}
