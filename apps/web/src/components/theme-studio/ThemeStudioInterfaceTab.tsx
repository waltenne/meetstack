import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import { Switch, cn } from "@meetstack/ui";
import type { DensityPreference, MotionPreference } from "@meetstack/contracts";

export interface ThemeStudioInterfaceOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
}

export interface ThemeStudioInterfaceTabProps {
  draft: {
    density: DensityPreference;
    motion: MotionPreference;
    highContrast: boolean;
  };
  updateDraft: (patch: Partial<ThemeStudioInterfaceTabProps["draft"]>) => void;
  densityOptions: ThemeStudioInterfaceOption<DensityPreference>[];
  motionOptions: ThemeStudioInterfaceOption<MotionPreference>[];
}

export function ThemeStudioInterfaceTab({
  draft,
  updateDraft,
  densityOptions,
  motionOptions,
}: ThemeStudioInterfaceTabProps) {
  const { t } = useTranslation("settings");
  return (
                  <>
                    <section className="space-y-2">
                      <div>
                        <h3 className="text-xs font-semibold text-foreground">
                          {t(
                            "settings:themeStudio.density.title",
                            "Densidade da interface",
                          )}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t(
                            "settings:themeStudio.density.description",
                            "Ajusta tabelas, formulários e navegação sem alterar os mínimos de toque.",
                          )}
                        </p>
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t(
                          "settings:themeStudio.density.title",
                          "Densidade da interface",
                        )}
                        className="space-y-2"
                      >
                        {densityOptions.map((option) => {
                          const selected = draft.density === option.value;
                          const rows =
                            option.value === "compact"
                              ? 4
                              : option.value === "comfortable"
                                ? 3
                                : 2;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              data-testid={`density-option-${option.value}`}
                              onClick={() =>
                                updateDraft({ density: option.value })
                              }
                              className={cn(
                                "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                                selected
                                  ? "border-primary bg-selected/60"
                                  : "border-border bg-card hover:bg-accent/50",
                              )}
                            >
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-foreground">
                                  {option.label}
                                </span>
                                <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                                  {option.description}
                                </span>
                              </span>
                              <span className="flex shrink-0 flex-col gap-1 rounded border border-border bg-background p-1.5">
                                {Array.from({ length: rows }).map(
                                  (_, index) => (
                                    <span
                                      key={index}
                                      className="block h-1 w-12 rounded bg-muted-foreground/30"
                                    />
                                  ),
                                )}
                              </span>
                              <span
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                  selected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-card text-transparent",
                                )}
                                aria-hidden="true"
                              >
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    <section className="space-y-2">
                      <div>
                        <h3 className="text-xs font-semibold text-foreground">
                          {t(
                            "settings:accessibility.motionPreference",
                            "Preferência de movimento",
                          )}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t(
                            "settings:accessibility.reducedMotionDesc",
                            "Minimiza animações e transições.",
                          )}
                        </p>
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t(
                          "settings:accessibility.motionPreference",
                          "Preferência de movimento",
                        )}
                        className="flex flex-wrap gap-1.5"
                      >
                        {motionOptions.map((option) => {
                          const selected = draft.motion === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              data-testid={`theme-studio-motion-${option.value}`}
                              onClick={() =>
                                updateDraft({ motion: option.value })
                              }
                              className={cn(
                                "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                                selected
                                  ? "border-primary bg-selected/60 text-foreground"
                                  : "border-border bg-card text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                              )}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    <section className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
                      <div className="min-w-0">
                        <label
                          htmlFor="theme-studio-high-contrast"
                          className="block text-xs font-semibold text-foreground"
                        >
                          {t(
                            "settings:accessibility.highContrast",
                            "Contraste elevado",
                          )}
                        </label>
                        <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                          {t(
                            "settings:accessibility.highContrastDesc",
                            "Reforça bordas e divisores para maior legibilidade.",
                          )}
                        </p>
                      </div>
                      <Switch
                        id="theme-studio-high-contrast"
                        checked={draft.highContrast}
                        onCheckedChange={(checked) =>
                          updateDraft({ highContrast: checked })
                        }
                        data-testid="theme-studio-high-contrast"
                        aria-label={t(
                          "settings:accessibility.highContrast",
                          "Contraste elevado",
                        )}
                      />
                    </section>
                  </>
  );
}
