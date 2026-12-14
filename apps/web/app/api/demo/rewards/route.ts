import { z } from "zod";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { readRewards } from "@/src/services/demo/rewards";

async function respond(request: Request, claim: boolean) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    if (
      claim &&
      !z
        .strictObject({ action: z.literal("claim_feedback") })
        .safeParse(await request.json().catch(() => null)).success
    )
      return demoJson({ error: "invalid_reward" }, 400);
    return demoJson(await readRewards(auth.authUserId, claim));
  } catch (error) {
    return demoApiError(error);
  }
}

export function GET(request: Request) {
  return respond(request, false);
}

export function POST(request: Request) {
  return respond(request, true);
}
