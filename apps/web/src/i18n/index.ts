import i18n, { type BackendModule } from "i18next";
import { initReactI18next } from "react-i18next";
import {
  SUPPORTED_LANGUAGE_VALUES,
  type SupportedLanguage,
} from "@meetstack/contracts";

export const SUPPORTED_LANGUAGES = SUPPORTED_LANGUAGE_VALUES;
export type { SupportedLanguage };

export const SHELL_NAMESPACES = ["common", "navigation"] as const;
export const ALL_NAMESPACES = [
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
  "events",
] as const;

export type I18nNamespace = (typeof ALL_NAMESPACES)[number];

type LocaleModuleLoader = () => Promise<{ default: Record<string, unknown> }>;

const localeLoaders = import.meta.glob<{ default: Record<string, unknown> }>(
  "./locales/*/*.json",
) as Record<string, LocaleModuleLoader>;

export const loadedLocaleBundles = new Set<string>();

function createLocalFirstBackend(): BackendModule {
  return {
    type: "backend",
    init() {
      // Local-First backend: no external network configuration needed.
    },
    read(language, namespace, callback) {
      const key = `./locales/${language}/${namespace}.json`;
      const loader = localeLoaders[key];
      if (!loader) {
        callback(new Error(`Missing locale bundle: ${key}`), false);
        return;
      }
      loader()
        .then((mod) => {
          loadedLocaleBundles.add(`${language}:${namespace}`);
          callback(null, mod.default ?? mod);
        })
        .catch((err: unknown) => {
          callback(err instanceof Error ? err : new Error(String(err)), false);
        });
    },
  };
}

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
  {
    code: "es",
    label: "Español",
    shortLabel: "ES",
    flag: "🇪🇸",
    flagSrc: "/flags/es.svg",
  },
];

export const isSupportedLanguage = (
  value: unknown,
): value is SupportedLanguage =>
  SUPPORTED_LANGUAGES.includes(value as SupportedLanguage);

const getStoredLanguage = (): SupportedLanguage => {
  if (typeof window !== "undefined") {
    try {
      const preferences = JSON.parse(
        localStorage.getItem("meetstack_user_prefs") ?? "{}",
      ) as { language?: unknown };
      if (isSupportedLanguage(preferences.language)) {
        return preferences.language;
      }
    } catch {
      // Fall through to the legacy key used only for one-time migration.
    }
    const legacy = localStorage.getItem("meetstack_language");
    if (isSupportedLanguage(legacy)) {
      return legacy;
    }
  }
  return "pt-BR";
};

export const defaultLanguage: SupportedLanguage = getStoredLanguage();

export const i18nReady = i18n
  .use(createLocalFirstBackend())
  .use(initReactI18next)
  .init({
    lng: defaultLanguage,
    fallbackLng: "pt-BR",
    defaultNS: "common",
    ns: [...SHELL_NAMESPACES],
    supportedLngs: [...SUPPORTED_LANGUAGES],
    partialBundledLanguages: true,
    react: {
      useSuspense: false,
    },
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
