import { db } from "@/db/client";
import {
  AccountAccessError,
  findAccountParticipant,
} from "@/domain/account-participants";
import { requireAccountSession } from "@/lib/account-session";
import {
  mentorSearchInput,
  searchPublishedMentorProfiles,
} from "../../../../src/services/profile/published-mentor-profiles";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
};

export async function GET(request: Request) {
  try {
    const session = await requireAccountSession(request.headers);
    const params = new URL(request.url).searchParams;
    const input = mentorSearchInput.safeParse({
      q: params.get("q") ?? undefined,
      city: params.get("city") ?? undefined,
      page: params.get("page") ?? undefined,
    });
    if (!input.success)
      return Response.json(
        { error: "invalid_search" },
        { status: 400, headers },
      );

    const results = await db.transaction(
      async (tx) => {
        await findAccountParticipant(tx, {
          authUserId: session.authUserId,
          role: session.activeRole,
        });
        return searchPublishedMentorProfiles(tx, input.data);
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );

    return Response.json(results, { headers });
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
      { error: "search_unavailable" },
      { status: 503, headers },
    );
  }
}
