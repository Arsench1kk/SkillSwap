import { AuthLoading } from "@/components/auth-loading";
import { Suspense } from "react";
import { SignupContent } from "./signup-content";

export default function SignupPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <SignupContent />
    </Suspense>
  );
}
