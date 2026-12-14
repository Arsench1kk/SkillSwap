import { z } from "zod";
import { demoExchangeAction } from "@/src/contracts/demo-exchanges";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { changeExchange, getExchange } from "@/src/services/demo/exchanges";
import { demoJson } from "@/src/services/demo/http";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const id = z.uuid().safeParse((await params).id);
    if (!id.success) return demoJson({ error: "not_found" }, 404);
    return demoJson({ exchange: await getExchange(auth.authUserId, id.data) });
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const id = z.uuid().safeParse((await params).id);
    if (!id.success) return demoJson({ error: "not_found" }, 404);
    const input = demoExchangeAction.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_offer" }, 400);
    return demoJson({
      exchange: await changeExchange(auth.authUserId, id.data, input.data),
    });
  } catch (error) {
    return demoExchangeError(error);
  }
}
