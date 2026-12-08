import { z } from "zod";
import { demoDisputeInput } from "@/src/contracts/demo-exchanges";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { resolveDispute } from "@/src/services/demo/exchanges";
import { demoJson } from "@/src/services/demo/http";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const id = z.uuid().safeParse((await params).id);
    if (!id.success) return demoJson({ error: "not_found" }, 404);
    const input = demoDisputeInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_offer" }, 400);
    return demoJson({
      dispute: await resolveDispute(auth.authUserId, id.data, input.data),
    });
  } catch (error) {
    return demoExchangeError(error);
  }
}
