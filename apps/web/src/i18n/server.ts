import { headers } from "next/headers";
import { isLocale, type Locale } from "./config";
import { localeFromHeaders } from "./resolve";
import { localeAccountSession } from "./account-locale";
import { createTranslator, type Translator } from "./translate";

/**
 * Locale for the current request in server components and route handlers.
 * Reads request data, so call it inside a dynamic segment or a Suspense
 * boundary (cacheComponents is enabled). Private-link pages are dynamic.
 */
async function getRequestLanguage() {
  const requestHeaders = await headers();
  const session = await localeAccountSession(requestHeaders);
  const preferred = session?.user.uiLocale;
  return {
    locale: isLocale(preferred) ? preferred : localeFromHeaders(requestHeaders),
    signedIn: Boolean(session),
  };
}

export async function getRequestLocale(): Promise<Locale> {
  return (await getRequestLanguage()).locale;
}

export async function getServerTranslator(): Promise<{
  locale: Locale;
  signedIn: boolean;
  t: Translator;
}> {
  const { locale, signedIn } = await getRequestLanguage();
  return { locale, signedIn, t: createTranslator(locale) };
}
