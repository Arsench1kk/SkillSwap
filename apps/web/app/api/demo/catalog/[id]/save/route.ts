import { z } from "zod";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { setDemoProfileSaved } from "@/src/services/demo/profiles";

type RouteContext = { params: Promise<{ id: string }> };

async function updateSaved(
  request: Request,
  context: RouteContext,
  saving: boolean,
) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const session = await requireAccountSession(request.headers);
    const id = z.uuid().safeParse((await context.params).id);
    if (!id.success) return demoJson({ error: "not_found" }, 404);
    if (!(await setDemoProfileSaved(session.authUserId, id.data, saving)))
      return demoJson({ error: "not_found" }, 404);
    return demoJson({ saved: saving });
  } catch (error) {
    return demoApiError(error);
  }
}

export function PUT(request: Request, context: RouteContext) {
  return updateSaved(request, context, true);
}

export function DELETE(request: Request, context: RouteContext) {
  return updateSaved(request, context, false);
}
