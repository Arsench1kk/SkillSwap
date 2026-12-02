"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useTranslations } from "@/src/i18n/provider";
import { Button } from "@/components/ui/primitives";

type Window = { start: string; end: string };
const blankWindow = (): Window => ({ start: "", end: "" });

export function MentorJoinForm() {
  const t = useTranslations();
  const [windows, setWindows] = useState<Window[]>([
    blankWindow(),
    blankWindow(),
  ]);
  const [contactType, setContactType] = useState<"telegram" | "phone">(
    "telegram",
  );
  const [submitted, setSubmitted] = useState<"account" | "legacy" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const data = {
      displayName: String(form.get("displayName") ?? ""),
      category: String(form.get("category") ?? "STEM"),
      topic: String(form.get("topic") ?? ""),
      proofType: String(form.get("proofType") ?? "link"),
      proofReference: String(form.get("proofReference") ?? ""),
      availability: windows,
      contactType,
      contact: String(form.get("contact") ?? ""),
      consent: form.get("consent") === "on",
    };
    if (
      windows.length < 2 ||
      windows.some((window) => !window.start || !window.end)
    ) {
      setError(t("mentorWindowRequired"));
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/mentor/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error("join_failed");
      const result = (await response.json()) as { accountLinked?: boolean };
      setSubmitted(result.accountLinked ? "account" : "legacy");
    } catch {
      setError(t("mentorSubmitError"));
    } finally {
      setBusy(false);
    }
  }

  if (submitted)
    return (
      <section className="request-form" aria-live="polite">
        <h2>{t("mentorSubmittedTitle")}</h2>
        <p>{t("mentorSubmittedText")}</p>
        <Link
          className="public-text-link"
          href={submitted === "account" ? "/prototype?view=profile" : "/"}
        >
          {submitted === "account"
            ? t("mentorProfileBackLink")
            : t("privacyBack")}
        </Link>
      </section>
    );

  return (
    <form className="request-form" onSubmit={onSubmit}>
      <div className="request-field">
        <label htmlFor="mentor-name">{t("mentorDisplayName")}</label>
        <input
          id="mentor-name"
          name="displayName"
          autoComplete="name"
          required
          maxLength={60}
        />
      </div>
      <div className="request-field">
        <label htmlFor="mentor-category">{t("mentorCategory")}</label>
        <select id="mentor-category" name="category">
          <option value="STEM">{t("requestAreaStem")}</option>
          <option value="creative">{t("requestAreaCreative")}</option>
        </select>
      </div>
      <div className="request-field">
        <label htmlFor="mentor-topic">{t("mentorTopic")}</label>
        <input id="mentor-topic" name="topic" required maxLength={120} />
      </div>
      <div className="request-field">
        <label htmlFor="mentor-proof-type">{t("mentorProofType")}</label>
        <select id="mentor-proof-type" name="proofType">
          <option value="link">{t("mentorProofLink")}</option>
          <option value="file_reference">{t("mentorProofFile")}</option>
        </select>
      </div>
      <div className="request-field">
        <label htmlFor="mentor-proof-reference">
          {t("mentorProofReference")}
        </label>
        <input
          id="mentor-proof-reference"
          name="proofReference"
          required
          maxLength={1000}
        />
      </div>

      <fieldset className="request-fieldset">
        <legend>{t("mentorAvailability")}</legend>
        <p className="request-hint">{t("mentorTimeZone")}</p>
        <div className="request-window-list">
          {windows.map((window, index) => (
            <div className="request-window-grid" key={index}>
              <label htmlFor={`mentor-start-${index}`}>
                {t("requestWindowStart")} {index + 1}
              </label>
              <input
                id={`mentor-start-${index}`}
                type="datetime-local"
                value={window.start}
                onChange={(event) =>
                  setWindows((items) =>
                    items.map((item, i) =>
                      i === index
                        ? { ...item, start: event.target.value }
                        : item,
                    ),
                  )
                }
                required
              />
              <label htmlFor={`mentor-end-${index}`}>
                {t("requestWindowEnd")} {index + 1}
              </label>
              <input
                id={`mentor-end-${index}`}
                type="datetime-local"
                value={window.end}
                onChange={(event) =>
                  setWindows((items) =>
                    items.map((item, i) =>
                      i === index ? { ...item, end: event.target.value } : item,
                    ),
                  )
                }
                required
              />
            </div>
          ))}
          {windows.length < 3 && (
            <button
              className="request-add-window"
              type="button"
              onClick={() => setWindows((items) => [...items, blankWindow()])}
            >
              {t("requestAddWindow")}
            </button>
          )}
          {windows.length > 2 && (
            <button
              className="request-remove-window"
              type="button"
              onClick={() => setWindows((items) => items.slice(0, 2))}
            >
              {t("requestRemoveWindow")}
            </button>
          )}
        </div>
      </fieldset>

      <div className="request-field">
        <label htmlFor="mentor-contact-type">{t("mentorContact")}</label>
        <select
          id="mentor-contact-type"
          value={contactType}
          onChange={(event) =>
            setContactType(event.target.value as "telegram" | "phone")
          }
        >
          <option value="telegram">{t("requestContactTelegram")}</option>
          <option value="phone">{t("requestContactPhone")}</option>
        </select>
        <label htmlFor="mentor-contact-value">
          {contactType === "telegram"
            ? t("mentorTelegramInput")
            : t("mentorPhoneInput")}
        </label>
        <input
          id="mentor-contact-value"
          name="contact"
          autoComplete="tel"
          required
        />
      </div>
      <p className="request-hint">{t("mentorVisibility")}</p>
      <label className="request-consent">
        <input type="checkbox" name="consent" required />
        <span>{t("mentorConsent")}</span>
      </label>
      <p className="request-hint">
        <Link href="/privacy">{t("requestPrivacyLink")}</Link>
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Button className="request-submit" type="submit" disabled={busy}>
        {busy ? t("requestWorking") : t("mentorSubmit")}
      </Button>
    </form>
  );
}
