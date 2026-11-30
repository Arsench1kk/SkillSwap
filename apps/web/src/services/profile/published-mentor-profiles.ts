import {
  and,
  asc,
  eq,
  exists,
  isNotNull,
  isNull,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import { z } from "zod";
import {
  mentorCity,
  mentorProfiles,
  participants,
  skillEvidence,
} from "@/db/schema";
import type { DatabaseExecutor } from "@/db/types";
import {
  hasCompleteVerifiedProfile,
  isPublicProfileColumn,
  verifiedMentorTopics,
} from "./profile-visibility";

export const mentorSearchInput = z
  .object({
    q: z.string().trim().max(100).default(""),
    city: z.enum(mentorCity.enumValues).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
  })
  .strict();

const PAGE_SIZE = 20;

function includesText(column: SQLWrapper, query: string) {
  return sql`strpos(lower(${column}), lower(${query})) > 0`;
}

function publishedMentorProfiles(
  database: DatabaseExecutor,
  filter: { publicId: string } | z.output<typeof mentorSearchInput>,
) {
  const topics = verifiedMentorTopics(database);
  const eligible = and(
    eq(mentorProfiles.publication, "published"),
    eq(participants.role, "mentor"),
    eq(participants.status, "active"),
    isNotNull(participants.consentGivenAt),
    isNull(participants.consentWithdrawnAt),
    hasCompleteVerifiedProfile(database),
  );
  const requested =
    "publicId" in filter
      ? eq(mentorProfiles.publicId, filter.publicId)
      : and(
          filter.city ? eq(mentorProfiles.city, filter.city) : undefined,
          filter.q
            ? or(
                includesText(mentorProfiles.displayName, filter.q),
                exists(
                  verifiedMentorTopics(
                    database,
                    includesText(skillEvidence.topic, filter.q),
                  ),
                ),
              )
            : undefined,
        );

  return database
    .select({
      publicId: mentorProfiles.publicId,
      displayName: sql<string>`btrim(${mentorProfiles.displayName})`,
      city: sql<(typeof mentorCity.enumValues)[number]>`${mentorProfiles.city}`,
      experience: sql<
        string | null
      >`case when ${isPublicProfileColumn(mentorProfiles.experienceStatement)} then btrim(${mentorProfiles.experienceStatement}) end`,
      skills: sql<string[]>`array(${topics})`,
    })
    .from(mentorProfiles)
    .innerJoin(
      participants,
      eq(participants.participantId, mentorProfiles.participantId),
    )
    .where(and(eligible, requested));
}

export type PublishedMentorProfile = Awaited<
  ReturnType<typeof publishedMentorProfiles>
>[number];

export async function getPublishedMentorProfile(
  database: DatabaseExecutor,
  publicId: string,
) {
  const [profile] = await publishedMentorProfiles(database, { publicId }).limit(
    1,
  );
  return profile ?? null;
}

export async function searchPublishedMentorProfiles(
  database: DatabaseExecutor,
  input: z.output<typeof mentorSearchInput>,
) {
  const found = await publishedMentorProfiles(database, input)
    .orderBy(
      sql`lower(btrim(${mentorProfiles.displayName}))`,
      asc(mentorProfiles.publicId),
    )
    .limit(PAGE_SIZE + 1)
    .offset((input.page - 1) * PAGE_SIZE);
  return {
    profiles: found.slice(0, PAGE_SIZE),
    hasMore: found.length > PAGE_SIZE,
  };
}
