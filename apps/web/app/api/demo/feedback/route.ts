import {
  demoFeedbackInput,
  demoFeedbackTarget,
} from "@/src/contracts/demo-communications";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoExchangeError } from "@/src/services/demo/exchange-http";
import {
  readFeedback,
  submitFeedback,
} from "@/src/services/demo/communications";
import { demoJson } from "@/src/services/demo/http";

function target(request: Request) {
  const query = new URL(request.url).searchParams;
  return demoFeedbackTarget.safeParse({
    exchange: query.get("exchange"),
    lesson: query.get("lesson"),
  });
}

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const parsed = target(request);
    if (!parsed.success) return demoJson({ error: "not_found" }, 404);
    return demoJson(
      await readFeedback(
        auth.authUserId,
        parsed.data.exchange,
        parsed.data.lesson,
      ),
    );
  } catch (error) {
    return demoExchangeError(error);
  }
}

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const auth = await requireAccountSession(request.headers);
    const parsed = target(request);
    if (!parsed.success) return demoJson({ error: "not_found" }, 404);
    const input = demoFeedbackInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_feedback" }, 400);
    return demoJson(
      await submitFeedback(
        auth.authUserId,
        parsed.data.exchange,
        parsed.data.lesson,
        input.data,
      ),
    );
  } catch (error) {
    return demoExchangeError(error);
  }
}
