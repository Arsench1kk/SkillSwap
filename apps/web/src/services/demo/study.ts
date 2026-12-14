import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { demoLearningMaterials } from "@/src/db/demo-polish-schema";
import {
  demoLessonBoards,
  demoLessonNotebooks,
  demoLibrarySaves,
} from "@/src/db/demo-workspace-schema";
import type {
  BoardChange,
  BoardEntry,
  BoardSnapshot,
  LessonNotebook,
  LessonReference,
  LibraryItem,
} from "@/src/contracts/learning-workspace";
import { DemoExchangeError, listExchanges } from "./exchanges";

const archived = ["completed", "cancelled", "disputed", "resolved"];
function accepted(status: string) {
  return status === "scheduled" || status === "in_progress";
}

function membership(owner: string, exchange: string) {
  return and(
    eq(demoAgreements.id, exchange),
    or(
      eq(demoAgreements.initiatorId, owner),
      eq(demoAgreements.partnerId, owner),
    ),
  );
}

function visibleLesson(
  agreement: typeof demoAgreements.$inferSelect | undefined,
  ref: LessonReference,
) {
  const lesson = agreement?.lessons.find(({ id }) => id === ref.lesson);
  if (
    !agreement ||
    !lesson ||
    (!accepted(agreement.status) && !archived.includes(agreement.status))
  )
    throw new DemoExchangeError("not_found");
  return lesson;
}

export async function readBoard(
  owner: string,
  ref: LessonReference,
): Promise<BoardSnapshot> {
  const [agreement] = await db
    .select()
    .from(demoAgreements)
    .where(membership(owner, ref.exchange));
  const lesson = visibleLesson(agreement, ref);
  const [board] = await db
    .select({ entries: demoLessonBoards.entries })
    .from(demoLessonBoards)
    .where(
      and(
        eq(demoLessonBoards.exchangeId, ref.exchange),
        eq(demoLessonBoards.lessonId, ref.lesson),
      ),
    );
  return {
    entries: board?.entries ?? [],
    editable:
      accepted(agreement.status) &&
      lesson.status !== "confirmed" &&
      lesson.status !== "cancelled",
  };
}

export async function updateBoard(
  owner: string,
  ref: LessonReference,
  changes: BoardChange[],
) {
  return db.transaction(async (tx) => {
    const [agreement] = await tx
      .select()
      .from(demoAgreements)
      .where(membership(owner, ref.exchange))
      .for("update");
    const lesson = visibleLesson(agreement, ref);
    if (
      !accepted(agreement.status) ||
      lesson.status === "confirmed" ||
      lesson.status === "cancelled"
    )
      throw new DemoExchangeError("not_allowed");
    const [board] = await tx
      .select({ entries: demoLessonBoards.entries })
      .from(demoLessonBoards)
      .where(
        and(
          eq(demoLessonBoards.exchangeId, ref.exchange),
          eq(demoLessonBoards.lessonId, ref.lesson),
        ),
      );
    const entries = new Map<string, BoardEntry>(
      (board?.entries ?? []).map((entry) => [entry.id, entry]),
    );
    if (
      changes.some(
        (change) => change.version !== (entries.get(change.id)?.version ?? 0),
      )
    ) {
      return {
        conflict: true,
        board: { entries: [...entries.values()], editable: true },
      } as const;
    }
    for (const change of changes) {
      entries.set(change.id, { ...change, version: change.version + 1 });
    }
    const values = [...entries.values()];
    if (
      values.length > 1200 ||
      values.filter(({ object }) => object).length > 240
    )
      throw new DemoExchangeError("invalid_offer");
    await tx
      .insert(demoLessonBoards)
      .values({
        exchangeId: ref.exchange,
        lessonId: ref.lesson,
        entries: values,
      })
      .onConflictDoUpdate({
        target: demoLessonBoards.lessonId,
        set: { entries: values },
      });
    return {
      conflict: false,
      board: { entries: values, editable: true },
    } as const;
  });
}

const emptyNotebook: LessonNotebook = {
  revision: 0,
  notes: "",
  stages: [],
  resources: [],
};

function ownNotebook(owner: string, ref: LessonReference) {
  return and(
    eq(demoLessonNotebooks.accountId, owner),
    eq(demoLessonNotebooks.exchangeId, ref.exchange),
    eq(demoLessonNotebooks.lessonId, ref.lesson),
  );
}

export async function readNotebook(
  owner: string,
  ref: LessonReference,
): Promise<LessonNotebook> {
  const [agreement] = await db
    .select()
    .from(demoAgreements)
    .where(membership(owner, ref.exchange));
  visibleLesson(agreement, ref);
  const [notebook] = await db
    .select({
      revision: demoLessonNotebooks.revision,
      notes: demoLessonNotebooks.notes,
      stages: demoLessonNotebooks.stages,
      resources: demoLessonNotebooks.resources,
    })
    .from(demoLessonNotebooks)
    .where(ownNotebook(owner, ref));
  return notebook ?? emptyNotebook;
}

type NotebookPatch =
  | Pick<LessonNotebook, "notes">
  | Pick<LessonNotebook, "resources">
  | Pick<LessonNotebook, "stages">;

export async function writeNotebook(
  owner: string,
  ref: LessonReference,
  revision: number,
  patch: NotebookPatch,
) {
  return db.transaction(async (tx) => {
    const [agreement] = await tx
      .select()
      .from(demoAgreements)
      .where(membership(owner, ref.exchange))
      .for("update");
    visibleLesson(agreement, ref);
    const [stored] = await tx
      .select({
        revision: demoLessonNotebooks.revision,
        notes: demoLessonNotebooks.notes,
        stages: demoLessonNotebooks.stages,
        resources: demoLessonNotebooks.resources,
      })
      .from(demoLessonNotebooks)
      .where(ownNotebook(owner, ref));
    const current = stored ?? emptyNotebook;
    if (revision !== current.revision)
      return { conflict: true, notebook: current } as const;
    const notebook = { ...current, ...patch, revision: revision + 1 };
    await tx
      .insert(demoLessonNotebooks)
      .values({
        accountId: owner,
        exchangeId: ref.exchange,
        lessonId: ref.lesson,
        ...notebook,
      })
      .onConflictDoUpdate({
        target: [demoLessonNotebooks.accountId, demoLessonNotebooks.lessonId],
        set: notebook,
      });
    return { conflict: false, notebook } as const;
  });
}

export async function readLibrary(owner: string): Promise<LibraryItem[]> {
  const [exchanges, saved, notebooks, plans] = await Promise.all([
    listExchanges(owner),
    db
      .select()
      .from(demoLibrarySaves)
      .where(
        and(
          eq(demoLibrarySaves.accountId, owner),
          eq(demoLibrarySaves.saved, true),
        ),
      ),
    db
      .select()
      .from(demoLessonNotebooks)
      .where(eq(demoLessonNotebooks.accountId, owner)),
    db
      .select({
        lessonId: demoLearningMaterials.lessonId,
        result: demoLearningMaterials.result,
      })
      .from(demoLearningMaterials)
      .where(
        and(
          eq(demoLearningMaterials.accountId, owner),
          eq(demoLearningMaterials.kind, "plan"),
        ),
      ),
  ]);
  const acceptedExchanges = exchanges.filter(
    (x) => accepted(x.status) || archived.includes(x.status),
  );
  const references = acceptedExchanges.flatMap((x) =>
    x.lessons.map((lesson, index) => ({
      exchange: x.id,
      partner: x.partner,
      goal: index === 0 ? x.goal : undefined,
      lesson,
    })),
  );
  const boards = references.length
    ? await db
        .select()
        .from(demoLessonBoards)
        .where(
          inArray(
            demoLessonBoards.lessonId,
            references.map(({ lesson }) => lesson.id),
          ),
        )
    : [];
  const boardByLesson = new Map(
    boards.map((row) => [
      `${row.exchangeId}/${row.lessonId}`,
      row.entries
        .flatMap(({ object }) => (object ? [object] : []))
        .slice(0, 12)
        .map((object) => {
          const points = object.points;
          if (!points || points.length <= 32) return object;
          const step = (points.length - 1) / 31;
          return {
            ...object,
            points: Array.from(
              { length: 32 },
              (_, index) => points[Math.round(index * step)],
            ),
          };
        }),
    ]),
  );
  const noteByLesson = new Map(notebooks.map((row) => [row.lessonId, row]));
  const planByLesson = new Map(plans.map((row) => [row.lessonId, row.result]));
  const items: LibraryItem[] = saved.map((row) => ({
    id: row.id,
    type: "explanation",
    title: row.title,
    text: row.text,
    skill: row.skill,
    source: row.source,
    date: row.addedAt.toISOString(),
    removable: true,
  }));
  for (const { exchange, partner, goal, lesson } of references) {
    const { id, skill, startsAt: date } = lesson;
    const href = `/demo?view=room&exchange=${exchange}&lesson=${id}`;
    const notebook = noteByLesson.get(id);
    const plan = planByLesson.get(id);
    const board = boardByLesson.get(`${exchange}/${id}`);
    if (lesson.status === "confirmed")
      items.push({
        id: `lesson-${id}`,
        type: "lesson",
        skill,
        href,
        date,
        partner,
        goal,
      });
    if (board?.length)
      items.push({
        id: `board-${id}`,
        type: "board",
        skill,
        href: href + "&tab=board",
        board,
        date,
      });
    if (plan || notebook?.stages.length) {
      const stages = notebook?.stages ?? [];
      const nextStage = stages.find(({ done }) => !done)?.id;
      items.push({
        id: `plan-${id}`,
        type: "plan",
        skill,
        href: href + "&tab=plan",
        goal: plan?.advice?.focus || goal,
        source: plan?.fallback ? "fallback" : plan?.mode,
        date,
        planProgress: stages.length
          ? {
              done: stages.filter(({ done }) => done).length,
              total: stages.length,
              nextStage,
            }
          : undefined,
      });
    }
    if (notebook?.notes.trim())
      items.push({
        id: `notes-${id}`,
        type: "notes",
        skill,
        text: notebook.notes,
        href: href + "&tab=notes",
        date,
      });
    for (const resource of notebook?.resources ?? []) {
      items.push({
        id: `resource-${id}-${resource.id}`,
        type: "resource",
        skill,
        title: resource.title,
        href: resource.url,
        reference: { exchange, lesson: id, resource: resource.id },
        date,
      });
    }
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}
