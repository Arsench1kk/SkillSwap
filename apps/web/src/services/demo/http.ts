import { AccountAccessError } from "@/src/domain/account-participants";

export function demoJson(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

export function demoApiError(error: unknown) {
  if (error instanceof AccountAccessError)
    return demoJson(
      { error: "access_denied" },
      error.code === "unauthorized" ? 401 : 403,
    );
  return demoJson({ error: "unavailable" }, 503);
}
