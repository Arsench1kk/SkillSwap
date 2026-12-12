import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { z } from "zod";
import { db } from "@/db/client";
import { allowRateLimitedAttempt } from "@/src/domain/rate-limit";
import {
  isProductDemoDatabase,
  isRehearsalDemoDatabase,
} from "@/src/services/demo/environment";
import { recordDemoSignup } from "@/src/services/demo/rewards";
import { authEmailContent, authLinkLifetimeSeconds } from "../i18n/auth-email";
import { isLocale, locales } from "../i18n/config";
import { localeFromHeaders } from "../i18n/resolve";
import { isHostedPublicSignup, isPilotSignupAllowed } from "./pilot-signup";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "@/db/auth-schema";

const authBaseUrl =
  process.env.BETTER_AUTH_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000";
const localEmailBypass =
  process.env.NODE_ENV === "development" &&
  process.env.AUTH_DEV_SKIP_EMAIL_VERIFICATION === "true" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(authBaseUrl).hostname);
const requireEmailVerification =
  process.env.SKILLSWAP_HOSTED_COURSE === "true" ||
  (process.env.AUTH_REQUIRE_EMAIL_VERIFICATION !== "false" &&
    !localEmailBypass);

async function sendResendEmail(
  input: { to: string; subject: string; html: string; text: string },
  verification = false,
) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_EMAIL_FROM;
  if (!apiKey || !from) {
    throw APIError.fromStatus("SERVICE_UNAVAILABLE", {
      message:
        "Transactional email is not configured. Set RESEND_API_KEY and AUTH_EMAIL_FROM.",
    });
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, ...input, to: [input.to] }),
  });

  if (!response.ok) {
    // Provider bodies may echo recipient addresses or private action links.
    throw new Error(`Email provider returned ${response.status}`);
  }
  if (verification) {
    const receipt = await response.json().catch(() => null);
    const id = z.uuid().safeParse(receipt?.id);
    console.info("[auth-email] verification accepted by Resend", {
      status: response.status,
      ...(id.success && { id: id.data }),
    });
  }
}

export const auth = betterAuth({
  appName: "SkillSwap",
  // Enforce trusted redirect/origin checks in tests as well as production.
  advanced: { disableOriginCheck: false },
  baseURL: authBaseUrl,
  secret:
    process.env.BETTER_AUTH_SECRET ??
    (process.env.NODE_ENV === "production"
      ? undefined
      : "local-development-secret-change-before-deploy-32chars"),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: authUsers,
      session: authSessions,
      account: authAccounts,
      verification: authVerifications,
    },
  }),
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (!isPilotSignupAllowed(user.email)) {
            throw APIError.fromStatus("FORBIDDEN", {
              message: "Registration is unavailable.",
            });
          }
          if (
            isHostedPublicSignup() &&
            !(await allowRateLimitedAttempt(
              db,
              "hosted-public-signup",
              "all",
              10,
            ))
          ) {
            throw APIError.fromStatus("TOO_MANY_REQUESTS", {
              message: "Registration is temporarily unavailable.",
            });
          }
        },
        after: async (user, context) => {
          if (!isProductDemoDatabase()) return;
          const code = z
            .uuid()
            .safeParse(context?.request?.headers.get("x-skillswap-referral"));
          await recordDemoSignup(user.id, code.data);
        },
      },
    },
  },
  user: {
    additionalFields: {
      uiLocale: {
        type: "string",
        required: false,
        input: false,
        validator: { input: z.enum(locales) },
      },
      activeRole: {
        type: "string",
        required: false,
        defaultValue: "learner",
        input: true,
        validator: { input: z.enum(["learner", "mentor"]) },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: authLinkLifetimeSeconds,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url, token }, request) => {
      // The hosted router can redact query parameters. Keep the token out
      // of the request path and let Better Auth validate it on form submit.
      if (process.env.SKILLSWAP_HOSTED_COURSE === "true") {
        const callback = new URL(url).searchParams.get("callbackURL");
        const reset = new URL("/reset-password", authBaseUrl);
        if (
          callback &&
          new URL(callback, authBaseUrl).searchParams.get("entry") === "demo"
        )
          reset.searchParams.set("entry", "demo");
        reset.searchParams.set("token", token);
        url = reset.href;
      }
      const content = authEmailContent(
        "reset-password",
        "uiLocale" in user && isLocale(user.uiLocale)
          ? user.uiLocale
          : localeFromHeaders(request?.headers),
        { url },
      );
      await sendResendEmail({ to: user.email, ...content });
    },
  },
  emailVerification: {
    sendOnSignUp: requireEmailVerification,
    sendOnSignIn: false,
    expiresIn: authLinkLifetimeSeconds,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }, request) => {
      const content = authEmailContent(
        "verify-email",
        localeFromHeaders(request?.headers),
        { url, name: user.name },
      );
      await sendResendEmail({ to: user.email, ...content }, true);
    },
  },
  rateLimit: {
    // The local course rehearsal also exercises the hosted throttles.
    enabled: process.env.NODE_ENV === "production" || isRehearsalDemoDatabase(),
    customRules: {
      "/send-verification-email": { window: 60, max: 5 },
      "/request-password-reset": { window: 60, max: 5 },
      ...(isRehearsalDemoDatabase() &&
      ["localhost", "127.0.0.1", "[::1]"].includes(
        new URL(authBaseUrl).hostname,
      )
        ? {
            "/sign-up/email": { window: 10, max: 60 },
            "/sign-in/email": { window: 10, max: 60 },
          }
        : {}),
    },
  },
  trustedOrigins: [authBaseUrl],
});
