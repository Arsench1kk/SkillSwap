import { and, asc, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import {
  authUsers,
  mentorProfileReports,
  mentorProfiles,
  reportCategory,
} from "@/db/schema";
import type { DatabaseExecutor } from "@/db/types";
import {
  findAccountParticipant,
  type AccountRole,
} from "@/domain/account-participants";
import { currentDataOrigin } from "@/domain/event-context";
import { recordEvent } from "@/domain/events";
import { requireActiveOperator } from "@/domain/operator-access";
import { getPublishedMentorProfile } from "../profile/published-mentor-profiles";

export const profileReportInput = z.strictObject({
  publicId: z.uuid(),
  category: z.enum(reportCategory.enumValues),
  details: z.string().trim().max(1000).nullable(),
});

export async function submitProfileReport(
  database: DatabaseExecutor,
  account: { authUserId: string; activeRole: AccountRole },
  input: z.infer<typeof profileReportInput>,
) {
  return database.transaction(async (tx) => {
    await findAccountParticipant(tx, {
      authUserId: account.authUserId,
      role: account.activeRole,
    });
    const profile = await getPublishedMentorProfile(tx, input.publicId);
    if (!profile) return false;
    const [mentor] = await tx
      .select({ id: mentorProfiles.participantId })
      .from(mentorProfiles)
      .where(eq(mentorProfiles.publicId, profile.publicId));
    if (!mentor) return false;

    await tx.insert(mentorProfileReports).values({
      mentorPublicId: profile.publicId,
      reporterAccountId: account.authUserId,
      category: input.category,
      details: input.details || null,
    });
    await recordEvent(
      tx,
      { participantId: mentor.id, dataOrigin: currentDataOrigin() },
      {
        eventName: "mentor_profile_reported",
        reasonCode: input.category,
      },
    );
    return true;
  });
}

export function listOpenProfileReports(
  database: DatabaseExecutor,
  operatorId: string,
) {
  return database.transaction(async (tx) => {
    await requireActiveOperator(tx, operatorId);
    return tx
      .select({
        id: mentorProfileReports.id,
        publicId: mentorProfileReports.mentorPublicId,
        category: mentorProfileReports.category,
        createdAt: mentorProfileReports.createdAt,
      })
      .from(mentorProfileReports)
      .where(isNull(mentorProfileReports.firstRepliedAt))
      .orderBy(
        asc(mentorProfileReports.createdAt),
        asc(mentorProfileReports.id),
      )
      .limit(50);
  });
}

export function readProfileReport(
  database: DatabaseExecutor,
  operatorId: string,
  reportId: string,
) {
  return database.transaction(async (tx) => {
    await requireActiveOperator(tx, operatorId);
    const [report] = await tx
      .select({
        id: mentorProfileReports.id,
        publicId: mentorProfileReports.mentorPublicId,
        category: mentorProfileReports.category,
        createdAt: mentorProfileReports.createdAt,
        details: sql<
          string | null
        >`case when ${mentorProfileReports.createdAt} > ${reportTextCutoff()}::timestamptz then ${mentorProfileReports.details} end`,
        firstRepliedAt: mentorProfileReports.firstRepliedAt,
        replyEmail: authUsers.email,
      })
      .from(mentorProfileReports)
      .leftJoin(
        authUsers,
        eq(authUsers.id, mentorProfileReports.reporterAccountId),
      )
      .where(eq(mentorProfileReports.id, z.uuid().parse(reportId)));
    return report ?? null;
  });
}

export function recordProfileReportReply(
  database: DatabaseExecutor,
  operatorId: string,
  reportId: string,
) {
  return database.transaction(async (tx) => {
    const firstRepliedBy = await requireActiveOperator(tx, operatorId);
    const [report] = await tx
      .update(mentorProfileReports)
      .set({ firstRepliedAt: new Date(), firstRepliedBy })
      .where(
        and(
          eq(mentorProfileReports.id, z.uuid().parse(reportId)),
          isNull(mentorProfileReports.firstRepliedAt),
        ),
      )
      .returning({ id: mentorProfileReports.id });
    return report ?? null;
  });
}

const textRetentionMs = 30 * 86_400_000;
const reportTextCutoff = () =>
  new Date(Date.now() - textRetentionMs).toISOString();

export async function purgeExpiredProfileReportText(
  database: DatabaseExecutor,
) {
  const cutoff = new Date(reportTextCutoff());
  const result = await database
    .update(mentorProfileReports)
    .set({ details: null })
    .where(
      and(
        isNotNull(mentorProfileReports.details),
        lte(mentorProfileReports.createdAt, cutoff),
      ),
    );
  return result.rowCount ?? 0;
}
