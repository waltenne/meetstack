import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Check, Globe } from "lucide-react";
import {
  LANGUAGE_OPTIONS,
  type SupportedLanguage,
  setLanguage,
} from "../i18n/index.js";

export function LanguageSelector() {
  const { i18n, t } = useTranslation("common");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentLang = (i18n.language || "pt-BR") as SupportedLanguage;
  const currentOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === currentLang) ??
    (LANGUAGE_OPTIONS[0] as (typeof LANGUAGE_OPTIONS)[number]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleSelect = (code: SupportedLanguage) => {
    setLanguage(code);
    setIsOpen(false);
  };

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t("language", "Idioma")}
        title={t("language", "Idioma")}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card text-xs font-medium text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <span className="text-base leading-none" role="img" aria-hidden="true">
          {currentOption.flag}
        </span>
        <span className="font-semibold text-xs hidden sm:inline">
          {currentOption.shortLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={t("language", "Idioma")}
          className="absolute right-0 mt-1.5 w-48 rounded-xl border border-border bg-card/95 backdrop-blur-md shadow-xl py-1 z-50 animate-in fade-in-0 zoom-in-95 duration-150"
        >
          <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground border-b border-border flex items-center gap-1.5">
            <Globe className="w-3 h-3 text-muted-foreground" />
            <span>{t("language", "Idioma")}</span>
          </div>

          <div className="p-1 space-y-0.5">
            {LANGUAGE_OPTIONS.map((opt) => {
              const isSelected = opt.code === currentLang;
              return (
                <button
                  key={opt.code}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(opt.code)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-xs rounded-lg transition-colors text-left ${
                    isSelected
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-foreground hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base leading-none">{opt.flag}</span>
                    <span>{opt.label}</span>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
