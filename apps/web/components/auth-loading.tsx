"use client";

import { useTranslations } from "@/src/i18n/provider";
import { AuthShell } from "./auth-shell";
import styles from "./auth-concept.module.css";

export function AuthLoading() {
  const t = useTranslations();
  return (
    <AuthShell>
      <div className={styles.context} role="status">
        <h1 id="auth-title">{t("brand")}</h1>
        <p>{t("authSubmitting")}</p>
      </div>
    </AuthShell>
  );
}
