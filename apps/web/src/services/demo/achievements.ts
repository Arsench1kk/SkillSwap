import { and, eq, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import { demoProfiles } from "@/src/db/demo-schema";
import { demoReferrals } from "@/src/db/demo-growth-schema";
import { demoReviews } from "@/src/db/demo-communications-schema";
import { demoLessonBoards } from "@/src/db/demo-workspace-schema";
import type { MedalAward, MedalId } from "@/src/contracts/demo-achievements";
import type { DemoTransaction } from "./wallet";

export async function earnedMedals(
  owner: string,
  reader: typeof db | DemoTransaction = db,
): Promise<MedalAward[]> {
  const [profiles, exchanges, reflections, qualified] = await Promise.all([
    reader
      .select({ date: demoProfiles.updatedAt })
      .from(demoProfiles)
      .where(eq(demoProfiles.accountId, owner)),
    reader
      .select({
        lessons: demoAgreements.lessons,
        id: demoAgreements.id,
        kind: demoAgreements.kind,
        status: demoAgreements.status,
      })
      .from(demoAgreements)
      .where(
        or(
          eq(demoAgreements.initiatorId, owner),
          eq(demoAgreements.partnerId, owner),
        ),
      ),
    reader
      .select({
        date: sql<Date | null>`min(${demoReviews.createdAt})`.mapWith(
          demoReviews.createdAt,
        ),
      })
      .from(demoReviews)
      .where(
        and(
          eq(demoReviews.reviewerId, owner),
          sql`length(trim(${demoReviews.outcome})) > 0`,
        ),
      ),
    reader
      .select({
        date: sql<Date | null>`min(${demoReferrals.qualifiedAt})`.mapWith(
          demoReferrals.qualifiedAt,
        ),
      })
      .from(demoReferrals)
      .where(
        and(
          eq(demoReferrals.inviterId, owner),
          isNotNull(demoReferrals.qualifiedAt),
        ),
      ),
  ]);
  const confirmed = exchanges.flatMap((exchange) =>
    exchange.lessons.filter((lesson) => lesson.status === "confirmed"),
  );
  const awarded: MedalAward[] = [];
  const earliest = (dates: (string | undefined)[]) =>
    dates.filter((date): date is string => Boolean(date)).sort()[0];
  function add(id: MedalId, date?: string | null) {
    if (date) awarded.push({ id, earnedAt: date });
  }
  if (profiles.length) awarded.push({ id: "chapter", earnedAt: null });
  add(
    "trust",
    earliest(
      exchanges
        .filter(
          (exchange) =>
            exchange.kind === "SWAP" && exchange.status === "completed",
        )
        .map(({ lessons }) =>
          lessons
            .map((l) => l.confirmedAt)
            .filter(Boolean)
            .sort()
            .at(-1),
        ),
    ),
  );
  add("lesson", earliest(confirmed.map((lesson) => lesson.confirmedAt)));
  add("reflection", reflections[0]?.date?.toISOString());
  add("connector", qualified[0]?.date?.toISOString());
  if (confirmed.length) {
    const board = await reader
      .select({ id: demoLessonBoards.lessonId })
      .from(demoLessonBoards)
      .where(
        and(
          sql`${demoLessonBoards.lessonId} IN (${sql.join(
            confirmed.map((lesson) => sql`${lesson.id}`),
            sql`, `,
          )})`,
          sql`exists(select 1 from jsonb_array_elements(${demoLessonBoards.entries}) as e where e->'object' is not null and e->'object' <> 'null'::jsonb)`,
        ),
      );
    const shared = new Set(board.map(({ id }) => id));
    add(
      "canvas",
      earliest(
        confirmed
          .filter((lesson) => shared.has(lesson.id))
          .map((lesson) => lesson.confirmedAt),
      ),
    );
  }
  return awarded;
}
