import { z } from "zod";
import { db } from "@/db/client";
import { getPublishedMentorProfile } from "../../../../../src/services/profile/published-mentor-profiles";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ publicId: string }> },
) {
  const parsed = z.uuid().safeParse((await params).publicId);
  if (!parsed.success)
    return Response.json(
      { error: "profile_unavailable" },
      { status: 404, headers },
    );
  try {
    const profile = await getPublishedMentorProfile(db, parsed.data);
    return profile
      ? Response.json({ profile }, { headers })
      : Response.json(
          { error: "profile_unavailable" },
          { status: 404, headers },
        );
  } catch {
    return Response.json(
      { error: "profile_read_failed" },
      { status: 503, headers },
    );
  }
}
