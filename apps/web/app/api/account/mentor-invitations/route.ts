import { AccountAccessError } from "@/domain/account-participants";
import { listAccountMentorInvitations } from "@/domain/mentor-brief-page";
import { requireAccountSession } from "@/lib/account-session";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const { authUserId } = await requireAccountSession(
      request.headers,
      "mentor",
    );
    return Response.json(
      { invitations: await listAccountMentorInvitations(authUserId) },
      { headers },
    );
  } catch (error) {
    if (error instanceof AccountAccessError)
      return Response.json(
        { error: error.code },
        { status: error.code === "unauthorized" ? 401 : 403, headers },
      );
    return Response.json(
      { error: "invitations_unavailable" },
      { status: 503, headers },
    );
  }
}
