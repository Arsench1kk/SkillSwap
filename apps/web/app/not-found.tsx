"use client";

import Link from "next/link";
import { useTranslations } from "@/src/i18n/provider";

export default function NotFound() {
  const t = useTranslations();
  return (
    <main className="public-page">
      <div className="public-content">
        <section className="public-panel">
          <p className="public-brand">{t("brand")}</p>
          <h1>{t("demoPageMissing")}</h1>
          <p className="public-copy">{t("demoPageMissingText")}</p>
          <Link className="public-link" href="/">
            {t("onboardingBackHome")}
          </Link>
        </section>
      </div>
    </main>
  );
}
