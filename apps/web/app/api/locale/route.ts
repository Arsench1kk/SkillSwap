import { NextResponse } from "next/server";
import {
  isLocale,
  localeCookieMaxAgeSeconds,
  localeCookieName,
} from "@/src/i18n/config";
import { localeAccountSession } from "@/src/i18n/account-locale";
import { safeReturnPath } from "@/src/i18n/resolve";

/** Settings saves the device cookie and, when signed in, the account choice. */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const json = request.headers
    .get("content-type")
    ?.startsWith("application/json");
  const body: unknown = json ? await request.json().catch(() => null) : null;
  const form = json ? null : await request.formData().catch(() => null);
  const locale =
    body && typeof body === "object" && "locale" in body
      ? body.locale
      : form?.get("locale");
  if (!isLocale(locale)) {
    if (json)
      return NextResponse.json({ error: "invalid_locale" }, { status: 400 });
    return NextResponse.redirect(
      new URL(safeReturnPath(form?.get("next")), request.url),
      303,
    );
  }

  const session = await localeAccountSession(request.headers);
  if (session) {
    const [{ db }, { authUsers }, { eq }] = await Promise.all([
      import("@/src/db/client"),
      import("@/src/db/auth-schema"),
      import("drizzle-orm"),
    ]);
    await db
      .update(authUsers)
      .set({ uiLocale: locale })
      .where(eq(authUsers.id, session.user.id));
  }
  const response = json
    ? NextResponse.json({ locale, accountId: session?.user.id ?? null })
    : NextResponse.redirect(
        new URL(safeReturnPath(form?.get("next")), request.url),
        303,
      );
  response.cookies.set(localeCookieName, locale, {
    path: "/",
    maxAge: localeCookieMaxAgeSeconds,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
  });
  return response;
}
