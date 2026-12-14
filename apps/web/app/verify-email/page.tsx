import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { AuthLoading } from "@/components/auth-loading";
import {
  AuthVerification,
  type VerificationState,
} from "@/components/auth-verification";
import { auth } from "@/src/lib/auth";

export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

type Query = Promise<{ entry?: string; error?: string }>;

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Query;
}) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <VerificationContent query={searchParams} />
    </Suspense>
  );
}

async function VerificationContent({ query }: { query: Query }) {
  const { entry, error } = await query;
  const session = error
    ? null
    : await auth.api.getSession({ headers: await headers() });
  const status: VerificationState =
    error === "TOKEN_EXPIRED"
      ? "expired"
      : error
        ? "invalid"
        : session?.user.emailVerified
          ? "verified"
          : "sign-in";
  return <AuthVerification status={status} demoEntry={entry === "demo"} />;
}
