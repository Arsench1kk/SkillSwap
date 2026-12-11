"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, MailCheck } from "lucide-react";
import { authClient } from "@/src/lib/auth-client";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { authFirstConnectionCopy } from "@/src/i18n/auth-first-connection-copy";
import { AuthShell } from "./auth-shell";
import styles from "./auth-concept.module.css";

type AuthMode = "signup" | "login" | "forgot" | "reset";
type Role = "learner" | "mentor";
type Field = "name" | "email" | "password" | "confirmPassword";
type Errors = Partial<Record<Field, string>>;

const noopSubscription = () => () => {};
const isBrowser = () => true;
const isServer = () => false;

export function useAuthHydrated() {
  // A prehydration form must not submit a native navigation or appear ready
  // before React can run validation.
  return useSyncExternalStore(noopSubscription, isBrowser, isServer);
}

function values(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    name: String(data.get("name") ?? "").trim(),
    email: String(data.get("email") ?? "").trim(),
    password: String(data.get("password") ?? ""),
    confirmPassword: String(data.get("confirmPassword") ?? ""),
  };
}

function focusError(form: HTMLFormElement, errors: Errors) {
  const field = Object.keys(errors)[0];
  if (field)
    requestAnimationFrame(() =>
      form.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus(),
    );
}

export function AuthConcept({
  mode,
  initialRole = "learner",
  token,
  demoEntry = false,
  referralCode,
  initialEmail = "",
}: {
  mode: AuthMode;
  initialRole?: Role;
  token?: string;
  demoEntry?: boolean;
  referralCode?: string;
  initialEmail?: string;
}) {
  const { language, translate: t } = useLanguage();
  const copy = authFirstConnectionCopy[language];
  const router = useRouter();
  const hydrated = useAuthHydrated();
  const destination = demoEntry ? "/demo" : "/prototype";
  const entryQuery = demoEntry ? "?entry=demo" : "";
  const verifyCallback = demoEntry ? "/verify-email?entry=demo" : destination;
  const [email, setEmail] = useState(initialEmail);
  const [role, setRole] = useState<Role>(initialRole);
  const [errors, setErrors] = useState<Errors>({});
  const [requestError, setRequestError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [pending, setPending] = useState(false);
  const [complete, setComplete] = useState(false);
  const [invalidReset, setInvalidReset] = useState(mode === "reset" && !token);
  const busy = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (complete || invalidReset) titleRef.current?.focus();
  }, [complete, invalidReset]);

  const baseTitle = {
    signup: t("onboardingSignupTitle"),
    login: t("onboardingLoginTitle"),
    forgot: t("authForgotTitle"),
    reset: t("authResetTitle"),
  }[mode];
  const completedTitle = {
    signup: t("authCheckEmailTitle"),
    login: baseTitle,
    forgot: t("authRequestSentTitle"),
    reset: t("authPasswordChangedTitle"),
  }[mode];
  const intro = complete
    ? {
        signup: t("authCheckEmailText"),
        login: t("onboardingLoginText"),
        forgot: t("authRequestSentText"),
        reset: t("authPasswordChangedText"),
      }[mode]
    : {
        signup: t(demoEntry ? "demoSignupText" : "onboardingSignupText"),
        login: t(demoEntry ? "demoLoginText" : "onboardingLoginText"),
        forgot: t("authForgotText"),
        reset: invalidReset ? t("authResetLinkInvalid") : t("authResetText"),
      }[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || busy.current || invalidReset) return;
    const form = event.currentTarget;
    const input = values(form);
    const next: Errors = {};
    if (mode === "signup" && !input.name)
      next.name = t("onboardingNameRequired");
    if (mode !== "reset") {
      if (!input.email) next.email = t("onboardingEmailRequired");
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
        next.email = t("onboardingEmailInvalid");
    }
    if (mode !== "forgot") {
      if (!input.password) next.password = t("onboardingPasswordRequired");
      else if (input.password.length < 8)
        next.password = t("onboardingPasswordInvalid");
    }
    if (mode === "reset" && input.password !== input.confirmPassword)
      next.confirmPassword = t("authPasswordMismatch");
    setErrors(next);
    setRequestError("");
    setVerificationRequired(false);
    if (Object.keys(next).length) {
      focusError(form, next);
      return;
    }

    setEmail(input.email);
    busy.current = true;
    setPending(true);
    let redirecting = false;
    try {
      let result: {
        data?: {
          token?: string | null;
          status?: boolean;
          message?: string;
        } | null;
        error?: { code?: string; status?: number } | null;
      };
      if (mode === "signup") {
        result = await authClient.signUp.email({
          name: input.name,
          email: input.email,
          password: input.password,
          activeRole: role,
          fetchOptions:
            demoEntry && referralCode
              ? { headers: { "x-skillswap-referral": referralCode } }
              : undefined,
          callbackURL: verifyCallback,
        });
      } else if (mode === "login") {
        result = await authClient.signIn.email({
          email: input.email,
          password: input.password,
          callbackURL: verifyCallback,
        });
      } else if (mode === "forgot") {
        result = await authClient.requestPasswordReset({
          email: input.email,
          redirectTo: `/reset-password${entryQuery}`,
        });
      } else {
        result = await authClient.resetPassword({
          newPassword: input.password,
          token: token!,
        });
      }

      if (result.error) {
        if (mode === "login" && result.error.code === "EMAIL_NOT_VERIFIED") {
          setVerificationRequired(true);
        } else if (
          mode === "reset" &&
          /(?:INVALID|EXPIRED)_TOKEN/.test(result.error.code ?? "")
        ) {
          setInvalidReset(true);
        } else {
          setRequestError(
            result.error.status === 429
              ? copy.tryLater
              : mode === "login"
                ? t("authLoginError")
                : mode === "reset"
                  ? t("authResetError")
                  : t("authRequestError"),
          );
        }
        return;
      }

      if (mode === "login" || (mode === "signup" && result.data?.token)) {
        router.replace(destination);
        redirecting = true;
      } else {
        setComplete(true);
      }
    } catch {
      setRequestError(
        mode === "login" ? t("authLoginError") : t("authRequestError"),
      );
    } finally {
      if (!redirecting) {
        busy.current = false;
        setPending(false);
      }
    }
  }

  return (
    <AuthShell>
      <div className={styles.context}>
        <h1
          id="auth-title"
          ref={titleRef}
          tabIndex={complete || invalidReset ? -1 : undefined}
        >
          {complete ? completedTitle : baseTitle}
        </h1>
        <p>{intro}</p>
        {mode === "signup" && !complete && (
          <p className={styles.disclosure}>
            {t(demoEntry ? "demoAuthAudience" : "onboardingEligibility")}
          </p>
        )}
      </div>

      {complete || invalidReset ? (
        <div className={styles.successState}>
          {complete && <MailCheck aria-hidden="true" />}
          {complete && mode === "signup" && (
            <>
              <strong>{email}</strong>
              <ResendVerification
                email={email}
                callback={verifyCallback}
                demoEntry={demoEntry}
              />
            </>
          )}
          <Link
            className={styles.primaryAction}
            href={`${invalidReset ? "/forgot-password" : "/login"}${entryQuery}`}
          >
            {t(invalidReset ? "authRequestNewReset" : "authBackToLogin")}
            <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <form noValidate onSubmit={submit} aria-busy={pending || undefined}>
          {mode === "signup" && (
            <>
              {!demoEntry && (
                <fieldset className={styles.roleFieldset}>
                  <legend>{t("onboardingRolePrompt")}</legend>
                  <div className={styles.roleOptions}>
                    {(["learner", "mentor"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={role === option}
                        onClick={() => setRole(option)}
                      >
                        {t(
                          option === "learner"
                            ? "onboardingLearnerChoice"
                            : "onboardingMentorChoice",
                        )}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              <div className={styles.field}>
                <label htmlFor="auth-name">{t("onboardingName")}</label>
                <input
                  id="auth-name"
                  name="name"
                  autoComplete="name"
                  maxLength={80}
                  required
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "name-error" : undefined}
                />
                {errors.name && (
                  <small id="name-error" className={styles.error}>
                    {errors.name}
                  </small>
                )}
              </div>
            </>
          )}

          {mode !== "reset" && (
            <div className={styles.field}>
              <label htmlFor="auth-email">{t("onboardingEmail")}</label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete={mode === "login" ? "username" : "email"}
                defaultValue={initialEmail}
                required
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
              />
              {errors.email && (
                <small id="email-error" className={styles.error}>
                  {errors.email}
                </small>
              )}
            </div>
          )}

          {mode !== "forgot" && (
            <PasswordInput
              name="password"
              label={t(
                mode === "reset" ? "authNewPassword" : "onboardingPassword",
              )}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              error={errors.password}
              hint={mode === "login" ? undefined : t("onboardingPasswordHint")}
            />
          )}
          {mode === "reset" && (
            <PasswordInput
              name="confirmPassword"
              label={t("authConfirmPassword")}
              autoComplete="new-password"
              error={errors.confirmPassword}
            />
          )}
          {requestError && (
            <p className={styles.formError} role="alert">
              {requestError}
            </p>
          )}
          {verificationRequired && (
            <div className={styles.verificationNotice}>
              <p role="status">{t("authLoginNeedsVerification")}</p>
              <ResendVerification
                email={email}
                callback={verifyCallback}
                demoEntry={demoEntry}
              />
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
            type="submit"
            className={styles.primaryAction}
            disabled={!hydrated || pending}
          >
            {pending
              ? t("authSubmitting")
              : t(
                  (
                    {
                      signup: "onboardingSignupSubmit",
                      login: "onboardingLoginSubmit",
                      forgot: "authSendResetLink",
                      reset: "authSavePassword",
                    } as const
                  )[mode],
                )}
            {!pending && <ArrowRight aria-hidden="true" />}
          </button>

          {(mode === "signup" || mode === "login") && (
            <p className={styles.switchLine}>
              {t(
                mode === "signup"
                  ? "onboardingHaveAccount"
                  : "onboardingNewHere",
              )}{" "}
              <Link
                href={`${mode === "signup" ? "/login" : "/signup"}${entryQuery}`}
              >
                {t(
                  mode === "signup"
                    ? "onboardingLogIn"
                    : "onboardingCreateAccount",
                )}
              </Link>
            </p>
          )}
          {(mode === "reset" || mode === "forgot") && (
            <p className={styles.switchLine}>
              <Link
                href={`${mode === "reset" ? "/forgot-password" : "/login"}${entryQuery}`}
              >
                {t(
                  mode === "reset" ? "authRequestNewReset" : "authBackToLogin",
                )}
              </Link>
            </p>
          )}
          {mode === "signup" && !demoEntry && (
            <p className={styles.existingFlow}>
              <Link href={role === "mentor" ? "/mentor/join" : "/request"}>
                {t(
                  role === "mentor"
                    ? "onboardingMentorExistingFlow"
                    : "onboardingUseExistingFlow",
                )}
              </Link>
            </p>
          )}
        </form>
      )}
    </AuthShell>
  );
}

function PasswordInput({
  name,
  label,
  autoComplete,
  error,
  hint,
}: {
  name: "password" | "confirmPassword";
  label: string;
  autoComplete: "current-password" | "new-password";
  error?: string;
  hint?: string;
}) {
  const t = useTranslations();
  const [visible, setVisible] = useState(false);
  return (
    <div className={styles.field}>
      <label htmlFor={name}>{label}</label>
      <div className={styles.passwordField}>
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          maxLength={128}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${name}-error` : hint ? `${name}-hint` : undefined
          }
        />
        <button
          type="button"
          className={styles.passwordToggle}
          aria-label={t(
            visible ? "onboardingHidePassword" : "onboardingShowPassword",
          )}
          onClick={() => setVisible((previous) => !previous)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      {error ? (
        <small id={`${name}-error`} className={styles.error}>
          {error}
        </small>
      ) : hint ? (
        <small id={`${name}-hint`} className={styles.hint}>
          {hint}
        </small>
      ) : null}
    </div>
  );
}

export function ResendVerification({
  email,
  callback,
  demoEntry,
}: {
  email?: string;
  callback: string;
  demoEntry: boolean;
}) {
  const { language, translate: t } = useLanguage();
  const copy = authFirstConnectionCopy[language];
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<"sent" | "error" | "limit">();
  const busy = useRef(false);

  async function send(address: string) {
    if (busy.current || !address) return;
    busy.current = true;
    setPending(true);
    setStatus(undefined);
    try {
      const result = await authClient.sendVerificationEmail({
        email: address,
        callbackURL: callback,
      });
      setStatus(
        result.error?.status === 429
          ? "limit"
          : result.error
            ? "error"
            : "sent",
      );
    } catch {
      setStatus("error");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const message =
    status === "sent"
      ? demoEntry
        ? copy.genericResend
        : t("authVerificationResent")
      : status === "limit"
        ? copy.tryLater
        : t("authVerificationResendError");
  const ready = useAuthHydrated();
  const label = pending
    ? t("authSubmitting")
    : email
      ? t("authResendVerification")
      : copy.requestVerification;

  return (
    <div className={styles.resendForm}>
      {email ? (
        <button
          type="button"
          className={styles.secondaryAction}
          disabled={!ready || pending}
          onClick={() => void send(email)}
        >
          {label}
        </button>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (ready)
              void send(
                String(
                  new FormData(event.currentTarget).get("email") ?? "",
                ).trim(),
              );
          }}
        >
          <label className={styles.field}>
            <span>{t("onboardingEmail")}</span>
            <input type="email" name="email" autoComplete="email" required />
          </label>
          <button
            type="submit"
            className={styles.primaryAction}
            disabled={!ready || pending}
          >
            {label}
          </button>
        </form>
      )}
      {status && (
        <p
          className={status === "sent" ? styles.hint : styles.formError}
          role={status === "sent" ? "status" : "alert"}
        >
          {message}
        </p>
      )}
    </div>
  );
}
