"use client";

import { useState } from "react";
import { useTranslations } from "@/src/i18n/provider";

export function SessionActions({
  token,
  canCancel,
  meetUrl,
}: {
  token: string;
  canCancel: boolean;
  meetUrl?: string | null;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cancelled, setCancelled] = useState(false);
  async function start() {
    setError("");
    try {
      const response = await fetch("/api/session/action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, action: "start" }),
      });
      if (!response.ok) throw new Error("action_failed");
    } catch {
      setError(t("sessionActionError"));
    }
  }
  async function cancel() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/session/action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, action: "cancel" }),
      });
      if (!response.ok) throw new Error("action_failed");
      setCancelled(true);
    } catch {
      setError(t("sessionActionError"));
    } finally {
      setBusy(false);
    }
  }
  if (cancelled)
    return (
      <p className="privacy-review-note" role="status">
        {t("sessionCancelled")}
      </p>
    );
  return (
    <div className="status-actions">
      {meetUrl && (
        <a
          className="public-button session-meet"
          href={meetUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => void start()}
        >
          {t("sessionOpenMeet")}
        </a>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {canCancel && (
        <button
          className="public-button public-button-secondary"
          type="button"
          disabled={busy}
          onClick={cancel}
        >
          {busy ? t("requestWorking") : t("sessionCannotAttend")}
        </button>
      )}
    </div>
  );
}
