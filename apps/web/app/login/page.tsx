import { AuthLoading } from "@/components/auth-loading";
import { Suspense } from "react";
import { AuthEntry } from "@/components/auth-entry";

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <AuthEntry mode="login" />
    </Suspense>
  );
}
