import {
  and,
  asc,
  eq,
  exists,
  isNotNull,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import { mentorProfiles, skillEvidence } from "@/db/schema";
import type { DatabaseExecutor } from "@/db/types";

// Match obvious contact values and links both during writes and when reading
// legacy public fields. The predicate also excludes them from search matches.
const privateTextPattern = String.raw`@|://|www\.|[a-z0-9_-]+\.[a-z]{2,}/|[0-9]([\s().+-]*[0-9]){8,}`;
const privateText = new RegExp(privateTextPattern, "i");

export function isSafePublicProfileText(value: string) {
  return !privateText.test(value);
}

export function isPublicProfileColumn(column: SQLWrapper) {
  return sql`btrim(${column}) <> '' and ${column} !~* ${privateTextPattern}`;
}

export function verifiedMentorTopics(database: DatabaseExecutor, filter?: SQL) {
  return database
    .selectDistinct({ topic: skillEvidence.topic })
    .from(skillEvidence)
    .where(
      and(
        eq(skillEvidence.mentorParticipantId, mentorProfiles.participantId),
        eq(skillEvidence.verificationState, "verified"),
        isPublicProfileColumn(skillEvidence.topic),
        filter,
      ),
    )
    .orderBy(asc(skillEvidence.topic));
}

export function hasCompleteVerifiedProfile(database: DatabaseExecutor) {
  return and(
    eq(mentorProfiles.studentStatusVerified, true),
    isNotNull(mentorProfiles.city),
    isPublicProfileColumn(mentorProfiles.displayName),
    exists(verifiedMentorTopics(database)),
  );
}
