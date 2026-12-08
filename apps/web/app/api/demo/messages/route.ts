import { z } from "zod";
import { sendDemoMessage } from "@/src/contracts/demo-communications";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import { listMessages, sendMessage } from "@/src/services/demo/communications";
import { demoJson } from "@/src/services/demo/http";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const id = z
      .uuid()
      .optional()
      .safeParse(
        new URL(request.url).searchParams.get("exchange") ?? undefined,
      );
    if (!id.success) return demoJson({ error: "not_found" }, 404);
    return demoJson(await listMessages(auth.authUserId, id.data));
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const input = sendDemoMessage.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_message" }, 400);
    return demoJson({
      message: await sendMessage(auth.authUserId, input.data),
    });
  } catch (error) {
    return demoExchangeError(error);
  }
}
