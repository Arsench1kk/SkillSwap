import { and, eq } from "drizzle-orm";
import type {
  SharedMaterial,
  SharedMaterialInput,
} from "@/src/contracts/demo-communications";
import { demoAgreements } from "@/src/db/demo-exchange-schema";
import {
  demoLessonNotebooks,
  demoLibrarySaves,
} from "@/src/db/demo-workspace-schema";
import { containsContactData } from "@/src/domain/events";
import { DemoExchangeError } from "./exchanges";
import type { DemoTransaction } from "./wallet";

export async function shareConversationMaterial(
  tx: DemoTransaction,
  owner: string,
  peer: string,
  selected: SharedMaterialInput,
): Promise<SharedMaterial> {
  const unavailable = () => new DemoExchangeError("not_found");
  const safe = (material: SharedMaterial) => {
    if (
      containsContactData(material.title) ||
      containsContactData(material.text ?? "")
    )
      throw new DemoExchangeError("invalid_offer");
    return material;
  };
  if (selected.kind === "explanation") {
    const [save] = await tx
      .select()
      .from(demoLibrarySaves)
      .where(
        and(
          eq(demoLibrarySaves.id, selected.id),
          eq(demoLibrarySaves.accountId, owner),
          eq(demoLibrarySaves.saved, true),
        ),
      );
    if (!save) throw unavailable();
    return safe({ kind: selected.kind, title: save.title, text: save.text });
  }
  const [agreement] = await tx
    .select()
    .from(demoAgreements)
    .where(eq(demoAgreements.id, selected.exchange));
  const lesson = agreement?.lessons.find(({ id }) => id === selected.lesson);
  if (
    !agreement ||
    !lesson ||
    ![agreement.initiatorId, agreement.partnerId].includes(owner)
  )
    throw unavailable();
  if (selected.kind === "board" || selected.kind === "lesson") {
    if (![agreement.initiatorId, agreement.partnerId].includes(peer))
      throw unavailable();
    const query = new URLSearchParams({
      view: "room",
      exchange: agreement.id,
      lesson: lesson.id,
      ...(selected.kind === "board" && { tab: "board" }),
    });
    return {
      kind: selected.kind,
      title: lesson.skill,
      href: "/demo?" + query.toString(),
    };
  }
  const [notebook] = await tx
    .select()
    .from(demoLessonNotebooks)
    .where(
      and(
        eq(demoLessonNotebooks.accountId, owner),
        eq(demoLessonNotebooks.lessonId, lesson.id),
        eq(demoLessonNotebooks.exchangeId, agreement.id),
      ),
    );
  if (selected.kind === "resource") {
    const resource = notebook?.resources.find(({ id }) => id === selected.id);
    if (!resource || !resource.url.startsWith("https://")) throw unavailable();
    return safe({
      kind: selected.kind,
      title: resource.title,
      href: resource.url,
    });
  }
  if (!notebook?.stages.length) throw unavailable();
  return safe({
    kind: "plan",
    title: lesson.skill,
    stages: notebook.stages.length,
    text: notebook.stages
      .map((stage) =>
        [stage.title, stage.objective, stage.body, stage.task, stage.outcome]
          .filter(Boolean)
          .join("\n"),
      )
      .join("\n\n"),
  });
}
