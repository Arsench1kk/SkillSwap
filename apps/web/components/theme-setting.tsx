"use client";

import { useTranslations } from "@/src/i18n/provider";

export function ThemeSetting() {
  const t = useTranslations();
  return (
    <select
      aria-label={t("appearanceTheme")}
      ref={(select) => {
        if (select)
          select.value = document.documentElement.dataset.theme ?? "system";
      }}
      onChange={(event) => {
        const value = event.currentTarget.value;
        const root = document.documentElement;
        if (value === "system") delete root.dataset.theme;
        else root.dataset.theme = value;
        try {
          if (value === "system") localStorage.removeItem("skillswap-theme");
          else localStorage.setItem("skillswap-theme", value);
        } catch {
          // The current page still uses the selected theme.
        }
      }}
    >
      <option value="system">{t("appearanceSystem")}</option>
      <option value="light">{t("appearanceLight")}</option>
      <option value="dark">{t("appearanceDark")}</option>
    </select>
  );
}
