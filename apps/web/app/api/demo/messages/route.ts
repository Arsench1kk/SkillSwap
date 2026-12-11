import {
  demoMessageTarget,
  sendDemoMessage,
  updateDemoThread,
} from "@/src/contracts/demo-communications";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import {
  listConversations,
  mutateConversation,
  sendConversationMessage,
} from "@/src/services/demo/conversations";
import { demoJson } from "@/src/services/demo/http";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const query = new URL(request.url).searchParams;
    const target = demoMessageTarget.safeParse({
      exchange: query.get("exchange") ?? undefined,
      partner: query.get("partner") ?? undefined,
      thread: query.get("thread") ?? undefined,
    });
    if (!target.success) return demoJson({ error: "not_found" }, 404);
    return demoJson(await listConversations(auth.authUserId, target.data));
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
    return demoJson(await sendConversationMessage(auth.authUserId, input.data));
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function PATCH(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const input = updateDemoThread.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_message" }, 400);
    return demoJson(await mutateConversation(auth.authUserId, input.data));
  } catch (error) {
    return demoExchangeError(error);
  }
}
