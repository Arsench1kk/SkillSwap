import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import {
  exchangeRules,
  type DemoDispute,
  type DemoDisputeInput,
  type DemoExchange,
  type DemoExchangeAction,
  type DemoExchangeInput,
} from "@/src/contracts/demo-exchanges";
import { economy } from "@/src/contracts/demo-economy";
import { db } from "@/src/db/client";
import {
  demoAdmins,
  demoAgreements,
  type StoredLesson,
} from "@/src/db/demo-exchange-schema";
import { containsContactData } from "@/src/domain/events";
import { getMatchSelection } from "./match-selection";
import { classifyDemoSkill } from "./categories";
import { notifyDemoRecipients } from "./notices";
import { recordDemoEvent } from "./profiles";
import { qualifyReferrals, referralWalletOwners } from "./rewards";
import {
  reserveAgreement,
  settleAgreement,
  type Agreement,
} from "./settlement";
import { lockWallets, type DemoTransaction } from "./wallet";

const hour = 3_600_000;
const lessonMs = exchangeRules.minutes * 60_000;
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
      | "partner_unavailable",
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
    isInitiator,
    needsDecision: status === "proposed" && row.authorId !== owner,
    cost: row.cost,
    goal: row.goal,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    deadlineAt: row.deadlineAt?.toISOString() ?? null,
    lessons: row.lessons.map(({ teacher, ...lesson }) => ({
      ...lesson,
      role: (teacher === "initiator") === isInitiator ? "teach" : "learn",
    })),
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
  };
}

function adminDto(row: Agreement): DemoDispute {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    dispute: row.dispute,
    parties: [row.initiatorName, row.partnerName],
    lessons: row.lessons.map(({ teacher, ...lesson }) => ({
      ...lesson,
      teacher: teacher === "initiator" ? row.initiatorName : row.partnerName,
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
  return rows.map((row) => dto(row, owner));
}

export async function getExchange(owner: string, id: string) {
  const [row] = await db
    .select()
    .from(demoAgreements)
    .where(and(eq(demoAgreements.id, id), ownerClause(owner)))
    .limit(1);
  if (!row) throw new DemoExchangeError("not_found");
  return dto(row, owner);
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
        lessons,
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

async function assertNoConflicts(tx: DemoTransaction, agreement: Agreement) {
  const rows = await tx
    .select({ lessons: demoAgreements.lessons })
    .from(demoAgreements)
    .where(
      and(
        ne(demoAgreements.id, agreement.id),
        or(
          ownerClause(agreement.initiatorId),
          ownerClause(agreement.partnerId),
        ),
        inArray(demoAgreements.status, [
          "scheduled",
          "in_progress",
          "disputed",
          "completed",
        ]),
      ),
    );
  const existing = rows
    .flatMap(({ lessons }) => lessons)
    .filter(({ status }) => status !== "cancelled")
    .map(({ startsAt }) => new Date(startsAt).getTime());
  if (
    agreement.lessons.some(({ startsAt }) =>
      existing.some(
        (start) => Math.abs(start - new Date(startsAt).getTime()) < lessonMs,
      ),
    )
  )
    throw new DemoExchangeError("time_conflict");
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
  const participants = [row.initiatorId, row.partnerId];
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
      await assertNoConflicts(tx, row);
      const wallets = await lockWallets(tx, [row.initiatorId, row.partnerId]);
      await reserveAgreement(tx, row, wallets);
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
      return save(tx, row, {
        status: "proposed",
        revision: row.revision + 1,
        authorId: owner,
        cancellationBy: null,
        expiresAt: new Date(Date.now() + exchangeRules.offerHours * hour),
        lessons: row.lessons.map((lesson, index) => ({
          ...lesson,
          startsAt: times[index],
          status: "scheduled",
        })),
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

export function changeExchange(
  owner: string,
  id: string,
  input: DemoExchangeAction,
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(demoAgreements)
      .where(and(eq(demoAgreements.id, id), ownerClause(owner)))
      .for("update");
    if (!row) throw new DemoExchangeError("not_found");
    return dto(await applyAction(tx, row, owner, input), owner);
  });
}

export async function isDemoAdmin(owner: string) {
  const [admin] = await db
    .select()
    .from(demoAdmins)
    .where(eq(demoAdmins.accountId, owner));
  return Boolean(admin);
}

export async function listDisputes(owner: string) {
  if (!(await isDemoAdmin(owner))) throw new DemoExchangeError("not_allowed");
  const rows = await db
    .select()
    .from(demoAgreements)
    .where(inArray(demoAgreements.status, ["disputed", "resolved"]))
    .orderBy(desc(demoAgreements.createdAt))
    .limit(100);
  return rows.map(adminDto);
}

export async function resolveDispute(
  owner: string,
  id: string,
  input: DemoDisputeInput,
) {
  const [admin] = await db
    .select()
    .from(demoAdmins)
    .where(eq(demoAdmins.accountId, owner));
  if (!admin) throw new DemoExchangeError("not_allowed");
  if (containsContactData(input.note))
    throw new DemoExchangeError("invalid_offer");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(demoAgreements)
      .where(eq(demoAgreements.id, id))
      .for("update");
    if (!row?.dispute) throw new DemoExchangeError("not_found");
    if (row.status === "resolved") return adminDto(row);
    if (row.status !== "disputed" || !row.funded)
      throw new DemoExchangeError("changed");

    const { decision } = input;
    const confirmed = row.lessons.filter(
      ({ status }) => status === "confirmed",
    );
    const delivered = row.lessons.filter(
      ({ status }) => status === "confirmed" || status === "awaiting",
    );
    if (decision === "fulfill" && delivered.length !== row.lessons.length)
      throw new DemoExchangeError("not_allowed");
    if (decision === "refund_all" && confirmed.length > 0)
      throw new DemoExchangeError("not_allowed");
    if (
      decision === "initiator_fulfilled" ||
      decision === "partner_fulfilled"
    ) {
      const winner =
        decision === "initiator_fulfilled" ? "initiator" : "partner";
      if (
        row.kind !== "SWAP" ||
        confirmed.length !== 1 ||
        confirmed[0].teacher !== winner
      )
        throw new DemoExchangeError("not_allowed");
    }
    await settleAgreement(tx, row, decision);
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
      dispute: { ...row.dispute, decision, note: input.note },
      lessons: row.lessons.map((lesson) => ({
        ...lesson,
        status:
          decision === "fulfill" || lesson.status === "confirmed"
            ? "confirmed"
            : "cancelled",
      })),
    });
    return adminDto(updated);
  });
}
