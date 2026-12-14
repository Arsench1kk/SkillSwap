"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { MessageKey } from "@/messages/en";
import { authClient } from "@/src/lib/auth-client";
import {
  defaultLocale,
  isLocale,
  legacyLocaleStorageKey,
  localeCookieMaxAgeSeconds,
  localeCookieName,
  type Locale,
} from "./config";
import { matchAcceptLanguage } from "./resolve";
import { createTranslator } from "./translate";

export type Language = Locale;

type LanguageContextValue = {
  language: Locale;
  setLanguage: (language: Locale) => Promise<void>;
  translate: (key: MessageKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);
const localeChangedStorageKey = "skillswap-locale-changed";

function readCookieLocale(): Locale | null {
  const value = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${localeCookieName}=`))
    ?.slice(localeCookieName.length + 1);
  return isLocale(value) ? value : null;
}

function readLegacyLocale(): Locale | null {
  try {
    const stored = localStorage.getItem(legacyLocaleStorageKey);
    return isLocale(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function LanguageProvider({
  children,
  initialLocale = defaultLocale,
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const router = useRouter();
  const { data, refetch } = authClient.useSession();
  const [deviceLocale, setDeviceLocale] = useState<Locale>(initialLocale);
  const [saved, setSaved] = useState<{ accountId: string; locale: Locale }>();
  const preferred =
    saved && saved.accountId === data?.user.id
      ? saved.locale
      : data?.user.uiLocale;
  const language = isLocale(preferred) ? preferred : deviceLocale;

  useEffect(() => {
    const cookie = readCookieLocale();
    const legacy = cookie ? null : readLegacyLocale();
    if (legacy) {
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${localeCookieName}=${legacy}; Path=/; Max-Age=${localeCookieMaxAgeSeconds}; SameSite=Lax${secure}`;
    }
    const resolved =
      cookie ??
      legacy ??
      matchAcceptLanguage(navigator.languages.join(",")) ??
      initialLocale;
    const timer = window.setTimeout(() => setDeviceLocale(resolved), 0);
    function syncPreference(event: StorageEvent) {
      if (event.key !== localeChangedStorageKey) return;
      const next = readCookieLocale();
      if (next) setDeviceLocale(next);
      void refetch().then(() => setSaved(undefined));
    }
    window.addEventListener("storage", syncPreference);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", syncPreference);
    };
  }, [initialLocale, refetch]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback(
    async (next: Locale) => {
      const response = await fetch("/api/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
      });
      if (!response.ok) throw new Error("Locale preference was not saved");
      const result: { accountId: string | null } = await response.json();
      setDeviceLocale(next);
      if (result.accountId)
        setSaved({ accountId: result.accountId, locale: next });
      try {
        localStorage.setItem(legacyLocaleStorageKey, next);
        localStorage.setItem(localeChangedStorageKey, crypto.randomUUID());
      } catch {
        // The cookie is available when local storage is not.
      }
      router.refresh();
    },
    [router],
  );

  const translate = useMemo(() => createTranslator(language), [language]);
  const value = useMemo(
    () => ({ language, setLanguage, translate }),
    [language, setLanguage, translate],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context)
    throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}

export function useTranslations() {
  return useLanguage().translate;
}
