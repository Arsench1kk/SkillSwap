"use client";

import { useSearchParams } from "next/navigation";
import { AuthConcept } from "@/components/auth-concept";

const personas = ["arsen", "aisha", "daniyar", "aruzhan", "mira", "reviewer"];

export function AuthEntry({ mode }: { mode: "login" | "forgot" }) {
  const params = useSearchParams();
  const demoEntry = params.get("entry") === "demo";
  const persona = params.get("persona") ?? "";
  const initialEmail =
    demoEntry && personas.includes(persona)
      ? `${persona}-demo@example.test`
      : "";
  return (
    <AuthConcept
      key={initialEmail}
      mode={mode}
      demoEntry={demoEntry}
      initialEmail={initialEmail}
    />
  );
}
