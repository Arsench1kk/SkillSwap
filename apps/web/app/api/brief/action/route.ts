import { z } from "zod";
import { db } from "@/db/client";
import { allowRateLimitedAttempt } from "@/domain/rate-limit";
import { verifyPrivateLink } from "@/domain/private-links";
import { localeFromHeaders } from "@/src/i18n/resolve";
import { createTranslator } from "@/src/i18n/translate";
import {
  briefActionInput,
  respondToBrief,
} from "../../../../src/services/mentor/respond-to-brief";

const payloadSchema = briefActionInput.extend({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export async function POST(request: Request) {
  const t = createTranslator(localeFromHeaders(request.headers));
  const unavailable = (status = 409) =>
    Response.json({ message: t("briefActionUnavailable") }, { status });
  const parsed = payloadSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return unavailable(400);
  const { token, ...input } = parsed.data;

  try {
    const forwardedFor = request.headers
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim();
    const clientIp =
      forwardedFor || request.headers.get("x-real-ip") || "unknown";
    if (
      !(await allowRateLimitedAttempt(
        db,
        "mentor-brief-action-ip",
        clientIp,
        30,
      )) ||
      !(await allowRateLimitedAttempt(db, "mentor-brief-action", token, 10))
    ) {
      return Response.json({ message: t("briefRateLimited") }, { status: 429 });
    }
    const link = await verifyPrivateLink(db, token);
    if (
      link.status !== "valid" ||
      link.purpose !== "mentor_brief" ||
      link.subjectType !== "mentor_brief"
    )
      return unavailable(410);
    return respondToBrief(
      { kind: "private", briefId: link.subjectId, token },
      input,
      t,
    );
  } catch {
    return unavailable(500);
  }
}
