import { getSessionCookie } from "better-auth/cookies";

/** A signed cookie is a hint. Only a verified session identifies an account. */
export async function localeAccountSession(headers: Headers) {
  if (!getSessionCookie(headers)) return null;
  const { auth } = await import("@/src/lib/auth");
  return auth.api.getSession({ headers });
}
