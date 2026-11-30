import { db } from "@/db/client";
import { AccountAccessError } from "@/domain/account-participants";
import { requireAccountSession } from "@/lib/account-session";
import {
  changeOwnedMentorProfile,
  getOwnedMentorProfile,
  mentorProfileAction,
} from "../../../../src/services/profile/owned-mentor-profile";

const headers = { "Cache-Control": "private, no-store" };

function accessError(error: unknown) {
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
    { error: "profile_unavailable" },
    { status: 503, headers },
  );
}

export async function GET(request: Request) {
  try {
    const { authUserId } = await requireAccountSession(
      request.headers,
      "mentor",
    );
    const profile = await db.transaction(
      (tx) => getOwnedMentorProfile(tx, authUserId),
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
    return Response.json({ profile }, { headers });
  } catch (error) {
    return accessError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { authUserId } = await requireAccountSession(
      request.headers,
      "mentor",
    );
    const input = mentorProfileAction.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success)
      return Response.json(
        { error: "invalid_profile" },
        { status: 400, headers },
      );
    const result = await changeOwnedMentorProfile(db, authUserId, input.data);
    return Response.json(result, { status: result.error ? 409 : 200, headers });
  } catch (error) {
    return accessError(error);
  }
}
