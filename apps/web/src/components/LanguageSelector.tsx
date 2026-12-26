import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Check, Globe } from "lucide-react";
import { Button } from "@meetstack/ui";
import {
  LANGUAGE_OPTIONS,
  setLanguage,
  type SupportedLanguage,
} from "../i18n/index.js";
import { useUserPreferences } from "../context/UserPreferencesContext.js";

interface LanguageSelectorProps {
  variant?: "compact" | "full";
  value?: SupportedLanguage;
  onChange?: (language: SupportedLanguage) => void;
  testIdPrefix?: string;
  disabled?: boolean;
}

export function LanguageSelector({
  variant = "compact",
  value,
  onChange,
  testIdPrefix = "lang-option",
  disabled = false,
}: LanguageSelectorProps = {}) {
  const { i18n, t } = useTranslation("common");
  const { preferences, updatePreferences, scoped } = useUserPreferences();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const currentLang = (value ||
    preferences.language ||
    i18n.language ||
    "pt-BR") as SupportedLanguage;
  const currentOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === currentLang) ??
    (LANGUAGE_OPTIONS[0] as (typeof LANGUAGE_OPTIONS)[number]);

  useEffect(() => {
    if (!isOpen) return;
    const selectedIndex = Math.max(
      0,
      LANGUAGE_OPTIONS.findIndex((option) => option.code === currentLang),
    );
    setActiveIndex(selectedIndex);
    requestAnimationFrame(() => optionRefs.current[selectedIndex]?.focus());
  }, [currentLang, isOpen]);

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

  const handleSelect = async (code: SupportedLanguage) => {
    if (!scoped) {
      await setLanguage(code);
    }
    if (onChange) {
      onChange(code);
    } else {
      await updatePreferences({ language: code });
    }
    if (!scoped) {
      localStorage.setItem("meetstack_language", code);
    }
    setIsOpen(false);
  };

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        disabled={disabled}
        aria-label={`${t("language", "Idioma")}: ${variant === "full" ? currentOption.label : currentOption.shortLabel}`}
        title={t("language", "Idioma")}
        data-testid={`${testIdPrefix}-trigger`}
        className="h-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card text-xs font-medium text-foreground hover:bg-accent hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-0"
      >
        <img
          src={currentOption.flagSrc}
          alt=""
          aria-hidden="true"
          className="w-5 h-3.5 rounded-[2px] object-cover ring-1 ring-black/10"
        />
        <span className="font-semibold text-xs">
          {variant === "full" ? currentOption.label : currentOption.shortLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </Button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={`${t("language", "Idioma")}: ${variant === "full" ? currentOption.label : currentOption.shortLabel}`}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const delta = event.key === "ArrowDown" ? 1 : -1;
              const next =
                (activeIndex + delta + LANGUAGE_OPTIONS.length) %
                LANGUAGE_OPTIONS.length;
              setActiveIndex(next);
              optionRefs.current[next]?.focus();
            } else if (event.key === "Home" || event.key === "End") {
              event.preventDefault();
              const next =
                event.key === "Home" ? 0 : LANGUAGE_OPTIONS.length - 1;
              setActiveIndex(next);
              optionRefs.current[next]?.focus();
            }
          }}
          className="absolute right-0 mt-1.5 w-48 rounded-xl border border-border bg-card/95 backdrop-blur-md shadow-xl py-1 z-50 animate-in fade-in-0 zoom-in-95 duration-150"
        >
          <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground border-b border-border flex items-center gap-1.5">
            <Globe className="w-3 h-3 text-muted-foreground" />
            <span>{t("language", "Idioma")}</span>
          </div>

          <div className="p-1 space-y-0.5">
            {LANGUAGE_OPTIONS.map((opt, index) => {
              const isSelected = opt.code === currentLang;
              return (
                <button
                  key={opt.code}
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={index === activeIndex ? 0 : -1}
                  data-testid={`${testIdPrefix}-${opt.code}`}
                  onClick={() => void handleSelect(opt.code)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-xs rounded-lg transition-colors text-left ${
                    isSelected
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-foreground hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <img
                      src={opt.flagSrc}
                      alt=""
                      aria-hidden="true"
                      className="w-6 h-4 rounded-[2px] object-cover ring-1 ring-black/10"
                    />
                    <span>{opt.label}</span>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {opt.shortLabel}
                    </span>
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
