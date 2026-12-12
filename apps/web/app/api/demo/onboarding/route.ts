import { demoOnboardingDraftInput } from "@/src/contracts/demo-onboarding";
import { demoProfileInput } from "@/src/contracts/demo-profile";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import {
  completeOnboarding,
  getOnboardingDraft,
  saveOnboardingDraft,
} from "@/src/services/demo/onboarding";
import { demoProfileHasContactData } from "@/src/services/demo/profiles";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    return demoJson({ draft: await getOnboardingDraft(authUserId) });
  } catch (error) {
    return demoApiError(error);
  }
}

export async function PUT(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const input = demoOnboardingDraftInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success) return demoJson({ error: "invalid_draft" }, 400);
    return (await saveOnboardingDraft(authUserId, input.data))
      ? demoJson({ saved: true })
      : demoJson({ error: "onboarding_completed" }, 409);
  } catch (error) {
    return demoApiError(error);
  }
}

export async function POST(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const { authUserId } = await requireAccountSession(request.headers);
    const input = demoProfileInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!input.success || demoProfileHasContactData(input.data)) {
      return demoJson({ error: "invalid_profile" }, 400);
    }
    return demoJson({
      profile: await completeOnboarding(authUserId, input.data),
    });
  } catch (error) {
    return demoApiError(error);
  }
}
