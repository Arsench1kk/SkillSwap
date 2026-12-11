"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  MailCheck,
  UserCheck,
} from "lucide-react";
import { authClient } from "@/src/lib/auth-client";
import { useTranslations } from "@/src/i18n/provider";
import { LanguageSwitcher } from "@/components/language-switcher";
import styles from "./auth-concept.module.css";

type AuthMode = "signup" | "login" | "forgot" | "reset";
type Role = "learner" | "mentor";
type Field = "name" | "email" | "password" | "confirmPassword";
type Errors = Partial<Record<Field, string>>;

export function AuthConcept({
  mode,
  initialRole = "learner",
  token,
  demoEntry = false,
  referralCode,
  initialEmail = "",
  linkError = false,
}: {
  mode: AuthMode;
  initialRole?: Role;
  token?: string;
  demoEntry?: boolean;
  referralCode?: string;
  initialEmail?: string;
  /** Better Auth redirected here with `error=INVALID_TOKEN` (expired or used link). */
  linkError?: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const destination = demoEntry ? "/demo" : "/prototype";
  const entryQuery = demoEntry ? "?entry=demo" : "";
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<Role>(initialRole);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [requestError, setRequestError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [resendPending, setResendPending] = useState(false);
  const [resendStatus, setResendStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [complete, setComplete] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [signOutPending, setSignOutPending] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  // Reset links are checked before the form is shown: Better Auth redirects an
  // expired or already used token with `error=INVALID_TOKEN`.
  const [resetLink, setResetLink] = useState<"ok" | "missing" | "expired">(
    mode !== "reset" ? "ok" : linkError ? "expired" : token ? "ok" : "missing",
  );
  const session = authClient.useSession();
  const signedInName =
    (mode === "login" || mode === "signup") && !complete && !redirecting
      ? (session.data?.user.name ?? null)
      : null;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const view = signedInName
    ? "signedIn"
    : resetLink !== "ok"
      ? "resetUnavailable"
      : complete
        ? "complete"
        : "form";
  const previousView = useRef(view);
  const sessionSettled = useRef(false);

  // Move focus to the heading when a user action changes the step, so keyboard
  // and screen-reader users start from the new next step instead of a removed
  // form. The first session check on page load does not move focus.
  useEffect(() => {
    const changed = view !== previousView.current;
    previousView.current = view;
    if (!sessionSettled.current) {
      sessionSettled.current = !session.isPending;
      return;
    }
    if (changed) headingRef.current?.focus();
  }, [view, session.isPending]);

  const title = {
    signup: t("onboardingSignupTitle"),
    login: t("onboardingLoginTitle"),
    forgot: t("authForgotTitle"),
    reset: t("authResetTitle"),
  }[mode];

  function validate(): boolean {
    const next: Errors = {};
    if (mode === "signup" && !name.trim())
      next.name = t("onboardingNameRequired");
    if (mode !== "reset") {
      if (!email.trim()) next.email = t("onboardingEmailRequired");
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        next.email = t("onboardingEmailInvalid");
      }
    }
    if (mode === "signup" || mode === "login" || mode === "reset") {
      if (!password) next.password = t("onboardingPasswordRequired");
      else if (password.length < 8)
        next.password = t("onboardingPasswordInvalid");
    }
    if (mode === "reset" && password !== confirmPassword) {
      next.confirmPassword = t("authPasswordMismatch");
    }
    setErrors(next);
    const firstInvalid = (
      ["name", "email", "password", "confirmPassword"] as const
    ).find((field) => next[field]);
    if (firstInvalid) {
      formRef.current
        ?.querySelector<HTMLInputElement>(`[data-field="${firstInvalid}"]`)
        ?.focus();
    }
    return Object.keys(next).length === 0;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequestError("");
    setResendStatus("");
    setVerificationRequired(false);
    if (!validate()) return;

    if (mode === "reset" && !token) {
      setResetLink("missing");
      return;
    }

    setPending(true);
    try {
      let result: {
        data?: {
          token?: string | null;
          status?: boolean;
          message?: string;
        } | null;
        error?: { message?: string; status?: number; code?: string } | null;
      };
      if (mode === "signup") {
        result = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
          activeRole: role,
          fetchOptions:
            demoEntry && referralCode
              ? { headers: { "x-skillswap-referral": referralCode } }
              : undefined,
          callbackURL: destination,
        });
      } else if (mode === "login") {
        result = await authClient.signIn.email({
          email: email.trim(),
          password,
          callbackURL: destination,
        });
      } else if (mode === "forgot") {
        result = await authClient.requestPasswordReset({
          email: email.trim(),
          redirectTo: `/reset-password${entryQuery}`,
        });
      } else {
        result = await authClient.resetPassword({
          newPassword: password,
          token: token!,
        });
      }

      if (result.error) {
        const message = result.error.message?.toLowerCase() ?? "";
        if (
          mode === "login" &&
          (result.error.code?.toUpperCase() === "EMAIL_NOT_VERIFIED" ||
            message.includes("email not verified"))
        ) {
          setVerificationRequired(true);
          return;
        }
        if (
          mode === "reset" &&
          result.error.code?.toUpperCase() === "INVALID_TOKEN"
        ) {
          setPassword("");
          setConfirmPassword("");
          setResetLink("expired");
          return;
        }
        setRequestError(
          /resend|email.*(config|setup)|not configured/.test(message)
            ? t("authEmailSetupError")
            : mode === "login"
              ? t("authLoginError")
              : mode === "reset"
                ? t("authResetError")
                : t("authRequestError"),
        );
        return;
      }

      if (mode === "login" || (mode === "signup" && result.data?.token)) {
        setRedirecting(true);
        router.push(destination);
        return;
      }
      setPassword("");
      setConfirmPassword("");
      setComplete(true);
    } catch {
      setRequestError(
        mode === "login" ? t("authLoginError") : t("authRequestError"),
      );
    } finally {
      setPending(false);
    }
  }

  async function resendVerification() {
    setResendPending(true);
    setResendStatus("");
    try {
      const result = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: destination,
      });
      setResendStatus(
        result.error
          ? t("authVerificationResendError")
          : t("authVerificationResent"),
      );
    } catch {
      setResendStatus(t("authVerificationResendError"));
    } finally {
      setResendPending(false);
    }
  }

  async function signOut() {
    setSignOutPending(true);
    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) setSignOutError(true);
      else await session.refetch();
    } catch {
      setSignOutError(true);
    } finally {
      setSignOutPending(false);
    }
  }

  const isConfirmation = complete && mode !== "reset";

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.wordmark} aria-label={t("brand")}>
          <span className={styles.brandMark} aria-hidden="true">
            s
          </span>
          <span>{t("brand")}</span>
        </Link>
        <Link className={styles.backLink} href="/">
          <ArrowLeft aria-hidden="true" /> {t("onboardingBackHome")}
        </Link>
        <LanguageSwitcher />
      </header>

      <section
        className={`${styles.layout} ${mode === "signup" ? styles.signupLayout : styles.compactLayout}`}
        aria-labelledby="auth-title"
      >
        <div className={styles.context}>
          <h1 id="auth-title" ref={headingRef} tabIndex={-1}>
            {view === "signedIn"
              ? t("authSignedInTitle")
              : view === "resetUnavailable"
                ? t("authResetUnavailableTitle")
                : isConfirmation
              ? mode === "signup"
                ? t("authCheckEmailTitle")
                : t("authRequestSentTitle")
              : complete
                ? t("authPasswordChangedTitle")
                : title}
          </h1>
          <p>
            {view === "signedIn"
              ? t("authSignedInText").replace("{name}", signedInName ?? "")
              : view === "resetUnavailable"
                ? t(
                    resetLink === "missing"
                      ? "authResetLinkInvalid"
                      : "authResetError",
                  )
                : isConfirmation
              ? mode === "signup"
                ? t("authCheckEmailText")
                : t("authRequestSentText")
              : complete
                ? t("authPasswordChangedText")
                : mode === "signup"
                  ? t(demoEntry ? "demoSignupText" : "onboardingSignupText")
                  : mode === "login"
                    ? t(demoEntry ? "demoLoginText" : "onboardingLoginText")
                    : mode === "forgot"
                      ? t("authForgotText")
                      : t("authResetText")}
          </p>
          {mode === "signup" && view === "form" && (
            <p className={styles.disclosure}>
              {t(demoEntry ? "demoAuthAudience" : "onboardingEligibility")}
            </p>
          )}
        </div>

        <div className={styles.formPanel}>
          {view === "signedIn" ? (
            <div className={styles.successState}>
              <UserCheck aria-hidden="true" />
              <Link className={styles.primaryAction} href={destination}>
                {t("authSignedInContinue")} <ArrowRight aria-hidden="true" />
              </Link>
              <button
                className={styles.secondaryAction}
                type="button"
                onClick={() => void signOut()}
                disabled={signOutPending}
              >
                {signOutPending ? t("authSubmitting") : t("authSignedInSwitch")}
              </button>
              {signOutError && (
                <p className={styles.formError} role="alert">
                  {t("authSignOutError")}
                </p>
              )}
            </div>
          ) : view === "resetUnavailable" ? (
            <div className={styles.successState}>
              <Link
                className={styles.primaryAction}
                href={`/forgot-password${entryQuery}`}
              >
                {t("authRequestNewReset")} <ArrowRight aria-hidden="true" />
              </Link>
              <p className={styles.switchLine}>
                <Link href={`/login${entryQuery}`}>{t("authBackToLogin")}</Link>
              </p>
            </div>
          ) : complete ? (
            <div
              className={styles.successState}
              role="status"
              aria-live="polite"
            >
              {isConfirmation && <MailCheck aria-hidden="true" />}
              {mode === "signup" && (
                <>
                  <strong>{email}</strong>
                  <button
                    className={styles.secondaryAction}
                    type="button"
                    onClick={() => void resendVerification()}
                    disabled={resendPending}
                  >
                    {resendPending
                      ? t("authSubmitting")
                      : t("authResendVerification")}
                  </button>
                  {resendStatus && (
                    <p
                      role={
                        resendStatus === t("authVerificationResendError")
                          ? "alert"
                          : "status"
                      }
                    >
                      {resendStatus}
                    </p>
                  )}
                </>
              )}
              <Link
                className={styles.primaryAction}
                href={`/login${entryQuery}`}
              >
                {t("authBackToLogin")} <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <form ref={formRef} noValidate onSubmit={submit}>
              {mode === "signup" && (
                <>
                  {!demoEntry && (
                    <fieldset className={styles.roleFieldset}>
                      <legend>{t("onboardingRolePrompt")}</legend>
                      <div className={styles.roleOptions}>
                        <button
                          type="button"
                          aria-pressed={role === "learner"}
                          className={
                            role === "learner" ? styles.roleSelected : ""
                          }
                          onClick={() => setRole("learner")}
                        >
                          {t("onboardingLearnerChoice")}
                        </button>
                        <button
                          type="button"
                          aria-pressed={role === "mentor"}
                          className={
                            role === "mentor" ? styles.roleSelected : ""
                          }
                          onClick={() => setRole("mentor")}
                        >
                          {t("onboardingMentorChoice")}
                        </button>
                      </div>
                    </fieldset>
                  )}
                  <div className={styles.field}>
                    <label htmlFor="signup-name">{t("onboardingName")}</label>
                    <input
                      id="signup-name"
                      data-field="name"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={
                        errors.name ? "name-error" : "name-hint"
                      }
                    />
                    {errors.name && (
                      <small id="name-error" className={styles.error}>
                        {errors.name}
                      </small>
                    )}
                    {!errors.name && (
                      <small id="name-hint" className={styles.hint}>
                        {t("onboardingNameHint")}
                      </small>
                    )}
                  </div>
                </>
              )}

              {mode !== "reset" && (
                <label className={styles.field}>
                  <span>{t("onboardingEmail")}</span>
                  <input
                    type="email"
                    data-field="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "email-error" : undefined}
                  />
                  {errors.email && (
                    <small id="email-error" className={styles.error}>
                      {errors.email}
                    </small>
                  )}
                </label>
              )}

              {mode !== "forgot" && (
                <PasswordInput
                  id="password"
                  field="password"
                  label={
                    mode === "reset"
                      ? t("authNewPassword")
                      : t("onboardingPassword")
                  }
                  value={password}
                  onChange={setPassword}
                  visible={showPassword}
                  setVisible={setShowPassword}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  error={errors.password}
                  hint={mode === "reset" ? "" : t("onboardingPasswordHint")}
                />
              )}

              {mode === "reset" && (
                <PasswordInput
                  id="confirm-password"
                  field="confirmPassword"
                  label={t("authConfirmPassword")}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  visible={showConfirmPassword}
                  setVisible={setShowConfirmPassword}
                  autoComplete="new-password"
                  error={errors.confirmPassword}
                  hint=""
                />
              )}

              {requestError && (
                <p className={styles.formError} role="alert">
                  {requestError}
                </p>
              )}

              {verificationRequired && mode === "login" && (
                <div className={styles.verificationNotice} role="status">
                  <MailCheck aria-hidden="true" />
                  <p>{t("authLoginNeedsVerification")}</p>
                  <strong>{email}</strong>
                  <button
                    className={styles.secondaryAction}
                    type="button"
                    onClick={() => void resendVerification()}
                    disabled={resendPending}
                  >
                    {resendPending
                      ? t("authSubmitting")
                      : t("authResendVerification")}
                  </button>
                  {resendStatus && (
                    <p
                      role={
                        resendStatus === t("authVerificationResendError")
                          ? "alert"
                          : "status"
                      }
                    >
                      {resendStatus}
                    </p>
                  )}
                </div>
              )}

              {mode === "login" && (
                <p className={styles.forgotLink}>
                  <Link href={`/forgot-password${entryQuery}`}>
                    {t("authForgotLink")}
                  </Link>
                </p>
              )}

              <button
                className={styles.primaryAction}
                type="submit"
                disabled={pending}
              >
                {pending
                  ? t("authSubmitting")
                  : {
                      signup: t("onboardingSignupSubmit"),
                      login: t("onboardingLoginSubmit"),
                      forgot: t("authSendResetLink"),
                      reset: t("authSavePassword"),
                    }[mode]}
                {!pending && <ArrowRight aria-hidden="true" />}
              </button>

              {(mode === "signup" || mode === "login") && (
                <p className={styles.switchLine}>
                  <Link
                    href={`${mode === "signup" ? "/login" : "/signup"}${entryQuery}`}
                  >
                    {mode === "signup"
                      ? t("onboardingHaveAccount")
                      : t("onboardingNewHere")}{" "}
                    {mode === "signup"
                      ? t("onboardingLogIn")
                      : t("onboardingCreateAccount")}
                  </Link>
                </p>
              )}
              {mode === "reset" && (
                <p className={styles.switchLine}>
                  <Link href={`/forgot-password${entryQuery}`}>
                    {t("authRequestNewReset")}
                  </Link>
                </p>
              )}
              {mode === "forgot" && (
                <p className={styles.switchLine}>
                  <Link href={`/login${entryQuery}`}>
                    {t("authBackToLogin")}
                  </Link>
                </p>
              )}
              {mode === "signup" && !demoEntry && (
                <p className={styles.existingFlow}>
                  {role === "mentor" ? (
                    <Link href="/mentor/join">
                      {t("onboardingMentorExistingFlow")}
                    </Link>
                  ) : (
                    <Link href="/request">
                      {t("onboardingUseExistingFlow")}
                    </Link>
                  )}
                </p>
              )}
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function PasswordInput({
  id,
  field,
  label,
  value,
  onChange,
  visible,
  setVisible,
  autoComplete,
  error,
  hint,
}: {
  id: string;
  field: Field;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  setVisible: (value: boolean) => void;
  autoComplete: string;
  error?: string;
  hint: string;
}) {
  const t = useTranslations();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <span className={styles.passwordField}>
        <input
          id={id}
          data-field={field}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
        />
        <button
          type="button"
          className={styles.passwordToggle}
          aria-label={
            visible ? t("onboardingHidePassword") : t("onboardingShowPassword")
          }
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </span>
      {error ? (
        <small id={`${id}-error`} className={styles.error}>
          {error}
        </small>
      ) : hint ? (
        <small id={`${id}-hint`} className={styles.hint}>
          {hint}
        </small>
      ) : null}
    </div>
  );
}
