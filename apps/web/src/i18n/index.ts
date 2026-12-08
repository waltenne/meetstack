import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import ptBRCommon from "./locales/pt-BR/common.json" with { type: "json" };
import ptBRNavigation from "./locales/pt-BR/navigation.json" with { type: "json" };
import ptBRCatalog from "./locales/pt-BR/catalog.json" with { type: "json" };
import ptBRRaffle from "./locales/pt-BR/raffle.json" with { type: "json" };
import ptBRPresentations from "./locales/pt-BR/presentations.json" with { type: "json" };
import ptBRDocs from "./locales/pt-BR/docs.json" with { type: "json" };
import ptBRSettings from "./locales/pt-BR/settings.json" with { type: "json" };
import ptBRQuiz from "./locales/pt-BR/quiz.json" with { type: "json" };
import ptBRWordCloud from "./locales/pt-BR/wordCloud.json" with { type: "json" };
import ptBRMascotRacer from "./locales/pt-BR/mascotRacer.json" with { type: "json" };

import enCommon from "./locales/en/common.json" with { type: "json" };
import enNavigation from "./locales/en/navigation.json" with { type: "json" };
import enCatalog from "./locales/en/catalog.json" with { type: "json" };
import enRaffle from "./locales/en/raffle.json" with { type: "json" };
import enPresentations from "./locales/en/presentations.json" with { type: "json" };
import enDocs from "./locales/en/docs.json" with { type: "json" };
import enSettings from "./locales/en/settings.json" with { type: "json" };
import enQuiz from "./locales/en/quiz.json" with { type: "json" };
import enWordCloud from "./locales/en/wordCloud.json" with { type: "json" };
import enMascotRacer from "./locales/en/mascotRacer.json" with { type: "json" };

export const SUPPORTED_LANGUAGES = ["pt-BR", "en"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_OPTIONS: Array<{
  code: SupportedLanguage;
  label: string;
  shortLabel: string;
  flag: string;
  flagSrc: string;
}> = [
  {
    code: "pt-BR",
    label: "Português (Brasil)",
    shortLabel: "PT",
    flag: "🇧🇷",
    flagSrc: "/flags/br.svg",
  },
  {
    code: "en",
    label: "English",
    shortLabel: "EN",
    flag: "🇺🇸",
    flagSrc: "/flags/us.svg",
  },
];

const getStoredLanguage = (): SupportedLanguage => {
  if (typeof window !== "undefined") {
    try {
      const preferences = JSON.parse(
        localStorage.getItem("meetstack_user_prefs") ?? "{}",
      ) as { language?: unknown };
      if (preferences.language === "pt-BR" || preferences.language === "en") {
        return preferences.language;
      }
    } catch {
      // Fall through to the legacy key used only for one-time migration.
    }
    const legacy = localStorage.getItem("meetstack_language");
    if (legacy === "pt-BR" || legacy === "en") {
      return legacy;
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
    settings: ptBRSettings,
    quiz: ptBRQuiz,
    wordCloud: ptBRWordCloud,
    mascotRacer: ptBRMascotRacer,
  },
  en: {
    common: enCommon,
    navigation: enNavigation,
    catalog: enCatalog,
    raffle: enRaffle,
    presentations: enPresentations,
    docs: enDocs,
    settings: enSettings,
    quiz: enQuiz,
    wordCloud: enWordCloud,
    mascotRacer: enMascotRacer,
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: defaultLanguage,
  fallbackLng: "pt-BR",
  defaultNS: "common",
  ns: [
    "common",
    "navigation",
    "catalog",
    "raffle",
    "presentations",
    "docs",
    "settings",
    "quiz",
    "wordCloud",
    "mascotRacer",
  ],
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
    document.documentElement.lang = lang;
    window.dispatchEvent(
      new CustomEvent("meetstack:languagechange", { detail: { lang } }),
    );
  }
};

export default i18n;
