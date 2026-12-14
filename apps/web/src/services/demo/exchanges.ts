import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import {
  demoDisputeDecisions,
  demoExchangeMilestones,
  exchangeRules,
  type DemoDecisionPreview,
  type DemoDispute,
  type DemoDisputeDecision,
  type DemoDisputeInput,
  type DemoSettlementParty,
  type DemoExchange,
  type DemoExchangeAction,
  type DemoExchangeInput,
} from "@/src/contracts/demo-exchanges";
import { economy } from "@/src/contracts/demo-economy";
import { db } from "@/src/db/client";
import { authUsers } from "@/src/db/auth-schema";
import {
  demoAdmins,
  demoAgreements,
  type StoredLesson,
} from "@/src/db/demo-exchange-schema";
import { demoEvents, demoProfiles } from "@/src/db/demo-schema";
import { demoWalletEntries, demoWallets } from "@/src/db/demo-wallet-schema";
import {
  demoLessonDurationMs,
  fitsDemoAvailability,
  getDemoLessonOpenings,
  overlapsDemoLesson,
  suggestDemoLessonTimes,
} from "@/src/domain/demo-session-availability";
import { containsContactData } from "@/src/domain/events";
import { getMatchSelection } from "./match-selection";
import { classifyDemoSkill } from "./categories";
import { notifyDemoRecipients } from "./notices";
import { recordDemoEvent } from "./profiles";
import { qualifyReferrals, referralWalletOwners } from "./rewards";
import {
  applySettlement,
  planSettlement,
  reserveAgreement,
  settleAgreement,
  type Agreement,
  type Settlement,
} from "./settlement";
import { lockWallets, type DemoTransaction } from "./wallet";

const hour = 3_600_000;
const lessonMs = demoLessonDurationMs;
const terminal = new Set([
  "completed",
  "declined",
  "cancelled",
  "expired",
  "resolved",
]);

export class DemoExchangeError extends Error {
  constructor(
    readonly code:
      | "not_found"
      | "not_allowed"
      | "changed"
      | "invalid_offer"
      | "time_conflict"
      | "outside_availability"
      | "availability_confirmation"
      | "partner_unavailable"
      | "initiator_profile_hidden",
  ) {
    super(code);
  }
}

function ownerClause(owner: string) {
  return or(
    eq(demoAgreements.initiatorId, owner),
    eq(demoAgreements.partnerId, owner),
  );
}

function lessonTimes(slots: string[], count: number) {
  const starts = slots.map((slot) => new Date(slot).getTime());
  const now = Date.now();
  if (
    starts.length !== count ||
    starts.some(
      (start) =>
        !Number.isFinite(start) ||
        start <= now ||
        start + lessonMs > now + exchangeRules.fulfillmentHours * hour,
    ) ||
    (starts.length === 2 && Math.abs(starts[0] - starts[1]) < lessonMs)
  )
    throw new DemoExchangeError("invalid_offer");

  return starts.map((start) => new Date(start).toISOString());
}

function lessonTeacher(row: Agreement, lesson: StoredLesson) {
  return lesson.teacher === "initiator" ? row.initiatorId : row.partnerId;
}

function statusNow(row: Agreement): Agreement["status"] {
  if (
    row.status === "proposed" &&
    !row.funded &&
    row.expiresAt.getTime() <= Date.now()
  )
    return "expired";
  return row.status;
}

function dto(row: Agreement, owner: string): DemoExchange {
  const isInitiator = row.initiatorId === owner;
  const status = statusNow(row);
  return {
    id: row.id,
    kind: row.kind,
    status,
    revision: row.revision,
    partner: isInitiator ? row.partnerName : row.initiatorName,
    self: isInitiator ? row.initiatorName : row.partnerName,
    isInitiator,
    needsDecision: status === "proposed" && row.authorId !== owner,
    cost: row.cost,
    goal: row.goal,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    deadlineAt: row.deadlineAt?.toISOString() ?? null,
    lessons: row.lessons.map(
      ({
        id,
        skill,
        startsAt,
        startedAt,
        status,
        teacher,
        outsideAvailability,
      }) => ({
        id,
        skill,
        startsAt,
        startedAt,
        status,
        role: (teacher === "initiator") === isInitiator ? "teach" : "learn",
        outsideAvailability,
      }),
    ),
    cancellation: !row.cancellationBy
      ? "none"
      : row.cancellationBy === owner
        ? "requested_by_you"
        : "requested_by_partner",
    dispute: row.dispute,
    resolution: row.resolution,
    held:
      row.funded &&
      !terminal.has(status) &&
      (row.kind === "SWAP" || isInitiator)
        ? row.cost
        : 0,
    partnerHeld:
      row.funded &&
      !terminal.has(status) &&
      (row.kind === "SWAP" || !isInitiator)
        ? row.cost
        : 0,
  };
}

function canVerifyNoShow(lesson: StoredLesson, now: number) {
  return (
    (lesson.status === "scheduled" || lesson.status === "started") &&
    new Date(lesson.previousStartsAt ?? lesson.startsAt).getTime() + lessonMs <=
      now
  );
}

function adminDto(row: Agreement): DemoDispute {
  const now = Date.now();
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    dispute: row.dispute,
    parties: [row.initiatorName, row.partnerName],
    lessons: row.lessons.map((lesson) => ({
      id: lesson.id,
      skill: lesson.skill,
      status: lesson.status,
      startsAt: lesson.previousStartsAt ?? lesson.startsAt,
      teacher:
        lesson.teacher === "initiator" ? row.initiatorName : row.partnerName,
      canVerifyNoShow:
        row.status === "disputed" && row.funded && canVerifyNoShow(lesson, now),
    })),
    cost: row.cost,
  };
}

export async function listExchanges(owner: string) {
  const rows = await db
    .select()
    .from(demoAgreements)
    .where(ownerClause(owner))
    .orderBy(desc(demoAgreements.createdAt))
    .limit(100);
  const partners = rows.map(({ initiatorId, partnerId }) =>
    initiatorId === owner ? partnerId : initiatorId,
  );
  const syntheticProfiles = partners.length
    ? await db
        .select({
          accountId: demoProfiles.accountId,
          id: demoProfiles.id,
          synthetic: demoProfiles.synthetic,
          avatar: sql<boolean>`${demoProfiles.details} ? 'avatarImage'`,
        })
        .from(demoProfiles)
        .where(
          and(
            inArray(demoProfiles.accountId, [...new Set(partners)]),
            eq(demoProfiles.synthetic, true),
          ),
        )
    : [];
  const syntheticAccounts = new Set(
    syntheticProfiles
      .filter(({ synthetic }) => synthetic)
      .map(({ accountId }) => accountId),
  );

  return rows.map((row, index) => ({
    ...dto(row, owner),
    partnerSynthetic: syntheticAccounts.has(partners[index]),
  }));
}

async function detail(row: Agreement, owner: string): Promise<DemoExchange> {
  const exchange = dto(row, owner);
  const canEditTimes =
    exchange.needsDecision ||
    (["scheduled", "in_progress"].includes(exchange.status) &&
      allUndelivered(row));
  const [suggestedSlots, history, entries, syntheticProfiles] =
    await Promise.all([
      canEditTimes
        ? getExchangeSuggestions(row.initiatorId, row.partnerId, row.id)
        : Promise.resolve([]),
      db
        .select({
          id: demoEvents.id,
          event: demoEvents.eventName,
          occurredAt: demoEvents.occurredAt,
          properties: demoEvents.properties,
        })
        .from(demoEvents)
        .where(
          and(
            eq(demoEvents.dataset, "observed_demo"),
            sql`${demoEvents.properties}->>'agreementId' = ${row.id}`,
            inArray(demoEvents.eventName, [...demoExchangeMilestones]),
          ),
        )
        .orderBy(asc(demoEvents.occurredAt), asc(demoEvents.id)),
      terminal.has(exchange.status)
        ? db
            .select({
              kind: demoWalletEntries.kind,
              available: demoWalletEntries.availableDelta,
              reserved: demoWalletEntries.reservedDelta,
            })
            .from(demoWalletEntries)
            .innerJoin(
              demoWallets,
              eq(demoWallets.id, demoWalletEntries.walletId),
            )
            .where(
              and(
                eq(demoWallets.ownerId, owner),
                eq(demoWalletEntries.referenceId, row.id),
              ),
            )
        : Promise.resolve([]),
      db
        .select({
          accountId: demoProfiles.accountId,
          id: demoProfiles.id,
          synthetic: demoProfiles.synthetic,
          avatar: sql<boolean>`${demoProfiles.details} ? 'avatarImage'`,
        })
        .from(demoProfiles)
        .where(
          inArray(demoProfiles.accountId, [row.initiatorId, row.partnerId]),
        ),
    ]);
  const syntheticAccounts = new Set(
    syntheticProfiles
      .filter(({ synthetic }) => synthetic)
      .map(({ accountId }) => accountId),
  );
  const portrait = (id: string) => {
    const profile = syntheticProfiles.find(
      ({ accountId, avatar }) => avatar && accountId === id,
    );
    return profile
      ? `/api/demo/profile-media/${profile.id}?kind=avatar`
      : undefined;
  };
  const financialResult = entries.length
    ? {
        returned: entries
          .filter(({ kind }) => kind === "release")
          .reduce((total, { available }) => total + available, 0),
        bonus: entries
          .filter(({ kind }) => kind === "swap_bonus")
          .reduce((total, { available }) => total + available, 0),
        transfer: entries
          .filter(
            ({ kind }) =>
              kind === "lesson_transfer" || kind === "compensation_transfer",
          )
          .reduce(
            (total, { available, reserved }) => total + available + reserved,
            0,
          ),
      }
    : undefined;
  return {
    ...exchange,
    selfSynthetic: syntheticAccounts.has(owner),
    selfAvatar: portrait(owner),
    partnerAvatar: portrait(
      exchange.isInitiator ? row.partnerId : row.initiatorId,
    ),
    partnerSynthetic: syntheticAccounts.has(
      exchange.isInitiator ? row.partnerId : row.initiatorId,
    ),
    suggestedSlots,
    history: history
      .sort(
        (first, second) =>
          first.occurredAt.getTime() - second.occurredAt.getTime() ||
          demoExchangeMilestones.indexOf(
            first.event as (typeof demoExchangeMilestones)[number],
          ) -
            demoExchangeMilestones.indexOf(
              second.event as (typeof demoExchangeMilestones)[number],
            ),
      )
      .map(({ id, event, occurredAt, properties }) => ({
        id,
        event: event as (typeof demoExchangeMilestones)[number],
        occurredAt: occurredAt.toISOString(),
        revision: properties.revision,
        sessionId: properties.sessionId,
      })),
    financialResult,
  };
}

export async function getExchange(owner: string, id: string) {
  const [row] = await db
    .select()
    .from(demoAgreements)
    .where(and(eq(demoAgreements.id, id), ownerClause(owner)))
    .limit(1);
  if (!row) throw new DemoExchangeError("not_found");
  return detail(row, owner);
}

export async function createExchange(owner: string, input: DemoExchangeInput) {
  const [existing] = await db
    .select()
    .from(demoAgreements)
    .where(
      and(
        eq(demoAgreements.id, input.id),
        eq(demoAgreements.initiatorId, owner),
      ),
    )
    .limit(1);
  if (existing) return dto(existing, owner);
  if (containsContactData(input.goal))
    throw new DemoExchangeError("invalid_offer");

  const matched = await getMatchSelection(
    owner,
    input.partner,
    input.skill,
    input.match,
  );
  if (!matched?.partnerOwner || matched.partnerOwner === owner)
    throw new DemoExchangeError("partner_unavailable");
  if (input.kind === "SWAP" && !matched.candidate.teach)
    throw new DemoExchangeError("invalid_offer");

  const times = lessonTimes(input.slots, input.kind === "SWAP" ? 2 : 1);
  const lessons: StoredLesson[] = [
    {
      id: randomUUID(),
      teacher: "partner",
      skill: matched.candidate.learn,
      startsAt: times[0],
      status: "scheduled",
    },
  ];
  if (input.kind === "SWAP")
    lessons.push({
      id: randomUUID(),
      teacher: "initiator",
      skill: matched.candidate.teach!,
      startsAt: times[1],
      status: "scheduled",
    });
  const partnerId = matched.partnerOwner;

  return db.transaction(async (tx) => {
    await lockWallets(tx, [owner, partnerId]);
    const [replayed] = await tx
      .select()
      .from(demoAgreements)
      .where(
        and(
          eq(demoAgreements.id, input.id),
          eq(demoAgreements.initiatorId, owner),
        ),
      )
      .limit(1);
    if (replayed) return dto(replayed, owner);

    const proposedLessons = await proposedSchedule(
      tx,
      [owner, partnerId],
      lessons,
      input.allowOutsideAvailability,
      { initiator: owner },
    );
    const [inserted] = await tx
      .insert(demoAgreements)
      .values({
        id: input.id,
        initiatorId: owner,
        partnerId,
        initiatorName: matched.profile.displayName,
        partnerName: matched.candidate.name,
        kind: input.kind,
        goal: input.goal,
        authorId: owner,
        lessons: proposedLessons,
        expiresAt: new Date(Date.now() + exchangeRules.offerHours * hour),
        cost:
          input.kind === "SWAP" ? economy.swapGuarantee : economy.lessonPrice,
      })
      .onConflictDoNothing()
      .returning();
    if (!inserted) {
      const [row] = await tx
        .select()
        .from(demoAgreements)
        .where(
          and(
            eq(demoAgreements.id, input.id),
            eq(demoAgreements.initiatorId, owner),
          ),
        );
      if (!row) throw new DemoExchangeError("changed");
      return dto(row, owner);
    }
    await recordDemoEvent(tx, "offer_sent", matched.profile.id, {
      agreementId: inserted.id,
      offerKind: inserted.kind,
      category: classifyDemoSkill(lessons[0].skill),
      matchRequestId: input.match,
    });
    await notifyDemoRecipients(tx, [partnerId], "offer", inserted.id);
    return dto(inserted, owner);
  });
}

async function save(
  tx: DemoTransaction,
  row: Agreement,
  change: Partial<Agreement>,
) {
  const [updated] = await tx
    .update(demoAgreements)
    .set(change)
    .where(eq(demoAgreements.id, row.id))
    .returning();
  const receivers = [row.initiatorId, row.partnerId];
  if (updated.status === "scheduled" && row.status === "proposed")
    await notifyDemoRecipients(tx, receivers, "accepted", row.id);
  else if (updated.status === "completed" && row.status !== "completed")
    await notifyDemoRecipients(tx, receivers, "wallet", row.id);
  else if (updated.status === "disputed" && row.status !== "disputed")
    await notifyDemoRecipients(tx, receivers, "dispute", row.id);
  else if (updated.status === "resolved" && row.status !== "resolved")
    await notifyDemoRecipients(tx, receivers, "resolved", row.id);
  else if (updated.status === "proposed" && updated.revision !== row.revision)
    await notifyDemoRecipients(
      tx,
      receivers.filter((id) => id !== updated.authorId),
      "offer",
      row.id,
    );
  else if (updated.status === "in_progress" && change.lessons)
    await notifyDemoRecipients(tx, receivers, "session", row.id);
  return updated;
}

type ScheduleRead = Pick<typeof db, "select">;
type Participants = readonly [string, string];

async function busyLessonStarts(
  connection: ScheduleRead,
  participants: Participants,
  ignoreId?: string,
) {
  const rows = await connection
    .select({ lessons: demoAgreements.lessons })
    .from(demoAgreements)
    .where(
      and(
        ignoreId ? ne(demoAgreements.id, ignoreId) : undefined,
        or(ownerClause(participants[0]), ownerClause(participants[1])),
        or(
          inArray(demoAgreements.status, [
            "scheduled",
            "in_progress",
            "disputed",
            "completed",
          ]),
          and(
            eq(demoAgreements.status, "proposed"),
            eq(demoAgreements.funded, true),
          ),
        ),
      ),
    );
  return rows.flatMap(({ lessons }) =>
    lessons.flatMap(({ startsAt, status, previousStartsAt }) => {
      if (status === "cancelled") return [];
      // Keep the last accepted reservation while different times are being negotiated.
      return [new Date(previousStartsAt ?? startsAt).getTime()];
    }),
  );
}

async function schedulingProfiles(
  connection: ScheduleRead,
  participants: Participants,
  lock = false,
) {
  const query = connection
    .select({
      accountId: demoProfiles.accountId,
      availability: sql<
        (typeof demoProfiles.$inferSelect)["details"]["availability"]
      >`${demoProfiles.details}->'availability'`,
      visible: demoProfiles.visible,
    })
    .from(demoProfiles)
    .where(inArray(demoProfiles.accountId, [...participants]))
    .orderBy(asc(demoProfiles.accountId));
  return lock ? query.for("share") : query;
}

export async function getExchangeSuggestions(
  first: string,
  second: string,
  ignoreId?: string,
) {
  const participants = [first, second] as const;
  const [profiles, busy] = await Promise.all([
    schedulingProfiles(db, participants),
    busyLessonStarts(db, participants, ignoreId),
  ]);
  if (profiles.length < 2 || profiles.some(({ visible }) => !visible))
    return [];
  return suggestDemoLessonTimes(
    profiles[0].availability,
    profiles[1].availability,
    busy,
    new Date(),
  ).slice(0, 42);
}

export async function getExchangeOpenings(first: string, second: string) {
  const participants = [first, second] as const;
  const [profiles, busy] = await Promise.all([
    schedulingProfiles(db, participants),
    busyLessonStarts(db, participants),
  ]);
  if (profiles.length < 2 || profiles.some(({ visible }) => !visible))
    return { suggestedSlots: [], slotOptions: [], exceptionSlotOptions: [] };
  const now = new Date();
  const schedules = profiles.map(({ availability }) => availability);
  const relevant = busy.filter(
    (booked) => booked >= now.getTime() - 45 * 60_000,
  );
  const suggestedSlots = suggestDemoLessonTimes(
    schedules[0],
    schedules[1],
    relevant,
    now,
  ).slice(0, 42);
  return { suggestedSlots, ...getDemoLessonOpenings(schedules, relevant, now) };
}

type ScheduleCheck = { ignoreId?: string; initiator?: string };

async function checkSchedule(
  tx: DemoTransaction,
  participants: Participants,
  lessons: readonly StoredLesson[],
  { ignoreId, initiator }: ScheduleCheck,
) {
  const profiles = await schedulingProfiles(tx, participants, true);
  if (profiles.length < 2) throw new DemoExchangeError("partner_unavailable");
  if (
    profiles.some(
      (profile) => profile.accountId === initiator && !profile.visible,
    )
  )
    throw new DemoExchangeError("initiator_profile_hidden");
  const busy = await busyLessonStarts(tx, participants, ignoreId);
  const starts = lessons.map(({ startsAt }) => new Date(startsAt));
  if (
    starts.some((start) =>
      busy.some((booked) => overlapsDemoLesson(start.getTime(), booked)),
    )
  )
    throw new DemoExchangeError("time_conflict");

  const schedules = profiles.map(({ availability }) => availability);
  return starts.map((start) => !fitsDemoAvailability(start, schedules));
}

async function proposedSchedule(
  tx: DemoTransaction,
  participants: Participants,
  lessons: StoredLesson[],
  allowOutsideAvailability: boolean | undefined,
  options: ScheduleCheck,
) {
  const outside = await checkSchedule(tx, participants, lessons, options);
  if (outside.some(Boolean) && !allowOutsideAvailability)
    throw new DemoExchangeError("outside_availability");
  return lessons.map((lesson, index) => ({
    ...lesson,
    outsideAvailability: outside[index] || undefined,
  }));
}

function allUndelivered(row: Agreement) {
  return row.lessons.every(
    ({ status }) => status === "scheduled" || status === "started",
  );
}

async function applyAction(
  tx: DemoTransaction,
  row: Agreement,
  owner: string,
  input: DemoExchangeAction,
) {
  const participants: [string, string] = [row.initiatorId, row.partnerId];
  const walletOwners =
    input.action === "confirm"
      ? await referralWalletOwners(tx, participants)
      : participants;
  const lockedWallets = await lockWallets(tx, walletOwners);
  const actor = lockedWallets.get(owner)!;
  const metadata = {
    agreementId: row.id,
    offerKind: row.kind,
    category: classifyDemoSkill(row.lessons[0].skill),
  };
  const event = async (
    name: Parameters<typeof recordDemoEvent>[1],
    additional: Parameters<typeof recordDemoEvent>[3] = {},
  ) => recordDemoEvent(tx, name, actor.id, { ...metadata, ...additional });

  if (statusNow(row) === "expired" && row.status !== "expired") {
    await event("offer_expired");
    return save(tx, row, { status: "expired" });
  }

  if (
    row.status === "proposed" &&
    row.funded &&
    row.expiresAt.getTime() <= Date.now()
  ) {
    await event("dispute_opened", { reason: "counteroffer_expired" });
    return save(tx, row, {
      status: "disputed",
      dispute: { reason: "", note: null, decision: null },
    });
  }

  if ("revision" in input && input.revision !== row.revision)
    throw new DemoExchangeError("changed");

  switch (input.action) {
    case "accept": {
      if (row.status === "scheduled" && row.authorId !== owner) return row;
      if (row.status !== "proposed" || row.authorId === owner)
        throw new DemoExchangeError("not_allowed");
      lessonTimes(
        row.lessons.map(({ startsAt }) => startsAt),
        row.lessons.length,
      );
      const outside = await checkSchedule(tx, participants, row.lessons, {
        ignoreId: row.id,
      });
      if (
        outside.some(
          (value, index) => value && !row.lessons[index].outsideAvailability,
        )
      )
        throw new DemoExchangeError("outside_availability");
      if (
        row.lessons.some(({ outsideAvailability }) => outsideAvailability) &&
        !input.acknowledgeOutsideAvailability
      )
        throw new DemoExchangeError("availability_confirmation");
      await reserveAgreement(tx, row, lockedWallets);
      await event("offer_accepted", {
        beneficiaryId: lockedWallets.get(row.initiatorId)!.id,
      });
      for (const lesson of row.lessons)
        await event("session_scheduled", { sessionId: lesson.id });
      const latest = Math.max(
        ...row.lessons.map(({ startsAt }) => new Date(startsAt).getTime()),
      );
      return save(tx, row, {
        status: "scheduled",
        funded: true,
        lessons: row.lessons.map((lesson) => ({
          ...lesson,
          previousStartsAt: undefined,
        })),
        cancellationBy: null,
        deadlineAt: new Date(
          latest + lessonMs + exchangeRules.confirmationHours * hour,
        ),
      });
    }
    case "decline":
      if (row.status !== "proposed" || row.authorId === owner)
        throw new DemoExchangeError("not_allowed");
      await settleAgreement(tx, row, "refund_all");
      await event("offer_declined");
      return save(tx, row, { status: "declined", funded: false });

    case "counter":
    case "reschedule": {
      const allowed =
        input.action === "counter"
          ? row.status === "proposed" && row.authorId !== owner
          : (row.status === "scheduled" || row.status === "in_progress") &&
            allUndelivered(row);
      if (!allowed) throw new DemoExchangeError("not_allowed");
      const times = lessonTimes(input.slots, row.lessons.length);
      const lessons = await proposedSchedule(
        tx,
        participants,
        row.lessons.map((lesson, index) => ({
          ...lesson,
          startsAt: times[index],
          previousStartsAt:
            lesson.previousStartsAt ??
            (input.action === "reschedule" ? lesson.startsAt : undefined),
          status: "scheduled",
        })),
        input.allowOutsideAvailability,
        { ignoreId: row.id },
      );
      await event("offer_revised", { revision: row.revision + 1 });
      return save(tx, row, {
        status: "proposed",
        revision: row.revision + 1,
        authorId: owner,
        cancellationBy: null,
        expiresAt: new Date(Date.now() + exchangeRules.offerHours * hour),
        lessons,
      });
    }
    case "cancel":
      if (row.status === "proposed" && !row.funded && row.authorId === owner) {
        await event("exchange_cancelled");
        return save(tx, row, { status: "cancelled" });
      }
      if (
        !row.funded ||
        !["scheduled", "in_progress", "proposed"].includes(row.status) ||
        !allUndelivered(row)
      )
        throw new DemoExchangeError("not_allowed");
      if (!row.cancellationBy || row.cancellationBy === owner)
        return save(tx, row, { cancellationBy: owner });
      await settleAgreement(tx, row, "refund_all");
      await event("exchange_cancelled");
      return save(tx, row, {
        status: "cancelled",
        funded: false,
        cancellationBy: null,
        lessons: row.lessons.map((lesson) => ({
          ...lesson,
          status: "cancelled",
        })),
      });

    case "dispute":
      if (
        !row.funded ||
        !["scheduled", "in_progress", "proposed"].includes(row.status) ||
        containsContactData(input.reason)
      )
        throw new DemoExchangeError("not_allowed");
      await event("dispute_opened");
      return save(tx, row, {
        status: "disputed",
        dispute: { reason: input.reason, note: null, decision: null },
      });

    case "start":
    case "teach_complete":
    case "confirm": {
      if (row.status !== "scheduled" && row.status !== "in_progress")
        throw new DemoExchangeError("not_allowed");
      if (row.deadlineAt && row.deadlineAt.getTime() <= Date.now()) {
        await event("dispute_opened", { reason: "fulfillment_deadline" });
        return save(tx, row, {
          status: "disputed",
          dispute: { reason: "", note: null, decision: null },
        });
      }
      const current = row.lessons.find(({ id }) => id === input.lessonId);
      if (!current) throw new DemoExchangeError("not_found");
      const teaches = lessonTeacher(row, current) === owner;
      const next =
        input.action === "start" && teaches && current.status === "scheduled"
          ? "started"
          : input.action === "teach_complete" &&
              teaches &&
              current.status === "started"
            ? "awaiting"
            : input.action === "confirm" &&
                !teaches &&
                current.status === "awaiting"
              ? "confirmed"
              : null;
      if (!next) throw new DemoExchangeError("not_allowed");
      const lessons = row.lessons.map<StoredLesson>((lesson) =>
        lesson.id === current.id
          ? {
              ...lesson,
              status: next,
              startedAt:
                next === "started"
                  ? new Date().toISOString()
                  : lesson.startedAt,
              confirmedAt:
                next === "confirmed"
                  ? new Date().toISOString()
                  : lesson.confirmedAt,
            }
          : lesson,
      );
      if (next === "started")
        await event("session_started", { sessionId: current.id });
      if (next === "confirmed") {
        await event("session_confirmed", { sessionId: current.id });
        await qualifyReferrals(tx, participants, row.id, lockedWallets);
      }
      if (lessons.every(({ status }) => status === "confirmed")) {
        await settleAgreement(tx, row, "fulfill");
        await event("exchange_completed");
        return save(tx, row, {
          lessons,
          status: "completed",
          funded: false,
          cancellationBy: null,
          resolution: "fulfill",
        });
      }
      return save(tx, row, {
        lessons,
        status: "in_progress",
        cancellationBy: null,
      });
    }
  }
}

export async function changeExchange(
  owner: string,
  id: string,
  input: DemoExchangeAction,
) {
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(demoAgreements)
      .where(and(eq(demoAgreements.id, id), ownerClause(owner)))
      .for("update");
    if (!row) throw new DemoExchangeError("not_found");
    return applyAction(tx, row, owner, input);
  });
  return detail(updated, owner);
}

export async function isDemoAdmin(owner: string) {
  const [admin] = await db
    .select()
    .from(demoAdmins)
    .where(eq(demoAdmins.accountId, owner));
  return Boolean(admin);
}

const reviewEvents = [
  ...demoExchangeMilestones,
  "session_scheduled",
  "coins_reserved",
  "coins_released",
  "coins_transferred",
] as const;

type ReadConnection = typeof db | DemoTransaction;

async function disputeParties(connection: ReadConnection, rows: Agreement[]) {
  const owners = [
    ...new Set(rows.flatMap((row) => [row.initiatorId, row.partnerId])),
  ];
  if (owners.length === 0)
    return new Map<string, { avatar?: string; synthetic: boolean }>();
  const profiles = await connection
    .select({
      accountId: demoProfiles.accountId,
      synthetic: demoProfiles.synthetic,
      id: demoProfiles.id,
      avatar: sql<boolean>`${demoProfiles.details} ? 'avatarImage'`,
    })
    .from(demoProfiles)
    .where(
      and(
        eq(demoProfiles.visible, true),
        inArray(demoProfiles.accountId, owners),
      ),
    );
  return new Map(
    profiles.flatMap(({ accountId, id, avatar, synthetic }) =>
      accountId
        ? [
            [
              accountId,
              {
                avatar: avatar
                  ? `/api/demo/profile-media/${id}?kind=avatar`
                  : undefined,
                synthetic,
              },
            ] as const,
          ]
        : [],
    ),
  );
}

async function disputeMilestones(connection: ReadConnection, ids: string[]) {
  if (!ids.length) return [];
  return connection
    .select({
      id: demoEvents.id,
      event: demoEvents.eventName,
      occurredAt: demoEvents.occurredAt,
      actor: demoEvents.actorProfileId,
      properties: demoEvents.properties,
    })
    .from(demoEvents)
    .where(
      and(
        eq(demoEvents.dataset, "observed_demo"),
        inArray(sql<string>`${demoEvents.properties}->>'agreementId'`, ids),
        inArray(demoEvents.eventName, [...reviewEvents]),
      ),
    )
    .orderBy(asc(demoEvents.occurredAt), asc(demoEvents.id));
}

function authoriseCase(row: Agreement, owner: string) {
  if (!row.dispute || (row.status !== "disputed" && row.status !== "resolved"))
    throw new DemoExchangeError("not_found");
  if (row.initiatorId === owner || row.partnerId === owner)
    throw new DemoExchangeError("not_allowed");
}

function judge(
  row: Agreement,
  decision: DemoDisputeDecision,
  noShowLessonId: string | undefined,
) {
  if (row.status !== "disputed" || !row.funded) return "changed" as const;
  const confirmed = row.lessons.filter(({ status }) => status === "confirmed");
  const delivered = row.lessons.filter(
    ({ status }) => status === "confirmed" || status === "awaiting",
  );
  if (decision === "fulfill" && delivered.length !== row.lessons.length)
    return "not_allowed" as const;
  if (decision === "refund_all" && confirmed.length > 0)
    return "not_allowed" as const;
  if (decision === "initiator_fulfilled" || decision === "partner_fulfilled") {
    const winner = decision === "initiator_fulfilled" ? "initiator" : "partner";
    if (
      row.kind !== "SWAP" ||
      confirmed.length !== 1 ||
      confirmed[0].teacher !== winner
    )
      return "not_allowed" as const;
  }
  if (noShowLessonId) {
    const missed = row.lessons.find(({ id }) => id === noShowLessonId);
    if (
      decision === "fulfill" ||
      !missed ||
      !canVerifyNoShow(missed, Date.now())
    )
      return "not_allowed" as const;
  }
}

async function caseEntries(connection: ReadConnection, row: Agreement) {
  return connection
    .select({
      kind: demoWalletEntries.kind,
      owner: demoWallets.ownerId,
      available: demoWalletEntries.availableDelta,
      reserved: demoWalletEntries.reservedDelta,
    })
    .from(demoWalletEntries)
    .innerJoin(demoWallets, eq(demoWallets.id, demoWalletEntries.walletId))
    .where(
      and(
        eq(demoWalletEntries.referenceId, row.id),
        inArray(demoWallets.ownerId, [row.initiatorId, row.partnerId]),
      ),
    );
}

async function disputeReviewerNames(
  connection: ReadConnection,
  milestones: Awaited<ReturnType<typeof disputeMilestones>>,
) {
  const ids = [
    ...new Set(
      milestones.flatMap(({ event, actor }) =>
        event === "dispute_resolved" && actor ? [actor] : [],
      ),
    ),
  ];
  if (!ids.length) return new Map<string, string>();
  const reviewers = await connection
    .select({ id: demoAdmins.id, name: authUsers.name })
    .from(demoAdmins)
    .innerJoin(authUsers, eq(authUsers.id, demoAdmins.accountId))
    .where(inArray(demoAdmins.id, ids));
  return new Map(reviewers.map(({ id, name }) => [id, name]));
}

async function caseDetail(connection: ReadConnection, row: Agreement) {
  const [profiles, milestones, entries] = await Promise.all([
    disputeParties(connection, [row]),
    disputeMilestones(connection, [row.id]),
    caseEntries(connection, row),
  ]);
  const resolved = milestones.find(({ event }) => event === "dispute_resolved");
  const reviewers = await disputeReviewerNames(connection, milestones);
  const financial = (owner: string, side: DemoSettlementParty["side"]) => {
    const own = entries.filter((entry) => entry.owner === owner);
    const sum = (kind: (typeof own)[number]["kind"]) =>
      own
        .filter((entry) => entry.kind === kind)
        .reduce((total, { available }) => total + available, 0);
    return {
      side,
      reserved: own
        .filter(({ kind }) => kind === "reserve")
        .reduce((total, { reserved }) => total + reserved, 0),
      returned: sum("release"),
      transfer: own
        .filter(
          ({ kind }) =>
            kind === "lesson_transfer" || kind === "compensation_transfer",
        )
        .reduce(
          (total, { available, reserved }) => total + available + reserved,
          0,
        ),
      bonus: sum("swap_bonus"),
    };
  };
  return {
    ...adminDto(row),
    openedAt: milestones
      .find(({ event }) => event === "dispute_opened")
      ?.occurredAt.toISOString(),
    resolvedAt: resolved?.occurredAt.toISOString(),
    reviewer: resolved?.actor ? reviewers.get(resolved.actor) : undefined,
    availableDecisions: Object.fromEntries(
      demoDisputeDecisions.map((decision) => [
        decision,
        !judge(row, decision, undefined),
      ]),
    ),
    people: [
      {
        name: row.initiatorName,
        ...profiles.get(row.initiatorId),
        held: entries
          .filter(({ owner }) => owner === row.initiatorId)
          .reduce((held, { reserved }) => held + reserved, 0),
      },
      {
        name: row.partnerName,
        ...profiles.get(row.partnerId),
        held: entries
          .filter(({ owner }) => owner === row.partnerId)
          .reduce((held, { reserved }) => held + reserved, 0),
      },
    ],
    history: milestones.map(({ id, event, occurredAt, properties }) => ({
      id,
      event,
      occurredAt: occurredAt.toISOString(),
      sessionId: properties.sessionId,
    })),
    financialResult:
      row.status === "resolved"
        ? ([
            financial(row.initiatorId, "initiator"),
            financial(row.partnerId, "partner"),
          ] as [DemoSettlementParty, DemoSettlementParty])
        : undefined,
  } satisfies DemoDispute;
}

async function createDecisionPreview(
  tx: DemoTransaction,
  row: Agreement,
  decision: DemoDisputeDecision,
  noShowLessonId?: string,
): Promise<{ preview: DemoDecisionPreview; settlement?: Settlement }> {
  const base = { decision, status: "resolved" as const };
  const reason = judge(row, decision, noShowLessonId);
  if (reason) return { preview: { ...base, allowed: false, reason } };
  const wallets = await tx
    .select()
    .from(demoWallets)
    .where(inArray(demoWallets.ownerId, [row.initiatorId, row.partnerId]))
    .orderBy(asc(demoWallets.ownerId))
    .for("update");
  const initiator = wallets.find(({ ownerId }) => ownerId === row.initiatorId);
  const partner = wallets.find(({ ownerId }) => ownerId === row.partnerId);
  if (!initiator || !partner)
    return { preview: { ...base, allowed: false, reason: "changed" } };

  const settlement = await planSettlement(
    tx,
    row,
    decision,
    initiator,
    partner,
  );
  const entries = await caseEntries(tx, row);
  const reserved = (owner: string) =>
    entries
      .filter((entry) => entry.owner === owner)
      .reduce((total, entry) => total + entry.reserved, 0);
  if (
    reserved(row.initiatorId) !== settlement.parties[0].reserved ||
    reserved(row.partnerId) !== settlement.parties[1].reserved
  ) {
    return { preview: { ...base, allowed: false, reason: "changed" } };
  }
  const token = createHash("sha256")
    .update(
      JSON.stringify({
        agreement: row.id,
        revision: row.revision,
        lessons: row.lessons,
        decision,
        noShowLessonId,
        parties: settlement.parties,
      }),
    )
    .digest("hex");
  return {
    preview: { ...base, allowed: true, token, parties: settlement.parties },
    settlement,
  };
}

export async function listDisputes(owner: string) {
  if (!(await isDemoAdmin(owner))) throw new DemoExchangeError("not_allowed");
  const rows = await db
    .select()
    .from(demoAgreements)
    .where(
      and(
        inArray(demoAgreements.status, ["disputed", "resolved"]),
        ne(demoAgreements.initiatorId, owner),
        ne(demoAgreements.partnerId, owner),
      ),
    )
    .orderBy(desc(demoAgreements.createdAt))
    .limit(100);
  const [profiles, milestones] = await Promise.all([
    disputeParties(db, rows),
    disputeMilestones(
      db,
      rows.map(({ id }) => id),
    ),
  ]);
  const reviewers = await disputeReviewerNames(db, milestones);
  return rows.map((row) => {
    const events = milestones.filter(
      ({ properties }) => properties.agreementId === row.id,
    );
    const resolved = events.find(({ event }) => event === "dispute_resolved");
    return {
      ...adminDto(row),
      openedAt: events
        .find(({ event }) => event === "dispute_opened")
        ?.occurredAt.toISOString(),
      resolvedAt: resolved?.occurredAt.toISOString(),
      reviewer: resolved?.actor ? reviewers.get(resolved.actor) : undefined,
      people: [
        {
          name: row.initiatorName,
          ...profiles.get(row.initiatorId),
          held: row.funded ? row.cost : 0,
        },
        {
          name: row.partnerName,
          ...profiles.get(row.partnerId),
          held: row.funded && row.kind === "SWAP" ? row.cost : 0,
        },
      ],
    } satisfies DemoDispute;
  });
}

export async function readDispute(
  owner: string,
  id: string,
  decision?: DemoDisputeDecision,
  noShowLessonId?: string,
) {
  if (!(await isDemoAdmin(owner))) throw new DemoExchangeError("not_allowed");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(demoAgreements)
      .where(eq(demoAgreements.id, id))
      .for("share");
    if (!row) throw new DemoExchangeError("not_found");
    authoriseCase(row, owner);
    const dispute = await caseDetail(tx, row);
    if (!decision) return { dispute };
    const { preview } = await createDecisionPreview(
      tx,
      row,
      decision,
      noShowLessonId,
    );
    return { dispute, preview };
  });
}

export async function resolveDispute(
  owner: string,
  id: string,
  input: DemoDisputeInput,
) {
  if (containsContactData(input.note))
    throw new DemoExchangeError("invalid_offer");
  return db.transaction(async (tx) => {
    const [admin] = await tx
      .select()
      .from(demoAdmins)
      .where(eq(demoAdmins.accountId, owner))
      .for("share");
    if (!admin) throw new DemoExchangeError("not_allowed");
    const [row] = await tx
      .select()
      .from(demoAgreements)
      .where(eq(demoAgreements.id, id))
      .for("update");
    if (!row?.dispute) throw new DemoExchangeError("not_found");
    authoriseCase(row, owner);
    if (row.status === "resolved") {
      if (
        row.dispute.decision !== input.decision ||
        row.dispute.note !== input.note ||
        row.dispute.noShowLessonId !== input.noShowLessonId
      )
        throw new DemoExchangeError("changed");
      return caseDetail(tx, row);
    }

    const { decision } = input;
    const { preview, settlement } = await createDecisionPreview(
      tx,
      row,
      decision,
      input.noShowLessonId,
    );
    if (!settlement) throw new DemoExchangeError(preview.reason ?? "changed");
    if (!input.previewToken || input.previewToken !== preview.token)
      throw new DemoExchangeError("changed");

    if (input.noShowLessonId) {
      const missed = row.lessons.find(({ id }) => id === input.noShowLessonId)!;
      await recordDemoEvent(
        tx,
        "session_no_show_verified",
        admin.id,
        {
          agreementId: row.id,
          sessionId: missed.id,
          offerKind: row.kind,
          category: classifyDemoSkill(missed.skill),
        },
        `session-no-show:${missed.id}`,
      );
    }
    await applySettlement(tx, settlement);
    await recordDemoEvent(tx, "dispute_resolved", admin.id, {
      agreementId: row.id,
      offerKind: row.kind,
      reason: decision,
      category: classifyDemoSkill(row.lessons[0].skill),
    });
    const updated = await save(tx, row, {
      status: "resolved",
      funded: false,
      resolution: decision,
      dispute: {
        ...row.dispute,
        decision,
        note: input.note,
        noShowLessonId: input.noShowLessonId,
      },
      lessons: row.lessons.map((lesson) => ({
        ...lesson,
        status:
          decision === "fulfill" || lesson.status === "confirmed"
            ? "confirmed"
            : "cancelled",
      })),
    });
    return caseDetail(tx, updated);
  });
}
