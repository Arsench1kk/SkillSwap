import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { mentorProfiles, participants } from "@/db/schema";
import type { DatabaseExecutor } from "@/db/types";
import { currentDataOrigin } from "@/domain/event-context";
import { recordEvent } from "@/domain/events";
import { requireActiveOperator } from "@/domain/operator-access";

export function moderateMentorProfile(
  database: DatabaseExecutor,
  input: { operatorId: string; publicId: string; action: "restrict" | "lift" },
) {
  const publicId = z.uuid().parse(input.publicId);
  return database.transaction(async (tx) => {
    const actorParticipantId = await requireActiveOperator(
      tx,
      input.operatorId,
    );
    const [mentor] = await tx
      .select({ participantId: participants.participantId })
      .from(participants)
      .innerJoin(
        mentorProfiles,
        eq(mentorProfiles.participantId, participants.participantId),
      )
      .where(
        and(
          eq(mentorProfiles.publicId, publicId),
          eq(participants.status, "active"),
          eq(participants.role, "mentor"),
        ),
      )
      .for("share", { of: participants });
    if (!mentor) return null;

    const restrict = input.action === "restrict";
    const [updated] = await tx
      .update(mentorProfiles)
      .set({ publication: restrict ? "restricted" : "hidden" })
      .where(
        and(
          eq(mentorProfiles.participantId, mentor.participantId),
          inArray(
            mentorProfiles.publication,
            restrict ? ["published", "hidden"] : ["restricted"],
          ),
        ),
      )
      .returning({ publication: mentorProfiles.publication });
    if (!updated) return null;

    await recordEvent(
      tx,
      {
        participantId: mentor.participantId,
        actorParticipantId,
        dataOrigin: currentDataOrigin(),
      },
      {
        eventName: restrict
          ? "mentor_profile_restricted"
          : "mentor_profile_restriction_lifted",
      },
    );

    return { publicId, publication: updated.publication };
  });
}
