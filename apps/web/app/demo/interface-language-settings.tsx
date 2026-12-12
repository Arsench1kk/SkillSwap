"use client";

import { Check, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { locales, type Locale } from "@/src/i18n/config";
import { useLanguage } from "@/src/i18n/provider";
import styles from "./demo-activity.module.css";
import { trustCopy } from "./trust-center-copy";

const nativeNames: Record<Locale, string> = {
  en: "English",
  ru: "Русский",
  kk: "Қазақша",
};

export function InterfaceLanguageSettings({
  standalone,
  backHref = "/demo",
}: {
  standalone?: boolean;
  backHref?: string;
}) {
  const { language, setLanguage, translate: t } = useLanguage();
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<"saved" | "error">();

  async function choose(locale: Locale) {
    if (pending) return;
    setPending(true);
    setStatus(undefined);
    try {
      await setLanguage(locale);
      setStatus("saved");
    } catch {
      setStatus("error");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className={styles.preferences}
      data-interface-language-settings
      aria-labelledby="interface-language-title"
    >
      {standalone && (
        <>
          <Link className={styles.textAction} href={backHref}>
            <ChevronLeft size={18} aria-hidden />{" "}
            {backHref.includes("trust")
              ? trustCopy[language].shorterName
              : t("prototypeNavHome")}
          </Link>
          <h1>{t("demoSettings")}</h1>
        </>
      )}
      <h2 id="interface-language-title">{t("languageLabel")}</h2>
      <form
        className={styles.languageChoices}
        action="/api/locale"
        method="post"
        role="group"
        aria-labelledby="interface-language-title"
      >
        <input type="hidden" name="next" value={`/demo?${params.toString()}`} />
        {locales.map((locale) => (
          <button
            key={locale}
            type="submit"
            name="locale"
            value={locale}
            lang={locale}
            aria-pressed={locale === language}
            aria-disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              void choose(locale);
            }}
          >
            <span>{nativeNames[locale]}</span>
            {locale === language && <Check size={18} aria-hidden />}
          </button>
        ))}
      </form>
      {status === "saved" && <p role="status">{t("interfaceLanguageSaved")}</p>}
      {status === "error" && <p role="alert">{t("interfaceLanguageFailed")}</p>}
    </section>
  );
}
