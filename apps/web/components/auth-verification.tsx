"use client";

import { ArrowRight, CircleAlert, MailCheck } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/src/i18n/provider";
import { authFirstConnectionCopy } from "@/src/i18n/auth-first-connection-copy";
import { ResendVerification } from "./auth-concept";
import { AuthShell } from "./auth-shell";
import styles from "./auth-concept.module.css";

export type VerificationState = "verified" | "expired" | "invalid" | "sign-in";

export function AuthVerification({
  status,
  demoEntry,
}: {
  status: VerificationState;
  demoEntry: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const copy = authFirstConnectionCopy[language];
  const query = demoEntry ? "?entry=demo" : "";
  const verified = status === "verified";
  const stateCopy = {
    verified: [copy.verified, copy.verifiedDetail],
    expired: [copy.expired, copy.expiredDetail],
    invalid: [copy.invalid, copy.invalidDetail],
    "sign-in": [copy.alreadyVerified, copy.alreadyVerifiedDetail],
  }[status];
  return (
    <AuthShell>
      <div className={styles.context}>
        <h1 id="auth-title">{stateCopy[0]}</h1>
        <p>{stateCopy[1]}</p>
      </div>
      <div className={styles.successState} data-verification-state={status}>
        {verified ? (
          <MailCheck aria-hidden="true" />
        ) : (
          <CircleAlert aria-hidden="true" />
        )}
        {verified ? (
          <Link
            href={demoEntry ? "/demo" : "/prototype"}
            className={styles.primaryAction}
          >
            {copy.verifiedContinue} <ArrowRight aria-hidden="true" />
          </Link>
        ) : (
          <>
            <ResendVerification
              callback={`/verify-email${query}`}
              demoEntry={demoEntry}
            />
            <p className={styles.switchLine}>
              <Link href={`/login${query}`}>{t("authBackToLogin")}</Link>
            </p>
          </>
        )}
      </div>
    </AuthShell>
  );
}
