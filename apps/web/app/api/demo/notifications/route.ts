import { readDemoNotice } from "@/src/contracts/demo-communications";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import {
  listNotifications,
  markNotifications,
} from "@/src/services/demo/notices";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    return demoJson(await listNotifications(auth.authUserId));
  } catch (error) {
    return demoApiError(error);
  }
}

export async function PATCH(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const input = readDemoNotice.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_notification" }, 400);
    return demoJson(
      await markNotifications(
        auth.authUserId,
        "id" in input.data ? input.data.id : undefined,
      ),
    );
  } catch (error) {
    return demoApiError(error);
  }
}
