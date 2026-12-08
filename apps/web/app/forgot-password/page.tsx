import { Suspense } from "react";
import { AuthEntry } from "@/components/auth-entry";
import { PublicPageLoading } from "@/components/public-page-loading";

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <AuthEntry mode="forgot" />
    </Suspense>
  );
}
