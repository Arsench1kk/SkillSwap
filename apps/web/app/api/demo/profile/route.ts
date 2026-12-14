import { demoProfileInput } from "@/src/contracts/demo-profile";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import {
  demoProfileHasContactData,
  getDemoProfile,
  writeDemoProfile,
} from "@/src/services/demo/profiles";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const session = await requireAccountSession(request.headers);
    return demoJson({ profile: await getDemoProfile(session.authUserId) });
  } catch (error) {
    return demoApiError(error);
  }
}

export async function PUT(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const session = await requireAccountSession(request.headers);
    const parsed = demoProfileInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success || demoProfileHasContactData(parsed.data))
      return demoJson({ error: "invalid_profile" }, 400);
    return demoJson({
      profile: await writeDemoProfile(session.authUserId, parsed.data),
    });
  } catch (error) {
    return demoApiError(error);
  }
}
