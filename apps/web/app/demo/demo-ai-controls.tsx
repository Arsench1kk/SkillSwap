"use client";

import { useId } from "react";
import type { DemoAiFallback, DemoAiMode } from "@/src/contracts/demo-ai";
import { useTranslations } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";
import styles from "./demo-match.module.css";

const fallbackLabels = {
  configuration: "demoAiMissing",
  unavailable: "demoAiUnavailable",
  invalid_response: "demoAiInvalidResponse",
  limit: "demoAiLimited",
  busy: "demoAiBusy",
  rate: "demoAiRate",
  daily: "demoAiDaily",
  budget: "demoAiBudget",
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
          {t("demoAiRequestLive")}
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
  edited,
  matching,
}: {
  mode: DemoAiMode;
  fallback?: DemoAiFallback;
  edited?: boolean;
  matching?: boolean;
}) {
  const t = useTranslations();
  return (
    <p role="status" className={styles.source}>
      <strong data-live={mode === "live"}>
        {t(
          edited
            ? mode === "live"
              ? "demoAiEditedLive"
              : "demoAiEditedLocal"
            : mode === "live"
              ? "demoAiLive"
              : matching
                ? "demoMatchMode"
                : "demoAiLocalResult",
        )}
      </strong>
      <DemoAiFallbackHint fallback={fallback} />
    </p>
  );
}

export function DemoAiFallbackHint({
  fallback,
}: {
  fallback?: DemoAiFallback;
}) {
  const t = useTranslations();
  return fallback ? (
    <span className={fields.hint}>{t(fallbackLabels[fallback])}</span>
  ) : null;
}
