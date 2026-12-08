import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { isDemoAdmin } from "@/src/services/demo/exchanges";
import { demoApiError, demoJson } from "@/src/services/demo/http";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    return demoJson({ admin: await isDemoAdmin(auth.authUserId) });
  } catch (error) {
    return demoApiError(error);
  }
}
