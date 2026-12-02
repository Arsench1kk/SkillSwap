import { z } from "zod";
import { db } from "@/db/client";
import {
  AccountAccessError,
  findAccountParticipant,
} from "@/domain/account-participants";
import { getAccountMentorBrief } from "@/domain/mentor-brief-page";
import { allowRateLimitedAttempt } from "@/domain/rate-limit";
import { requireAccountSession } from "@/lib/account-session";
import { localeFromHeaders } from "@/src/i18n/resolve";
import { createTranslator } from "@/src/i18n/translate";
import {
  briefActionInput,
  respondToBrief,
} from "../../../../../src/services/mentor/respond-to-brief";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };

function invitationError(error: unknown) {
  if (error instanceof AccountAccessError)
    return Response.json(
      { error: error.code },
      { status: error.code === "unauthorized" ? 401 : 403, headers },
    );
  if (error instanceof z.ZodError)
    return Response.json(
      { error: "invitation_unavailable" },
      { status: 404, headers },
    );
  return Response.json(
    { error: "invitations_unavailable" },
    { status: 503, headers },
  );
}

async function inviteIdentity(request: Request, context: Context) {
  const { authUserId } = await requireAccountSession(request.headers, "mentor");
  const { id } = await context.params;
  return { authUserId, briefId: z.uuid().parse(id) };
}

export async function GET(request: Request, context: Context) {
  try {
    const { authUserId, briefId } = await inviteIdentity(request, context);
    const mentor = await findAccountParticipant(db, {
      authUserId,
      role: "mentor",
    });
    const brief =
      mentor &&
      (await getAccountMentorBrief(
        briefId,
        mentor.participantId,
        localeFromHeaders(request.headers),
      ));
    if (!brief || brief.state === "expired")
      return Response.json(
        { error: "invitation_unavailable" },
        { status: 404, headers },
      );
    return Response.json({ brief }, { headers });
  } catch (error) {
    return invitationError(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { authUserId, briefId } = await inviteIdentity(request, context);
    const input = briefActionInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success)
      return Response.json(
        { error: "invalid_request" },
        { status: 400, headers },
      );
    const locale = localeFromHeaders(request.headers);
    const t = createTranslator(locale);
    if (
      !(await allowRateLimitedAttempt(
        db,
        "mentor-brief-account-action",
        authUserId,
        10,
      ))
    )
      return Response.json(
        { message: t("briefRateLimited") },
        { status: 429, headers },
      );
    const mentor = await findAccountParticipant(db, {
      authUserId,
      role: "mentor",
    });
    if (!mentor)
      return Response.json(
        { error: "invitation_unavailable" },
        { status: 404, headers },
      );
    const response = await respondToBrief(
      { kind: "account", briefId, mentorParticipantId: mentor.participantId },
      input.data,
      t,
    );
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return invitationError(error);
  }
}
