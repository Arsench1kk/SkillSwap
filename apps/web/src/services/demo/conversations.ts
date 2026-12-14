import { and, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type {
  DemoMessageInput,
  DemoMessageTarget,
  DemoThreadMutation,
  MessagePrivacy,
} from "@/src/contracts/demo-communications";
import { db } from "@/src/db/client";
import {
  demoConversationPreferences,
  demoConversationReports,
  demoConversations,
  demoMessagePreferences,
  demoMessages,
  demoNotifications,
} from "@/src/db/demo-communications-schema";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { demoTrustReviews } from "@/src/db/demo-polish-schema";
import { demoProfiles } from "@/src/db/demo-schema";
import { containsContactData } from "@/src/domain/events";
import { shareConversationMaterial } from "./conversation-material";
import { DemoExchangeError } from "./exchanges";
import { recordDemoEvent } from "./profiles";
import type { DemoTransaction } from "./wallet";

type Database = typeof db | DemoTransaction;
type Thread = typeof demoConversations.$inferSelect;
type Message = typeof demoMessages.$inferSelect;
const participants = (owner: string) =>
  or(eq(demoConversations.left, owner), eq(demoConversations.right, owner));
const between = (a: string, b: string) =>
  or(
    and(eq(demoAgreements.initiatorId, a), eq(demoAgreements.partnerId, b)),
    and(eq(demoAgreements.initiatorId, b), eq(demoAgreements.partnerId, a)),
  );
const ordered = (a: string, b: string) =>
  a < b ? ([a, b] as const) : ([b, a] as const);
const peerOf = (thread: Thread, owner: string) =>
  thread.left === owner ? thread.right : thread.left;
const clean = (body: string) => {
  if (containsContactData(body)) throw new DemoExchangeError("invalid_offer");
  for (const match of body.matchAll(/\b[a-z][a-z\d+.-]*:\/\/[^\s]+/gi)) {
    try {
      const link = new URL(match[0]);
      if (link.protocol !== "https:" || link.username || link.password)
        throw new Error();
    } catch {
      throw new DemoExchangeError("invalid_offer");
    }
  }
};
const agreementOrder = sql`CASE WHEN ${demoAgreements.status} IN ('scheduled','in_progress') THEN 0 ELSE 1 END`;

async function findPair(connection: Database, owner: string, peer: string) {
  const [left, right] = ordered(owner, peer);
  const [thread] = await connection
    .select()
    .from(demoConversations)
    .where(
      and(eq(demoConversations.left, left), eq(demoConversations.right, right)),
    );
  return thread;
}
async function getThread(connection: Database, owner: string, id: string) {
  const [thread] = await connection
    .select()
    .from(demoConversations)
    .where(and(eq(demoConversations.id, id), participants(owner)));
  if (!thread) throw new DemoExchangeError("not_found");
  return thread;
}
async function getRelationship(
  connection: Database,
  owner: string,
  peer: string,
) {
  const [agreement] = await connection
    .select()
    .from(demoAgreements)
    .where(between(owner, peer))
    .orderBy(agreementOrder, desc(demoAgreements.createdAt))
    .limit(1);
  return agreement;
}
async function peerProfile(
  connection: Database,
  id: string,
  visibleOnly: boolean,
) {
  const [person] = await connection
    .select()
    .from(demoProfiles)
    .where(
      and(
        visibleOnly ? eq(demoProfiles.id, id) : eq(demoProfiles.accountId, id),
        visibleOnly ? eq(demoProfiles.visible, true) : undefined,
      ),
    );
  if (visibleOnly && !person?.accountId)
    throw new DemoExchangeError("not_found");
  return person;
}
async function privacy(connection: Database, id: string) {
  const [record] = await connection
    .select()
    .from(demoMessagePreferences)
    .where(eq(demoMessagePreferences.ownerId, id));
  return record?.privacy ?? "requests";
}
async function preferences(connection: Database, threadId: string) {
  return connection
    .select()
    .from(demoConversationPreferences)
    .where(eq(demoConversationPreferences.threadId, threadId));
}
async function initialPolicy(
  connection: Database,
  owner: string,
  peer: string,
) {
  const relationship = await getRelationship(connection, owner, peer);
  if (relationship?.funded || relationship?.status === "completed")
    return { state: "open", relationship } as const;
  const mode = await privacy(connection, peer);
  return {
    state:
      mode === "everyone" ? "open" : mode === "requests" ? "pending" : null,
    relationship,
  } as const;
}
async function agreementPeer(connection: Database, owner: string, id: string) {
  const [row] = await connection
    .select()
    .from(demoAgreements)
    .where(
      and(
        eq(demoAgreements.id, id),
        or(
          eq(demoAgreements.initiatorId, owner),
          eq(demoAgreements.partnerId, owner),
        ),
      ),
    );
  if (!row) throw new DemoExchangeError("not_found");
  return row.initiatorId === owner ? row.partnerId : row.initiatorId;
}
async function lockPair(tx: DemoTransaction, one: string, two: string) {
  const pair = ordered(one, two).join("/");
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${"demo-conversation:" + pair},0))`,
  );
}
async function ensureThread(
  tx: DemoTransaction,
  owner: string,
  peer: string,
  state: Thread["state"],
) {
  const [left, right] = ordered(owner, peer);
  const [row] = await tx
    .insert(demoConversations)
    .values({ left, right, requestedBy: owner, state })
    .onConflictDoNothing()
    .returning();
  return row ?? (await findPair(tx, owner, peer))!;
}
function showMessage(message: Message, owner: string) {
  return {
    id: message.id,
    body: message.deletedAt ? "" : message.body,
    mine: message.senderId === owner,
    sentAt: message.sentAt,
    readAt: message.readAt,
    replyTo: message.replyTo,
    editedAt: message.editedAt,
    deleted: Boolean(message.deletedAt),
    pinned: Boolean(message.pinnedAt),
    material: message.deletedAt ? null : message.material,
  };
}
async function describeThread(
  connection: Database,
  owner: string,
  thread: Thread,
) {
  const peer = peerOf(thread, owner);
  const [person, agreement, choices] = await Promise.all([
    peerProfile(connection, peer, false),
    getRelationship(connection, owner, peer),
    preferences(connection, thread.id),
  ]);
  const own = choices.find(({ ownerId }) => ownerId === owner);
  const block = choices.some(({ blocked }) => blocked);
  const next = agreement?.lessons
    .filter(
      ({ status, startsAt }) =>
        status === "scheduled" && Date.parse(startsAt) > Date.now(),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  return {
    id: thread.id,
    partner:
      person?.details.displayName ??
      (agreement?.initiatorId === peer
        ? agreement?.initiatorName
        : agreement?.partnerName) ??
      "SkillSwap",
    publicId: person?.visible ? person.id : undefined,
    synthetic: person?.synthetic,
    avatar: person?.details.avatarImage
      ? `/api/demo/profile-media/${person.id}?kind=avatar`
      : undefined,
    exchangeId: agreement?.id,
    state: thread.state,
    direction:
      thread.requestedBy === owner
        ? ("outgoing" as const)
        : ("incoming" as const),
    canSend: thread.state === "open" && !block,
    blocked: own?.blocked ?? false,
    muted: own?.muted ?? false,
    reason: own?.blocked ? "blocked" : block ? "unavailable" : null,
    nextLesson:
      next && agreement
        ? {
            href:
              "/demo?" +
              new URLSearchParams({
                view: "room",
                exchange: agreement.id,
                lesson: next.id,
              }),
            skill: next.skill,
            scheduledAt: next.startsAt,
          }
        : undefined,
  };
}
async function inbox(owner: string) {
  const rows = await db
    .select({
      row: demoConversations,
      lastAt: sql<
        string | null
      >`(SELECT max(sent_at) FROM demo_messages WHERE thread_id = "demo_conversations"."id")`,
      lastBody: sql<
        string | null
      >`(SELECT body FROM demo_messages WHERE thread_id = "demo_conversations"."id" AND deleted_at IS NULL ORDER BY sent_at DESC,id DESC LIMIT 1)`,
      unread: sql<number>`(SELECT count(*)::int FROM demo_messages WHERE thread_id = "demo_conversations"."id" AND sender_id <> ${owner} AND read_at IS NULL AND deleted_at IS NULL)`,
    })
    .from(demoConversations)
    .where(participants(owner))
    .orderBy(
      sql`COALESCE((SELECT max(sent_at) FROM demo_messages WHERE thread_id = "demo_conversations"."id"), ${demoConversations.createdAt}) DESC`,
    )
    .limit(100);
  const threads = await Promise.all(
    rows.map(async ({ row, ...last }) => ({
      ...(await describeThread(db, owner, row)),
      ...last,
    })),
  );
  return threads;
}

async function openThread(owner: string, thread: Thread) {
  return db.transaction(async (tx) => {
    const updated = new Date();
    const peer = peerOf(thread, owner);
    if (thread.state === "open") {
      await tx
        .update(demoMessages)
        .set({ readAt: updated })
        .where(
          and(
            eq(demoMessages.threadId, thread.id),
            ne(demoMessages.senderId, owner),
            isNull(demoMessages.readAt),
          ),
        );
      const agreements = await tx
        .select({ id: demoAgreements.id })
        .from(demoAgreements)
        .where(between(owner, peer));
      await tx
        .update(demoNotifications)
        .set({ readAt: updated })
        .where(
          and(
            eq(demoNotifications.ownerId, owner),
            isNull(demoNotifications.readAt),
            eq(demoNotifications.kind, "message"),
            or(
              eq(demoNotifications.threadId, thread.id),
              agreements.length
                ? inArray(
                    demoNotifications.agreementId,
                    agreements.map(({ id }) => id),
                  )
                : undefined,
            ),
          ),
        );
    }
    const messages = await tx
      .select()
      .from(demoMessages)
      .where(eq(demoMessages.threadId, thread.id))
      .orderBy(desc(demoMessages.sentAt), desc(demoMessages.id))
      .limit(100);
    return {
      ...(await describeThread(tx, owner, thread)),
      messages: messages
        .reverse()
        .map((message) => showMessage(message, owner)),
    };
  });
}

export async function listConversations(
  owner: string,
  target: DemoMessageTarget,
) {
  let conversation;
  let preview;
  if (target.thread) conversation = await getThread(db, owner, target.thread);
  else if (target.exchange || target.partner) {
    const publicProfile = target.partner
      ? await peerProfile(db, target.partner, true)
      : undefined;
    const peer =
      publicProfile?.accountId ??
      (await agreementPeer(db, owner, target.exchange!));
    if (peer === owner) throw new DemoExchangeError("not_allowed");
    conversation = await findPair(db, owner, peer);
    if (!conversation) {
      const policy = await initialPolicy(db, owner, peer);
      const profile = publicProfile ?? (await peerProfile(db, peer, false));
      preview = {
        id: null,
        publicId: profile?.visible ? profile.id : undefined,
        teaches: profile?.visible
          ? profile.details.teachSkills.slice(0, 2).map(({ name }) => name)
          : undefined,
        partner:
          profile?.details.displayName ??
          (policy.relationship?.initiatorId === peer
            ? policy.relationship.initiatorName
            : policy.relationship?.partnerName) ??
          "SkillSwap",
        synthetic: profile?.synthetic,
        avatar: profile?.details.avatarImage
          ? `/api/demo/profile-media/${profile.id}?kind=avatar`
          : undefined,
        exchangeId: policy.relationship?.id,
        messages: [],
        state: policy.state ?? "pending",
        direction: "outgoing",
        canSend: policy.state !== null,
        reason: policy.state === null ? "unavailable" : null,
      };
    }
  }
  const thread = conversation
    ? await openThread(owner, conversation)
    : (preview ?? null);
  return { threads: await inbox(owner), thread };
}

export async function sendConversationMessage(
  owner: string,
  input: DemoMessageInput,
) {
  clean(input.body);
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${"demo-message-sender:" + owner},0))`,
    );
    const peer = input.threadId
      ? peerOf(await getThread(tx, owner, input.threadId), owner)
      : input.partner
        ? (await peerProfile(tx, input.partner, true)).accountId!
        : await agreementPeer(tx, owner, input.exchangeId!);
    if (peer === owner) throw new DemoExchangeError("not_allowed");
    await lockPair(tx, owner, peer);
    let thread = await findPair(tx, owner, peer);
    if (thread) {
      const [existing] = await tx
        .select()
        .from(demoMessages)
        .where(
          and(
            eq(demoMessages.id, input.id),
            eq(demoMessages.threadId, thread.id),
            eq(demoMessages.senderId, owner),
          ),
        );
      if (existing)
        return { threadId: thread.id, message: showMessage(existing, owner) };
    }
    const createdThread = !thread;
    if (!thread) {
      const policy = await initialPolicy(tx, owner, peer);
      if (!policy.state) throw new DemoExchangeError("not_allowed");
      if (
        !policy.relationship?.funded &&
        policy.relationship?.status !== "completed"
      ) {
        const limit = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(demoConversations)
          .where(
            and(
              eq(demoConversations.requestedBy, owner),
              sql`${demoConversations.createdAt} > now() - interval '1 hour'`,
            ),
          );
        if (limit[0].count >= 8) throw new DemoExchangeError("not_allowed");
      }
      thread = await ensureThread(tx, owner, peer, policy.state);
    }
    const choices = await preferences(tx, thread.id);
    if (
      choices.some(({ blocked }) => blocked) ||
      (!createdThread && thread.state !== "open")
    )
      throw new DemoExchangeError("not_allowed");
    if (thread.state === "pending" && (input.material || input.replyTo))
      throw new DemoExchangeError("not_allowed");
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(demoMessages)
      .where(
        and(
          eq(demoMessages.senderId, owner),
          sql`${demoMessages.sentAt} > now() - interval '1 minute'`,
        ),
      );
    if (count >= 35) throw new DemoExchangeError("not_allowed");
    if (input.replyTo) {
      const [reply] = await tx
        .select()
        .from(demoMessages)
        .where(
          and(
            eq(demoMessages.threadId, thread.id),
            eq(demoMessages.id, input.replyTo),
            isNull(demoMessages.deletedAt),
          ),
        );
      if (!reply) throw new DemoExchangeError("not_found");
    }
    const material = input.material
      ? await shareConversationMaterial(tx, owner, peer, input.material)
      : undefined;
    const [message] = await tx
      .insert(demoMessages)
      .values({
        id: input.id,
        threadId: thread.id,
        senderId: owner,
        body: input.body,
        replyTo: input.replyTo,
        material,
      })
      .onConflictDoNothing()
      .returning();
    if (!message) throw new DemoExchangeError("changed");
    if (!choices.some((choice) => choice.ownerId === peer && choice.muted))
      await tx.insert(demoNotifications).values({
        ownerId: peer,
        kind: thread.state === "pending" ? "message_request" : "message",
        threadId: thread.id,
        messageId: message.id,
        agreementId: input.exchangeId,
      });
    return { threadId: thread.id, message: showMessage(message, owner) };
  });
}

export async function mutateConversation(
  owner: string,
  input: DemoThreadMutation,
) {
  await db.transaction(async (tx) => {
    const original = await getThread(tx, owner, input.threadId);
    await lockPair(tx, owner, peerOf(original, owner));
    const thread = await getThread(tx, owner, original.id);
    if (input.action === "accept" || input.action === "decline") {
      if (owner === thread.requestedBy || thread.state !== "pending")
        throw new DemoExchangeError("not_allowed");
      const choices = await preferences(tx, thread.id);
      if (input.action === "accept" && choices.some(({ blocked }) => blocked))
        throw new DemoExchangeError("not_allowed");
      await tx
        .update(demoConversations)
        .set({ state: input.action === "accept" ? "open" : "declined" })
        .where(eq(demoConversations.id, thread.id));
      await tx
        .update(demoNotifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(demoNotifications.ownerId, owner),
            eq(demoNotifications.threadId, thread.id),
            eq(demoNotifications.kind, "message_request"),
            isNull(demoNotifications.readAt),
          ),
        );
      if (input.action === "decline")
        await tx
          .update(demoMessages)
          .set({ readAt: new Date() })
          .where(
            and(
              eq(demoMessages.threadId, thread.id),
              ne(demoMessages.senderId, owner),
              isNull(demoMessages.readAt),
            ),
          );
    } else if (
      input.action === "block" ||
      input.action === "unblock" ||
      input.action === "mute" ||
      input.action === "unmute"
    ) {
      const change =
        input.action === "block" || input.action === "unblock"
          ? { blocked: input.action === "block" }
          : { muted: input.action === "mute" };
      await tx
        .insert(demoConversationPreferences)
        .values({ threadId: thread.id, ownerId: owner, ...change })
        .onConflictDoUpdate({
          target: [
            demoConversationPreferences.ownerId,
            demoConversationPreferences.threadId,
          ],
          set: change,
        });
    } else if (input.action === "report") {
      clean(input.reason);
      const [reported] = await tx
        .insert(demoConversationReports)
        .values({ ownerId: owner, threadId: thread.id, reason: input.reason })
        .onConflictDoNothing()
        .returning({ threadId: demoConversationReports.threadId });
      if (reported) {
        const [actor, peer] = await Promise.all([
          peerProfile(tx, owner, false),
          peerProfile(tx, peerOf(thread, owner), false),
        ]);
        if (actor && peer) {
          const [review] = await tx
            .insert(demoTrustReviews)
            .values({
              accountId: owner,
              profileId: peer.id,
              kind: "report",
              source: "message",
              subject: input.reason,
            })
            .onConflictDoNothing()
            .returning({ id: demoTrustReviews.id });
          if (review)
            await recordDemoEvent(
              tx,
              "profile_reported",
              actor.id,
              {},
              `trust-request:${review.id}`,
            );
        }
      }
    } else if ("messageId" in input) {
      const choices = await preferences(tx, thread.id);
      const owns = input.action === "delete" || input.action === "edit";
      if (
        input.action !== "delete" &&
        (thread.state !== "open" || choices.some(({ blocked }) => blocked))
      )
        throw new DemoExchangeError("not_allowed");
      if (input.action === "edit") clean(input.body);
      const change =
        input.action === "edit"
          ? { body: input.body, editedAt: new Date() }
          : input.action === "delete"
            ? {
                body: "",
                material: null,
                pinnedAt: null,
                deletedAt: new Date(),
              }
            : { pinnedAt: input.action === "pin" ? new Date() : null };
      const [message] = await tx
        .update(demoMessages)
        .set(change)
        .where(
          and(
            eq(demoMessages.id, input.messageId),
            eq(demoMessages.threadId, thread.id),
            owns ? eq(demoMessages.senderId, owner) : undefined,
            isNull(demoMessages.deletedAt),
          ),
        )
        .returning({ id: demoMessages.id });
      if (!message) throw new DemoExchangeError("not_found");
    }
  });
  return listConversations(owner, { thread: input.threadId });
}

export async function messageSettings(owner: string, mode?: MessagePrivacy) {
  if (mode)
    await db
      .insert(demoMessagePreferences)
      .values({ ownerId: owner, privacy: mode })
      .onConflictDoUpdate({
        target: demoMessagePreferences.ownerId,
        set: { privacy: mode },
      });
  const choices = await db
    .select({ thread: demoConversations })
    .from(demoConversationPreferences)
    .innerJoin(
      demoConversations,
      eq(demoConversationPreferences.threadId, demoConversations.id),
    )
    .where(
      and(
        eq(demoConversationPreferences.ownerId, owner),
        eq(demoConversationPreferences.blocked, true),
      ),
    );
  const blocked = await Promise.all(
    choices.map(async ({ thread }) => {
      const detail = await describeThread(db, owner, thread);
      return { id: detail.id, partner: detail.partner };
    }),
  );
  return { privacy: mode ?? (await privacy(db, owner)), blocked };
}
