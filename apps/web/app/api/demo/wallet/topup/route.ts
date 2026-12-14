import { demoTopupInput } from "@/src/contracts/demo-economy";
import { requireAccountSession } from "@/src/lib/account-session";
import {
  isProductDemoDatabase,
  isRehearsalDemoDatabase,
} from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { DemoWalletError, simulateTopup } from "@/src/services/demo/wallet";

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const input = demoTopupInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_topup" }, 400);
    if (input.data.outcome === "failed" && !isRehearsalDemoDatabase()) {
      return demoJson({ error: "unavailable" }, 404);
    }
    return demoJson(await simulateTopup(auth.authUserId, input.data));
  } catch (error) {
    if (error instanceof DemoWalletError)
      return demoJson({ error: error.code }, 400);
    return demoApiError(error);
  }
}
