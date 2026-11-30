import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { OwnedMentorProfile } from "../../contracts/mentor-profile";
import { mentorCity, mentorProfiles, participants } from "@/db/schema";
import type { DatabaseExecutor } from "@/db/types";
import {
  AccountAccessError,
  findAccountParticipant,
} from "@/domain/account-participants";
import { currentDataOrigin } from "@/domain/event-context";
import { recordEvent, type EventInput } from "@/domain/events";
import {
  hasCompleteVerifiedProfile,
  isSafePublicProfileText,
  verifiedMentorTopics,
} from "./profile-visibility";

export const mentorProfileAction = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("save"),
      displayName: z
        .string()
        .trim()
        .min(1)
        .max(60)
        .refine(isSafePublicProfileText),
      city: z.enum(mentorCity.enumValues),
      experience: z
        .string()
        .trim()
        .max(280)
        .refine(isSafePublicProfileText)
        .transform((value) => value || null),
    })
    .strict(),
  z.object({ action: z.literal("publish") }).strict(),
  z.object({ action: z.literal("hide") }).strict(),
]);

async function readProfile(
  database: DatabaseExecutor,
  mentorId: string,
): Promise<OwnedMentorProfile | null> {
  const [profile] = await database
    .select({
      publicId: mentorProfiles.publicId,
      displayName: mentorProfiles.displayName,
      city: mentorProfiles.city,
      experience: mentorProfiles.experienceStatement,
      publication: mentorProfiles.publication,
      skills: sql<string[]>`array(${verifiedMentorTopics(database)})`,
      canPublish: sql<boolean>`coalesce((${hasCompleteVerifiedProfile(database)} and ${mentorProfiles.publication} <> 'restricted'), false)`,
    })
    .from(mentorProfiles)
    .where(eq(mentorProfiles.participantId, mentorId));
  return profile ?? null;
}

export async function getOwnedMentorProfile(
  database: DatabaseExecutor,
  authUserId: string,
) {
  const owner = await findAccountParticipant(database, {
    authUserId,
    role: "mentor",
  });
  return owner ? readProfile(database, owner.participantId) : null;
}

export async function changeOwnedMentorProfile(
  database: DatabaseExecutor,
  authUserId: string,
  input: z.output<typeof mentorProfileAction>,
) {
  return database.transaction(async (tx) => {
    const owner = await findAccountParticipant(tx, {
      authUserId,
      role: "mentor",
    });
    if (!owner) return { error: "profile_missing" } as const;
    const participantId = owner.participantId;
    const [active] = await tx
      .select({ id: participants.participantId })
      .from(participants)
      .where(
        and(
          eq(participants.participantId, participantId),
          eq(participants.status, "active"),
          isNotNull(participants.consentGivenAt),
          isNull(participants.consentWithdrawnAt),
        ),
      )
      .for("share");
    if (!active) throw new AccountAccessError("participant_withdrawn");
    await tx
      .select({ id: mentorProfiles.participantId })
      .from(mentorProfiles)
      .where(eq(mentorProfiles.participantId, participantId))
      .for("update");
    const before = await readProfile(tx, participantId);
    if (!before) return { error: "profile_missing" } as const;

    let event: EventInput;
    if (input.action === "save") {
      if (
        before.displayName === input.displayName &&
        before.city === input.city &&
        before.experience === input.experience
      )
        return { profile: before };
      await tx
        .update(mentorProfiles)
        .set({
          displayName: input.displayName,
          city: input.city,
          experienceStatement: input.experience,
        })
        .where(eq(mentorProfiles.participantId, participantId));
      event = { eventName: "mentor_profile_updated" };
    } else {
      if (before.publication === "restricted")
        return { error: "profile_restricted" } as const;
      const desired = input.action === "publish" ? "published" : "hidden";
      if (desired === "published" && !before.canPublish)
        return { error: "profile_not_ready" } as const;
      if (before.publication === desired) return { profile: before };
      await tx
        .update(mentorProfiles)
        .set({ publication: desired })
        .where(eq(mentorProfiles.participantId, participantId));
      event = {
        eventName: "mentor_profile_visibility_changed",
        reasonCode: desired,
      };
    }
    await recordEvent(
      tx,
      { participantId, dataOrigin: currentDataOrigin() },
      event,
    );
    return { profile: await readProfile(tx, participantId) };
  });
}
