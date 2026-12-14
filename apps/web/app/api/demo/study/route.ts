import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db/client";
import { demoLibrarySaves } from "@/src/db/demo-workspace-schema";
import {
  boardMutation,
  lessonReference,
  notebookMutation,
} from "@/src/contracts/learning-workspace";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { demoJson } from "@/src/services/demo/http";
import {
  readBoard,
  readLibrary,
  readNotebook,
  updateBoard,
  writeNotebook,
} from "@/src/services/demo/study";

const query = z.discriminatedUnion("view", [
  lessonReference.extend({ view: z.literal("board") }),
  lessonReference.extend({ view: z.literal("notebook") }),
  z.object({ view: z.literal("library") }),
]);

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const input = query.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return demoJson({ error: "invalid" }, 400);
    if (input.data.view === "board")
      return demoJson(await readBoard(authUserId, input.data));
    if (input.data.view === "notebook")
      return demoJson(await readNotebook(authUserId, input.data));
    return demoJson({ items: await readLibrary(authUserId) });
  } catch (error) {
    return demoExchangeError(error);
  }
}

const mutation = z.discriminatedUnion("action", [
  boardMutation.extend({ action: z.literal("board") }),
  notebookMutation.extend({ action: z.literal("notebook") }),
  z.strictObject({ action: z.literal("save"), id: z.uuid() }),
  z.strictObject({ action: z.literal("remove"), id: z.uuid() }),
]);

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const input = mutation.safeParse(await request.json().catch(() => null));
    if (!input.success) return demoJson({ error: "invalid" }, 400);
    const data = input.data;
    switch (data.action) {
      case "board": {
        const result = await updateBoard(authUserId, data, data.changes);
        return demoJson(result.board, result.conflict ? 409 : 200);
      }
      case "notebook": {
        const result = await writeNotebook(
          authUserId,
          data,
          data.revision,
          data.patch,
        );
        return demoJson(result.notebook, result.conflict ? 409 : 200);
      }
      case "save": {
        const [saved] = await db
          .update(demoLibrarySaves)
          .set({ saved: true })
          .where(
            and(
              eq(demoLibrarySaves.accountId, authUserId),
              eq(demoLibrarySaves.id, data.id),
            ),
          )
          .returning({ id: demoLibrarySaves.id });
        return demoJson(saved ?? { error: "not_found" }, saved ? 200 : 404);
      }
      case "remove": {
        const [removed] = await db
          .delete(demoLibrarySaves)
          .where(
            and(
              eq(demoLibrarySaves.accountId, authUserId),
              eq(demoLibrarySaves.id, data.id),
            ),
          )
          .returning({ id: demoLibrarySaves.id });
        return demoJson(removed ?? { error: "not_found" }, removed ? 200 : 404);
      }
    }
  } catch (error) {
    return demoExchangeError(error);
  }
}
