"use client";

import { useSearchParams } from "next/navigation";
import { AuthConcept } from "@/components/auth-concept";

export function AuthEntry({ mode }: { mode: "login" | "forgot" }) {
  const params = useSearchParams();
  return <AuthConcept mode={mode} demoEntry={params.get("entry") === "demo"} />;
}
