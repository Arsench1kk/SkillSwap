"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "@/src/i18n/provider";

const categories = [
  ["safety_concern", "reportSafetyConcern"],
  ["mentor_conduct", "reportMentorConduct"],
  ["scheduling", "reportScheduling"],
  ["privacy_contact", "reportPrivacyContact"],
  ["other", "reportOther"],
] as const;

export function ReportForm(
  props: { token: string; responseText: string } | { publicId: string },
) {
  const t = useTranslations();
  const profile = "publicId" in props;
  const responseText = profile ? t("profileReportReply") : props.responseText;
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch(
        profile ? "/api/account/mentor-profile-reports" : "/api/report",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...(profile
              ? { publicId: props.publicId }
              : { token: props.token }),
            category: form.get("category"),
            details: form.get("details"),
          }),
        },
      );
      const result = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (response.status === 400 && result?.error === "contact_details")
        throw new Error("contact_details");
      if (profile && response.status === 404)
        throw new Error("profile_unavailable");
      if (!response.ok) throw new Error("report_failed");
      setSent(true);
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message === "contact_details"
          ? t("reportContactRejected")
          : caught instanceof Error && caught.message === "profile_unavailable"
            ? t("profileReportUnavailable")
            : t(profile ? "profileReportError" : "reportError"),
      );
    } finally {
      setBusy(false);
    }
  }
  if (sent)
    return (
      <div className="status-details" role="status">
        <p>{t("reportThanks")}</p>
        <p>{responseText}</p>
      </div>
    );
  return (
    <form className="report-form" onSubmit={submit}>
      <fieldset className="request-fieldset">
        <legend>{t("reportCategory")}</legend>
        <div className="request-choice-list">
          {categories.map(([value, label]) => (
            <label className="request-choice" key={value}>
              <input type="radio" name="category" value={value} required />
              <span>{t(label)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="request-field">
        <label htmlFor="report-details">{t("reportDetails")}</label>
        <textarea
          id="report-details"
          name="details"
          maxLength={1000}
          rows={5}
        />
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="ui-button ui-button-primary request-submit"
        disabled={busy}
      >
        {busy ? t("requestWorking") : t("reportSubmit")}
      </button>
    </form>
  );
}
