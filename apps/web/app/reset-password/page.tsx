import type { Metadata } from "next";
import { AuthLoading } from "@/components/auth-loading";
import { Suspense } from "react";
import { ResetPasswordContent } from "./reset-password-content";

export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
