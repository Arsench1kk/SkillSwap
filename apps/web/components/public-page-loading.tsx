"use client";

import Link from "next/link";
import { useTranslations } from "@/src/i18n/provider";

export function PublicPageLoading() {
  const t = useTranslations();
  return (
    <main className="public-page">
      <div className="public-content">
        <Link className="public-brand" href="/">
          {t("brand")}
        </Link>
        <section className="public-panel" role="status" aria-busy="true">
          <p className="public-copy">{t("loading")}</p>
        </section>
      </div>
    </main>
  );
}
