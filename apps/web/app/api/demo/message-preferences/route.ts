import { updateMessagePrivacy } from "@/src/contracts/demo-communications";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { messageSettings } from "@/src/services/demo/conversations";
import { demoJson } from "@/src/services/demo/http";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    return demoJson(await messageSettings(auth.authUserId));
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function PATCH(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const input = updateMessagePrivacy.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_preferences" }, 400);
    return demoJson(await messageSettings(auth.authUserId, input.data.privacy));
  } catch (error) {
    return demoExchangeError(error);
  }
}
