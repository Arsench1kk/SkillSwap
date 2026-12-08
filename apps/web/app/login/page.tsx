import { Suspense } from "react";
import { AuthEntry } from "@/components/auth-entry";
import { PublicPageLoading } from "@/components/public-page-loading";

export default function LoginPage() {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <AuthEntry mode="login" />
    </Suspense>
  );
}
