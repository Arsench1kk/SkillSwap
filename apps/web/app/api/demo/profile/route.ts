import {
  demoProfileInput,
  type DemoProfileInput,
} from "@/src/contracts/demo-profile";
import { containsContactData } from "@/src/domain/events";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { getDemoProfile, writeDemoProfile } from "@/src/services/demo/profiles";

function hasContactData(profile: DemoProfileInput): boolean {
  return [
    profile.displayName,
    profile.university,
    profile.bio,
    ...profile.teachSkills.map(({ name }) => name),
    ...profile.learnSkills.map(({ name }) => name),
    ...(profile.portfolio ?? []).flatMap(({ title, description, skill }) => [
      title,
      description ?? "",
      skill ?? "",
    ]),
  ].some(containsContactData);
}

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
    if (!parsed.success || hasContactData(parsed.data))
      return demoJson({ error: "invalid_profile" }, 400);
    return demoJson({
      profile: await writeDemoProfile(session.authUserId, parsed.data),
    });
  } catch (error) {
    return demoApiError(error);
  }
}
