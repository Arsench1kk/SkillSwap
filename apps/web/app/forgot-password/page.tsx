import { AuthLoading } from "@/components/auth-loading";
import { Suspense } from "react";
import { AuthEntry } from "@/components/auth-entry";

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <AuthEntry mode="forgot" />
    </Suspense>
  );
}
