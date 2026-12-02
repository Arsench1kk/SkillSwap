import { db } from "@/db/client";
import { AccountAccessError } from "@/domain/account-participants";
import { requireAccountSession } from "@/lib/account-session";
import { listAccountSessions } from "../../../../src/services/sessions/account-sessions";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const account = await requireAccountSession(request.headers);
    return Response.json(
      { sessions: await listAccountSessions(db, account) },
      { headers },
    );
  } catch (error) {
    if (error instanceof AccountAccessError)
      return Response.json(
        { error: error.code },
        { status: error.code === "unauthorized" ? 401 : 403, headers },
      );
    return Response.json(
      { error: "sessions_unavailable" },
      { status: 503, headers },
    );
  }
}
