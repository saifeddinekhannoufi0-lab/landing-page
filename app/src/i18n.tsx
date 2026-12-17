import React, { createContext, useContext, useState } from "react";
import en from "@shared/i18n/en.json";
import fr from "@shared/i18n/fr.json";
import type { Language } from "./types";

const dictionaries: Record<Language, Record<string, unknown>> = { en, fr };

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (path: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function resolvePath(obj: unknown, path: string): string | undefined {
  const parts = path.split(".");
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === "string" ? cur : undefined;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem("medidesk_lang");
    return saved === "fr" ? "fr" : "en";
  });

  const setLang = (next: Language) => {
    setLangState(next);
    localStorage.setItem("medidesk_lang", next);
    document.documentElement.lang = next;
  };

  const t = (path: string, vars?: Record<string, string | number>): string => {
    let raw = resolvePath(dictionaries[lang], path) ?? resolvePath(dictionaries.en, path) ?? path;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        raw = raw.replaceAll(`{${k}}`, String(v));
      }
    }
    return raw;
  };

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
