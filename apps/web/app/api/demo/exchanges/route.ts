import { demoExchangeInput } from "@/src/contracts/demo-exchanges";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { createExchange, listExchanges } from "@/src/services/demo/exchanges";
import { demoJson } from "@/src/services/demo/http";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    return demoJson({ exchanges: await listExchanges(auth.authUserId) });
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const input = demoExchangeInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_offer" }, 400);
    return demoJson({
      exchange: await createExchange(auth.authUserId, input.data),
    });
  } catch (error) {
    return demoExchangeError(error);
  }
}
