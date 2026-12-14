import { requireAccountSession } from "@/src/lib/account-session";
import {
  demoAnalyticsFilters,
  loadAnalytics,
} from "@/src/services/demo/analytics";
import { isRehearsalDemoDatabase } from "@/src/services/demo/environment";
import { isDemoAdmin } from "@/src/services/demo/exchanges";
import { demoApiError, demoJson } from "@/src/services/demo/http";

export async function GET(request: Request) {
  if (!isRehearsalDemoDatabase())
    return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    if (!(await isDemoAdmin(auth.authUserId)))
      return demoJson({ error: "access_denied" }, 403);
    const input = demoAnalyticsFilters.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return demoJson({ error: "invalid_filters" }, 400);
    return demoJson(await loadAnalytics(input.data));
  } catch (error) {
    return demoApiError(error);
  }
}
