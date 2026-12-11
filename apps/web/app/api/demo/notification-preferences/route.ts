import { noticeSettings } from "@/src/contracts/demo-notice-settings";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { notificationPreferences } from "@/src/services/demo/notices";

async function handle(request: Request, write: boolean) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    if (!write) return demoJson(await notificationPreferences(auth.authUserId));
    const input = noticeSettings.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_preferences" }, 400);
    return demoJson(await notificationPreferences(auth.authUserId, input.data));
  } catch (error) {
    return demoApiError(error);
  }
}
export const GET = (request: Request) => handle(request, false);
export const PATCH = (request: Request) => handle(request, true);
