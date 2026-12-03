import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  learnerRequests,
  matches,
  mentorBriefs,
  participants,
  sessions,
} from "@/db/schema";
import {
  hasLiveMentorBriefLink,
  verifyPrivateLink,
} from "@/domain/private-links";
import { resolveMentorBriefGate } from "@/domain/mentor-brief-state";
import { transitionMentorBrief } from "@/domain/state-machines";
import { findAccountParticipant } from "@/domain/account-participants";
import { formatKazakhstanTime } from "@/domain/time";

export type MentorBriefPageData = {
  state:
    | "expired"
    | "cancelled"
    | "declined"
    | "withdrawn"
    | "unanswered"
    | "answered"
    | "confirmed";
  token: string;
  taskDescription?: string;
  triedAlready?: string;
  deadline?: string;
  answerBy?: string;
  giveBack?: string | null;
  windows?: { value: string; label: string }[];
  proposedSlot?: string | null;
  proposedSlotInput?: string | null;
  confirmedTask?: string;
  confirmedTime?: string;
  showSessionLinkNote?: boolean;
};

export function currentDataOrigin():
  "real_pilot" | "constructed" | "rehearsal" {
  const configured = process.env.SKILLSWAP_DATA_ORIGIN;
  if (
    configured === "real_pilot" ||
    configured === "constructed" ||
    configured === "rehearsal"
  ) {
    return configured as "real_pilot" | "constructed" | "rehearsal";
  }
  if (process.env.NODE_ENV !== "production") return "rehearsal" as const;
  throw new Error(
    "SKILLSWAP_DATA_ORIGIN must be configured before recording events",
  );
}

export function safeBriefText(value: string): string {
  const email = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
  const handle = /(?:^|\s)@[a-zA-Z0-9_]{2,}/g;
  const phone = /(?:\+?\d[\s().-]*){9,}/g;
  return value
    .replace(email, "•••")
    .replace(handle, " •••")
    .replace(phone, "•••");
}

export async function getMentorBriefPage(
  token: string,
  locale: Parameters<typeof formatKazakhstanTime>[1] = "en",
): Promise<MentorBriefPageData> {
  const expired: MentorBriefPageData = { state: "expired", token };
  const verified = await verifyPrivateLink(db, token);
  if (
    verified.status !== "valid" ||
    verified.purpose !== "mentor_brief" ||
    verified.subjectType !== "mentor_brief"
  )
    return expired;

  return loadBrief(verified.subjectId, token, locale);
}

function briefRows() {
  return db
    .select({
      briefId: mentorBriefs.id,
      liveLink: sql<boolean>`${hasLiveMentorBriefLink(db, mentorBriefs.id)}`,
      mentorParticipantId: mentorBriefs.mentorParticipantId,
      mentorRole: participants.role,
      mentorStatus: participants.status,
      answerBy: mentorBriefs.answerBy,
      briefStatus: mentorBriefs.status,
      requestStatus: learnerRequests.status,
      taskDescription: learnerRequests.taskDescription,
      triedAlready: learnerRequests.triedAlready,
      deadlineAt: learnerRequests.deadlineAt,
      preferredWindows: learnerRequests.preferredWindows,
      giveBack: learnerRequests.giveBack,
      requestId: learnerRequests.id,
      matchStatus: matches.status,
      proposedSlotAt: matches.proposedSlotAt,
      sessionStartsAt: sessions.startsAt,
      sessionState: sessions.completionState,
    })
    .from(mentorBriefs)
    .innerJoin(learnerRequests, eq(mentorBriefs.requestId, learnerRequests.id))
    .innerJoin(
      participants,
      eq(mentorBriefs.mentorParticipantId, participants.participantId),
    )
    .leftJoin(
      matches,
      and(
        eq(matches.requestId, learnerRequests.id),
        eq(matches.mentorParticipantId, mentorBriefs.mentorParticipantId),
      ),
    )
    .leftJoin(sessions, eq(sessions.matchId, matches.id));
}

function effectiveAnswerBy(row: { deadlineAt: Date; answerBy: Date }) {
  return row.deadlineAt < row.answerBy ? row.deadlineAt : row.answerBy;
}

const SESSION_LINK_WINDOW_MS = 24 * 60 * 60 * 1000; // R07, measured from the saved start.

function resolveState(
  row: Awaited<ReturnType<typeof briefRows>>[number],
  now: Date,
) {
  if (row.requestStatus === "expired") return "expired";
  const gate = resolveMentorBriefGate(
    { ...row, answerBy: effectiveAnswerBy(row) },
    now,
  );
  if (gate === "confirmed") {
    if (row.sessionState === "cancelled") return "cancelled";
    if (
      row.sessionState === "no_show" ||
      (row.sessionStartsAt &&
        row.sessionStartsAt.getTime() + SESSION_LINK_WINDOW_MS <= now.getTime())
    )
      return "expired";
  }
  if (gate !== "open") return gate;
  if (row.briefStatus === "no_reply" || row.briefStatus === "declined")
    return "declined";
  if (row.briefStatus === "withdrawn") return "withdrawn";
  return row.briefStatus === "accepted" || row.briefStatus === "slot_proposed"
    ? "answered"
    : "unanswered";
}

async function loadBrief(
  briefId: string,
  token: string,
  locale: Parameters<typeof formatKazakhstanTime>[1],
  mentorId?: string,
): Promise<MentorBriefPageData> {
  const expired: MentorBriefPageData = { state: "expired", token };
  const [row, ambiguous] = await briefRows()
    .where(
      and(
        eq(mentorBriefs.id, briefId),
        mentorId ? eq(mentorBriefs.mentorParticipantId, mentorId) : undefined,
      ),
    )
    .limit(2);
  if (!row || ambiguous || (mentorId && !row.liveLink)) return expired;
  const answerBy = effectiveAnswerBy(row);
  const state = resolveState(row, new Date());
  if (state === "expired") return expired;
  if (state === "cancelled") return { state, token };
  if (state === "confirmed")
    return {
      state: "confirmed",
      token,
      confirmedTime: row.sessionStartsAt
        ? formatKazakhstanTime(row.sessionStartsAt, locale)
        : undefined,
      showSessionLinkNote:
        row.sessionStartsAt !== null &&
        (row.sessionState === "scheduled" || row.sessionState === "started"),
      confirmedTask: safeBriefText(row.taskDescription),
    };

  if (row.briefStatus === "invited") {
    // D1-H002: status, audit row and mentor_viewed commit in one transaction,
    // with the template version read from the brief row.
    await transitionMentorBrief(
      db,
      row.briefId,
      "viewed",
      {
        actor: { type: "participant", participantId: row.mentorParticipantId },
        source: "mentor_brief_page",
        reasonCode: "mentor_opened_brief",
      },
      { input: { eventName: "mentor_viewed" } },
    );
  }

  if (row.briefStatus === "no_reply" || state === "withdrawn")
    return { state, token };

  const windows = row.preferredWindows.map((window, index) => {
    const start = new Date(window.startUtc);
    return {
      value: String(index),
      label: formatKazakhstanTime(start, locale),
    };
  });
  const proposedSlot = row.proposedSlotAt
    ? formatKazakhstanTime(row.proposedSlotAt, locale)
    : null;
  const proposedSlotInput = row.proposedSlotAt
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Almaty",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .format(row.proposedSlotAt)
        .replace(" ", "T")
    : null;

  return {
    state,
    token,
    taskDescription: safeBriefText(row.taskDescription),
    triedAlready: safeBriefText(row.triedAlready),
    deadline: formatKazakhstanTime(row.deadlineAt, locale),
    answerBy: formatKazakhstanTime(answerBy, locale),
    giveBack: row.giveBack ? safeBriefText(row.giveBack) : null,
    windows,
    proposedSlot,
    proposedSlotInput,
  };
}

export async function listAccountMentorInvitations(authUserId: string) {
  const mentor = await findAccountParticipant(db, {
    authUserId,
    role: "mentor",
  });
  if (!mentor) return [];
  const rows = await briefRows()
    .where(
      and(
        eq(mentorBriefs.mentorParticipantId, mentor.participantId),
        eq(participants.status, "active"),
      ),
    )
    .orderBy(desc(mentorBriefs.sentAt), desc(mentorBriefs.id));
  const counted = new Map<string, number>();
  for (const { briefId } of rows)
    counted.set(briefId, (counted.get(briefId) ?? 0) + 1);
  const now = new Date();
  return rows
    .filter(({ briefId }) => counted.get(briefId) === 1)
    .map((row) => {
      const state = row.liveLink ? resolveState(row, now) : "expired";
      return {
        id: row.briefId,
        taskDescription: ["expired", "cancelled", "withdrawn"].includes(state)
          ? ""
          : safeBriefText(row.taskDescription),
        answerBy: effectiveAnswerBy(row).toISOString(),
        state,
        proposedSlotAt:
          state === "answered" ? row.proposedSlotAt?.toISOString() : undefined,
      };
    })
    .sort((a, b) => {
      if (a.state === "unanswered" && b.state === "unanswered")
        return a.answerBy.localeCompare(b.answerBy);
      // Stable sort preserves the existing sentAt/id order for ties and history.
      return (
        Number(b.state === "unanswered") - Number(a.state === "unanswered")
      );
    });
}

export async function getAccountMentorBrief(
  briefId: string,
  mentorId: string,
  locale: Parameters<typeof formatKazakhstanTime>[1],
) {
  const { token: _, ...brief } = await loadBrief(briefId, "", locale, mentorId);
  return brief;
}
