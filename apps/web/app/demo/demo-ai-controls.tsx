"use client";

import { useId } from "react";
import type { DemoAiFallback, DemoAiMode } from "@/src/contracts/demo-ai";
import { useTranslations } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";

const fallbackLabels = {
  configuration: "demoAiMissing",
  unavailable: "demoAiUnavailable",
  limit: "demoAiLimited",
} as const;

export function DemoAiModeControl({
  configured,
  mode,
  onChange,
}: {
  configured: boolean;
  mode: DemoAiMode;
  onChange: (mode: DemoAiMode) => void;
}) {
  const t = useTranslations();
  const id = useId();
  return (
    <div className={fields.field}>
      <label htmlFor={id}>{t("demoAiModeLabel")}</label>
      <select
        id={id}
        aria-describedby={`${id}-help`}
        value={mode}
        onChange={(event) =>
          onChange(event.currentTarget.value === "live" ? "live" : "local")
        }
      >
        <option value="local">{t("demoAiDemo")}</option>
        <option value="live" disabled={!configured}>
          {t("demoAiLive")}
        </option>
      </select>
      <span className={fields.hint} id={`${id}-help`}>
        {t(
          !configured
            ? "demoAiMissing"
            : mode === "live"
              ? "demoAiPrivacy"
              : "demoAiLocalHint",
        )}
      </span>
    </div>
  );
}

export function DemoAiSource({
  mode,
  fallback,
}: {
  mode: DemoAiMode;
  fallback?: DemoAiFallback;
}) {
  const t = useTranslations();
  return (
    <p role="status" className={fields.hint}>
      <strong>{t(mode === "live" ? "demoAiLive" : "demoMatchMode")}</strong>
      {fallback && <> · {t(fallbackLabels[fallback])}</>}
    </p>
  );
}
