import { DemoExchangeError } from "./exchanges";
import { demoApiError, demoJson } from "./http";
import { DemoWalletError } from "./wallet";

export function demoExchangeError(error: unknown) {
  if (error instanceof DemoWalletError)
    return demoJson({ error: error.code }, 409);
  if (error instanceof DemoExchangeError) {
    const status =
      error.code === "not_found"
        ? 404
        : error.code === "not_allowed"
          ? 403
          : error.code === "invalid_offer"
            ? 400
            : 409;
    return demoJson({ error: error.code }, status);
  }
  return demoApiError(error);
}
