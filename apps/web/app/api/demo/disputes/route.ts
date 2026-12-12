import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { listDisputes } from "@/src/services/demo/exchanges";
import { demoJson } from "@/src/services/demo/http";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    return demoJson({
      disputes: await listDisputes(auth.authUserId),
      admin: true,
    });
  } catch (error) {
    return demoExchangeError(error);
  }
}
