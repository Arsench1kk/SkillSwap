import { and, asc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { learnerRequests, matches, sessions } from "@/db/schema";
import type { DatabaseExecutor } from "@/db/types";
import {
  findAccountParticipant,
  type AccountRole,
} from "@/domain/account-participants";

export async function listAccountSessions(
  database: DatabaseExecutor,
  account: { authUserId: string; activeRole: AccountRole },
) {
  return database.transaction(
    async (tx) => {
      const participant = await findAccountParticipant(tx, {
        authUserId: account.authUserId,
        role: account.activeRole,
      });
      if (!participant) return [];

      return tx
        .select({
          id: sessions.id,
          task: learnerRequests.taskDescription,
          startsAt: sessions.startsAt,
          completionState: sessions.completionState,
        })
        .from(sessions)
        .innerJoin(matches, eq(matches.id, sessions.matchId))
        .innerJoin(learnerRequests, eq(learnerRequests.id, matches.requestId))
        .where(
          and(
            eq(
              participant.role === "learner"
                ? learnerRequests.participantId
                : matches.mentorParticipantId,
              participant.participantId,
            ),
            sessionVisibleToConfirmedPair(),
          ),
        )
        .orderBy(sql`${sessions.startsAt} asc nulls last`, asc(sessions.id));
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** The same membership gate applies to the signed-in list and exact links. */
export function sessionVisibleToConfirmedPair() {
  return and(
    eq(matches.humanDecision, "accepted"),
    isNotNull(matches.learnerAcceptedAt),
    isNotNull(matches.mentorAcceptedAt),
    or(
      eq(matches.status, "accepted"),
      and(
        eq(matches.status, "withdrawn"),
        inArray(sessions.completionState, ["cancelled", "no_show"]),
      ),
    ),
  );
}
