import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import ptBRCommon from "./locales/pt-BR/common.json" with { type: "json" };
import ptBRNavigation from "./locales/pt-BR/navigation.json" with { type: "json" };
import ptBRCatalog from "./locales/pt-BR/catalog.json" with { type: "json" };
import ptBRRaffle from "./locales/pt-BR/raffle.json" with { type: "json" };
import ptBRPresentations from "./locales/pt-BR/presentations.json" with { type: "json" };
import ptBRDocs from "./locales/pt-BR/docs.json" with { type: "json" };

import enCommon from "./locales/en/common.json" with { type: "json" };
import enNavigation from "./locales/en/navigation.json" with { type: "json" };
import enCatalog from "./locales/en/catalog.json" with { type: "json" };
import enRaffle from "./locales/en/raffle.json" with { type: "json" };
import enPresentations from "./locales/en/presentations.json" with { type: "json" };
import enDocs from "./locales/en/docs.json" with { type: "json" };

export const SUPPORTED_LANGUAGES = ["pt-BR", "en"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_OPTIONS: Array<{
  code: SupportedLanguage;
  label: string;
  shortLabel: string;
  flag: string;
}> = [
  {
    code: "pt-BR",
    label: "Português (Brasil)",
    shortLabel: "PT",
    flag: "🇧🇷",
  },
  {
    code: "en",
    label: "English",
    shortLabel: "EN",
    flag: "🇺🇸",
  },
];

const getStoredLanguage = (): SupportedLanguage => {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem("meetstack_language");
    if (saved === "pt-BR" || saved === "en") {
      return saved;
    }
  }
  return "pt-BR";
};

export const defaultLanguage: SupportedLanguage = getStoredLanguage();

const resources = {
  "pt-BR": {
    common: ptBRCommon,
    navigation: ptBRNavigation,
    catalog: ptBRCatalog,
    raffle: ptBRRaffle,
    presentations: ptBRPresentations,
    docs: ptBRDocs,
  },
  en: {
    common: enCommon,
    navigation: enNavigation,
    catalog: enCatalog,
    raffle: enRaffle,
    presentations: enPresentations,
    docs: enDocs,
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: defaultLanguage,
  fallbackLng: "pt-BR",
  defaultNS: "common",
  ns: ["common", "navigation", "catalog", "raffle", "presentations", "docs"],
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== "undefined") {
  document.documentElement.lang = defaultLanguage;
}

export const setLanguage = async (lang: SupportedLanguage) => {
  await i18n.changeLanguage(lang);
  if (typeof window !== "undefined") {
    localStorage.setItem("meetstack_language", lang);
    document.documentElement.lang = lang;
    window.dispatchEvent(
      new CustomEvent("meetstack:languagechange", { detail: { lang } }),
    );
  }
};

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (
      event.key === "meetstack_language" &&
      (event.newValue === "pt-BR" || event.newValue === "en")
    ) {
      i18n.changeLanguage(event.newValue);
      document.documentElement.lang = event.newValue;
    }
  });
}

export default i18n;
