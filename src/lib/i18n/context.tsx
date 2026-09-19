"use client";
import { createContext, useContext, useMemo } from "react";
import { i18nFor, type I18n, type Locale } from "./index";

/**
 * Client-side access to the current language. The provider is mounted once
 * in the app shell with the locale the server resolved; components call
 * `useI18n()` for strings and date formatting. Without a provider (unit
 * tests) the context speaks English so assertions stay language-neutral.
 */
const I18nContext = createContext<I18n>(i18nFor("en"));

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => i18nFor(locale), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
