import { demoCatalogInput } from "@/src/contracts/demo-profile";
import { AccountAccessError } from "@/src/domain/account-participants";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { demoApiError, demoJson } from "@/src/services/demo/http";
import { listDemoProfiles } from "@/src/services/demo/profiles";

export async function GET(request: Request) {
  if (!isProductDemoDatabase()) return demoJson({ error: "unavailable" }, 404);
  try {
    const session = await requireAccountSession(request.headers).catch(
      (error: unknown) => {
        if (
          error instanceof AccountAccessError &&
          error.code === "unauthorized"
        )
          return null;
        throw error;
      },
    );
    const query = new URL(request.url).searchParams;
    const parsed = demoCatalogInput.safeParse({
      q: query.get("q") ?? undefined,
      city: query.get("city") ?? undefined,
      language: query.get("language") ?? undefined,
      side: query.get("side") ?? undefined,
      saved: query.get("saved") ?? undefined,
    });
    if (!parsed.success) return demoJson({ error: "invalid_search" }, 400);
    if (parsed.data.saved && !session)
      return demoJson({ error: "access_denied" }, 401);
    return demoJson({
      profiles: await listDemoProfiles(
        parsed.data,
        session?.authUserId ?? null,
      ),
    });
  } catch (error) {
    return demoApiError(error);
  }
}
