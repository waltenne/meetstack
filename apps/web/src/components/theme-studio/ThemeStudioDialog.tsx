import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { Check, Monitor, Moon, Palette, RotateCcw, Sun } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Switch,
  cn,
} from "@meetstack/ui";
import {
  InterfaceDensitySchema,
  MotionPreferenceSchema,
  UpdateUserPreferencesInputSchema,
  type AccentColor,
  type DensityPreference,
  type MotionPreference,
  type ThemeFamily,
  type ThemePreference,
  type UserPreferences,
} from "@meetstack/contracts";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { useWorkspaceSettings } from "../../context/WorkspaceSettingsContext.js";
import { useTheme } from "../../context/ThemeContext.js";
import {
  ACCENT_COLOR_LABELS,
  DEFAULT_ACCENT_COLOR,
} from "../../lib/accent-tokens.js";
import {
  THEME_FAMILIES,
  getThemeFamilyDefinition,
  resolveThemeVariant,
} from "../../lib/theme-registry.js";
import { AccentColorPicker } from "../settings/AccentColorPicker.js";
import { ThemePreview, type ThemePreviewView } from "./ThemePreview.js";
import { ThemeStudioInterfaceTab } from "./ThemeStudioInterfaceTab.js";
import { ThemeFamilyThumbnail } from "./ThemeFamilyThumbnail.js";

export type ThemeStudioTab = "themes" | "colors" | "interface";

interface AppearanceDraft {
  themeFamily: ThemeFamily | null;
  theme: ThemePreference | null;
  accentColor: AccentColor | null;
  density: DensityPreference;
  motion: MotionPreference;
  highContrast: boolean;
}

const DEFAULT_DRAFT: AppearanceDraft = {
  themeFamily: null,
  theme: null,
  accentColor: null,
  density: "comfortable",
  motion: "system",
  highContrast: false,
};

function createDraft(preferences: UserPreferences): AppearanceDraft {
  return {
    themeFamily: preferences.themeFamily ?? null,
    theme: preferences.theme ?? null,
    accentColor: preferences.accentColor ?? null,
    density: preferences.density,
    motion: preferences.motion,
    highContrast: preferences.highContrast,
  };
}

export interface ThemeStudioDialogProps {
  open: boolean;
  initialTab?: ThemeStudioTab;
  onOpenChange: (open: boolean) => void;
  onSaved?: (message: string) => void;
  /** Keeps the legacy quick-settings test hook visible inside the unified dialog. */
  legacyTestId?: string;
}

export function ThemeStudioDialog({
  open,
  initialTab = "themes",
  onOpenChange,
  onSaved,
  legacyTestId,
}: ThemeStudioDialogProps) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { preferences, updatePreferences, setAppearancePreview } =
    useUserPreferences();
  const { workspaceVisualDefaults, workspaceAccentColor } =
    useWorkspaceSettings();
  const { systemTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<ThemeStudioTab>(initialTab);
  const [draft, setDraft] = useState<AppearanceDraft>(() =>
    createDraft(preferences),
  );
  const [previewView, setPreviewView] = useState<ThemePreviewView>("workspace");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tabRefs = useRef<Record<ThemeStudioTab, HTMLButtonElement | null>>({
    themes: null,
    colors: null,
    interface: null,
  });
  const isPortuguese = i18n.resolvedLanguage?.startsWith("pt") ?? true;

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setDraft(createDraft(preferences));
    setError(null);
    setSaving(false);
    setPreviewView("workspace");
    // Reset only when opening or when the requested tab changes.
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setAppearancePreview({
      themeFamily: draft.themeFamily,
      theme: draft.theme,
      accentColor: draft.accentColor,
      density: draft.density,
      motion: draft.motion,
      highContrast: draft.highContrast,
    });
  }, [open, draft, setAppearancePreview]);

  useEffect(() => {
    if (!open) {
      setAppearancePreview(null);
    }
  }, [open, setAppearancePreview]);

  useEffect(
    () => () => {
      setAppearancePreview(null);
    },
    [setAppearancePreview],
  );

  const resolvedDraftFamily =
    draft.themeFamily ??
    workspaceVisualDefaults.defaultThemeFamily ??
    "original";
  const resolvedDraftMode =
    draft.theme ?? workspaceVisualDefaults.defaultAppearanceMode ?? "dark";
  const resolvedDraftAccent =
    draft.accentColor ??
    workspaceVisualDefaults.accentColor ??
    DEFAULT_ACCENT_COLOR;
  const previewVariant = resolveThemeVariant(resolvedDraftMode, systemTheme);

  const hasChanges = useMemo(
    () =>
      draft.themeFamily !== (preferences.themeFamily ?? null) ||
      draft.theme !== (preferences.theme ?? null) ||
      draft.accentColor !== (preferences.accentColor ?? null) ||
      draft.density !== preferences.density ||
      draft.motion !== preferences.motion ||
      draft.highContrast !== preferences.highContrast,
    [draft, preferences],
  );

  const updateDraft = (patch: Partial<AppearanceDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const closeWithoutSaving = () => {
    setAppearancePreview(null);
    onOpenChange(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      closeWithoutSaving();
      return;
    }
    onOpenChange(true);
  };

  const handleReset = () => {
    setDraft(DEFAULT_DRAFT);
    setError(null);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const patch = {
      themeFamily: draft.themeFamily,
      theme: draft.theme,
      accentColor: draft.accentColor,
      density: InterfaceDensitySchema.parse(draft.density),
      motion: MotionPreferenceSchema.parse(draft.motion),
      highContrast: draft.highContrast,
    };
    const validated = UpdateUserPreferencesInputSchema.safeParse(patch);
    if (!validated.success) {
      setSaving(false);
      setError(
        t(
          "settings:themeStudio.invalid",
          "As preferências selecionadas não são válidas.",
        ),
      );
      return;
    }
    const result = await updatePreferences(patch, { strict: true });
    setSaving(false);
    if (!result.ok) {
      setError(
        result.error ||
          t(
            "settings:themeStudio.saveError",
            "Não foi possível salvar a aparência. Tente novamente.",
          ),
      );
      return;
    }
    setAppearancePreview(null);
    const message = t("settings:themeStudio.saved", "Aparência atualizada.");
    onSaved?.(message);
    onOpenChange(false);
  };

  const tabs: Array<{
    id: ThemeStudioTab;
    label: string;
  }> = [
    { id: "themes", label: t("settings:themeStudio.tabs.themes", "Temas") },
    { id: "colors", label: t("settings:themeStudio.tabs.colors", "Cores") },
    {
      id: "interface",
      label: t("settings:themeStudio.tabs.interface", "Interface"),
    },
  ];

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex]!;
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  const modeOptions: Array<{
    value: ThemePreference;
    label: string;
    description: string;
    icon: typeof Sun;
  }> = [
    {
      value: "light",
      label: t("settings:appearance.themes.light", "Claro"),
      description: t(
        "settings:themeStudio.modes.lightDesc",
        "Superfícies claras e leitura diurna.",
      ),
      icon: Sun,
    },
    {
      value: "dark",
      label: t("settings:appearance.themes.dark", "Escuro"),
      description: t(
        "settings:themeStudio.modes.darkDesc",
        "Superfícies escuras para baixa luz.",
      ),
      icon: Moon,
    },
    {
      value: "system",
      label: t("settings:appearance.themes.system", "Sistema"),
      description: t(
        "settings:themeStudio.modes.systemDesc",
        "Acompanha o tema do sistema operacional.",
      ),
      icon: Monitor,
    },
  ];

  const densityOptions: Array<{
    value: DensityPreference;
    label: string;
    description: string;
  }> = [
    {
      value: "compact",
      label: t("settings:appearance.densities.compact", "Compacta"),
      description: t(
        "settings:themeStudio.density.compactDesc",
        "Tabelas densas e menos espaçamento para produtividade.",
      ),
    },
    {
      value: "comfortable",
      label: t("settings:appearance.densities.comfortable", "Confortável"),
      description: t(
        "settings:themeStudio.density.comfortableDesc",
        "Equilíbrio padrão entre espaço e legibilidade.",
      ),
    },
    {
      value: "spacious",
      label: t("settings:appearance.densities.spacious", "Espaçosa"),
      description: t(
        "settings:themeStudio.density.spaciousDesc",
        "Mais espaço para formulários e navegação.",
      ),
    },
  ];

  const motionOptions: Array<{
    value: MotionPreference;
    label: string;
  }> = [
    {
      value: "system",
      label: t("settings:appearance.motions.system", "Seguir sistema"),
    },
    {
      value: "enabled",
      label: t("settings:appearance.motions.enabled", "Habilitadas"),
    },
    {
      value: "reduced",
      label: t("settings:appearance.motions.reduced", "Movimento reduzido"),
    },
  ];

  const workspaceModeLabel = t(
    `settings:themeStudio.modeLabels.${workspaceVisualDefaults.defaultAppearanceMode}`,
    modeOptions.find(
      (option) =>
        option.value === workspaceVisualDefaults.defaultAppearanceMode,
    )?.label ?? "Escuro",
  );
  const workspaceFamilyDefinition = getThemeFamilyDefinition(
    workspaceVisualDefaults.defaultThemeFamily,
  );
  const workspaceFamilyLabel = isPortuguese
    ? workspaceFamilyDefinition.name["pt-BR"]
    : workspaceFamilyDefinition.name.en;
  const currentFamilyDefinition = getThemeFamilyDefinition(resolvedDraftFamily);
  const currentFamilyLabel = isPortuguese
    ? currentFamilyDefinition.name["pt-BR"]
    : currentFamilyDefinition.name.en;

  const activeAccentLabel = ACCENT_COLOR_LABELS[resolvedDraftAccent]
    ? t(
        `settings:accent.colors.${ACCENT_COLOR_LABELS[resolvedDraftAccent].key}`,
        isPortuguese
          ? ACCENT_COLOR_LABELS[resolvedDraftAccent].pt
          : ACCENT_COLOR_LABELS[resolvedDraftAccent].en,
      )
    : resolvedDraftAccent;

  const previewBlock = (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">
          {t("settings:themeStudio.preview.title", "Pré-visualização")}
        </p>
        <div
          className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5"
          role="group"
          aria-label={t(
            "settings:themeStudio.preview.viewLabel",
            "Contexto da pré-visualização",
          )}
        >
          {(
            [
              [
                "workspace",
                t("settings:themeStudio.preview.views.workspace", "Workspace"),
              ],
              [
                "admin",
                t("settings:themeStudio.preview.views.admin", "Admin Center"),
              ],
              [
                "docs",
                t("settings:themeStudio.preview.views.docs", "Documentação"),
              ],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={previewView === value}
              data-testid={`theme-preview-view-${value}`}
              onClick={() => setPreviewView(value)}
              className={cn(
                "rounded px-2 py-1 text-[10px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                previewView === value
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ThemePreview
        family={resolvedDraftFamily}
        variant={previewVariant}
        accentColor={resolvedDraftAccent}
        density={draft.density}
        highContrast={draft.highContrast}
        view={previewView}
      />
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span
          className="rounded-md border border-border bg-muted/40 px-2 py-0.5 font-medium text-foreground"
          data-testid="theme-preview-summary-family"
        >
          {currentFamilyLabel}
        </span>
        <span>
          {previewVariant === "dark"
            ? t("settings:appearance.themes.dark", "Escuro")
            : t("settings:appearance.themes.light", "Claro")}
        </span>
        <span aria-hidden="true">·</span>
        <span>{activeAccentLabel}</span>
        <span aria-hidden="true">·</span>
        <span>
          {densityOptions.find((option) => option.value === draft.density)
            ?.label ?? draft.density}
        </span>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid="theme-studio-dialog"
        data-active-tab={activeTab}
        closeLabel={t("common:close", "Fechar")}
        closeTestId="theme-studio-close"
        className="flex h-[min(88dvh,760px)] w-[calc(100%-1.5rem)] max-w-[840px] flex-col gap-0 overflow-hidden rounded-xl p-0 max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none"
      >
        <div
          data-testid={legacyTestId ?? "theme-studio-body"}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-12 text-left">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Palette className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-base">
                  {t("settings:themeStudio.title", "Aparência")}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs">
                  {t(
                    "settings:themeStudio.description",
                    "Personalize família visual, modo, cor de destaque e densidade da sua interface.",
                  )}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div
            role="tablist"
            aria-label={t(
              "settings:themeStudio.tabsLabel",
              "Seções de aparência",
            )}
            className="flex shrink-0 items-center gap-1 border-b border-border px-5 pt-2"
          >
            {tabs.map((tab, index) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(element) => {
                    tabRefs.current[tab.id] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`theme-studio-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`theme-studio-panel-${tab.id}`}
                  data-testid={`theme-studio-tab-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={cn(
                    "relative rounded-t-md px-3 py-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "text-foreground after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_350px]">
              <div
                id={`theme-studio-panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`theme-studio-tab-${activeTab}`}
                className="min-w-0 space-y-5"
              >
                {activeTab === "themes" && (
                  <>
                    <section className="space-y-2">
                      <div>
                        <h3 className="text-xs font-semibold text-foreground">
                          {t(
                            "settings:themeStudio.modes.title",
                            "Modo de aparência",
                          )}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t(
                            "settings:themeStudio.modes.description",
                            "Claro, escuro ou seguindo o sistema operacional.",
                          )}
                        </p>
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t(
                          "settings:themeStudio.modes.title",
                          "Modo de aparência",
                        )}
                        className="grid grid-cols-1 gap-2 min-[430px]:grid-cols-3"
                      >
                        {modeOptions.map((option) => {
                          const Icon = option.icon;
                          const selected = resolvedDraftMode === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              data-testid={`theme-mode-${option.value}`}
                              onClick={() =>
                                updateDraft({ theme: option.value })
                              }
                              className={cn(
                                "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                                selected
                                  ? "border-primary bg-selected/60"
                                  : "border-border bg-card hover:bg-accent/50",
                              )}
                            >
                              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center justify-between gap-1 text-xs font-semibold text-foreground">
                                  {option.label}
                                  {selected && (
                                    <Check
                                      className="h-3.5 w-3.5 text-primary"
                                      aria-hidden="true"
                                    />
                                  )}
                                </span>
                                <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                                  {option.description}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        {draft.theme === null ? (
                          <span data-testid="theme-mode-inheritance-status">
                            {t(
                              "settings:themeStudio.inherit.usingWorkspaceMode",
                              "Usando padrão do workspace: {{mode}}",
                              { mode: workspaceModeLabel },
                            )}
                          </span>
                        ) : (
                          <>
                            <span>
                              {t(
                                "settings:themeStudio.inherit.overrideMode",
                                "Preferência pessoal ativa",
                              )}
                            </span>
                            <button
                              type="button"
                              data-testid="theme-mode-inherit"
                              onClick={() => updateDraft({ theme: null })}
                              className="rounded text-link underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {t(
                                "settings:themeStudio.inherit.useWorkspaceMode",
                                "Herdar padrão do workspace ({{mode}})",
                                { mode: workspaceModeLabel },
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </section>

                    <section className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-semibold text-foreground">
                            {t(
                              "settings:themeStudio.families.title",
                              "Família visual",
                            )}
                          </h3>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {t(
                              "settings:themeStudio.families.description",
                              "Superfícies, bordas e contraste. A cor de destaque é independente.",
                            )}
                          </p>
                        </div>
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t(
                          "settings:themeStudio.families.title",
                          "Família visual",
                        )}
                        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                      >
                        {THEME_FAMILIES.map((familyDefinition) => {
                          const familyId = familyDefinition.id;
                          const selected = resolvedDraftFamily === familyId;
                          const name = isPortuguese
                            ? familyDefinition.name["pt-BR"]
                            : familyDefinition.name.en;
                          const description = isPortuguese
                            ? familyDefinition.description["pt-BR"]
                            : familyDefinition.description.en;
                          return (
                            <button
                              key={familyId}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              aria-label={`${name} — ${description}`}
                              title={description}
                              data-testid={`theme-family-${familyId}`}
                              onClick={() =>
                                updateDraft({ themeFamily: familyId })
                              }
                              className={cn(
                                "group rounded-xl border p-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                                selected
                                  ? "border-primary bg-selected/50"
                                  : "border-border bg-card hover:bg-accent/40",
                              )}
                            >
                              <ThemeFamilyThumbnail
                                family={familyId}
                                variant={previewVariant}
                                accentColor={resolvedDraftAccent}
                              />
                              <div className="mt-2 flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="min-w-0 text-xs font-semibold leading-tight text-foreground">
                                      {name}
                                    </span>
                                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
                                      {isPortuguese
                                        ? familyDefinition.preview.mood["pt-BR"]
                                        : familyDefinition.preview.mood.en}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-muted-foreground">
                                    {description}
                                  </p>
                                </div>
                                <span
                                  className={cn(
                                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                    selected
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-card text-transparent",
                                  )}
                                  aria-hidden="true"
                                >
                                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        {draft.themeFamily === null ? (
                          <span data-testid="theme-family-inheritance-status">
                            {t(
                              "settings:themeStudio.inherit.usingWorkspaceFamily",
                              "Usando padrão do workspace: {{family}}",
                              { family: workspaceFamilyLabel },
                            )}
                          </span>
                        ) : (
                          <>
                            <span>
                              {t(
                                "settings:themeStudio.inherit.overrideFamily",
                                "Família pessoal ativa",
                              )}
                            </span>
                            <button
                              type="button"
                              data-testid="theme-family-inherit"
                              onClick={() => updateDraft({ themeFamily: null })}
                              className="rounded text-link underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {t(
                                "settings:themeStudio.inherit.useWorkspaceFamily",
                                "Herdar padrão do workspace ({{family}})",
                                { family: workspaceFamilyLabel },
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </section>
                  </>
                )}

                {activeTab === "colors" && (
                  <section className="space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold text-foreground">
                        {t(
                          "settings:themeStudio.colors.title",
                          "Cor de destaque",
                        )}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {t(
                          "settings:themeStudio.colors.description",
                          "Ações primárias, links, seleção e foco. As cores semânticas permanecem independentes.",
                        )}
                      </p>
                    </div>
                    <AccentColorPicker
                      value={resolvedDraftAccent}
                      language={preferences.language}
                      inherited={draft.accentColor === null}
                      inheritedColor={workspaceAccentColor}
                      onInherit={() => updateDraft({ accentColor: null })}
                      onChange={(accentColor) => updateDraft({ accentColor })}
                      showPreview={false}
                      showHeader
                    />
                    <div className="rounded-lg border border-border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
                      <p className="font-medium text-foreground">
                        {t(
                          "settings:themeStudio.colors.scopeTitle",
                          "Escopo e precedência",
                        )}
                      </p>
                      <p className="mt-1">
                        {t(
                          "settings:themeStudio.colors.scopeDescription",
                          "Sua escolha pessoal tem precedência sobre o padrão do workspace. Sem escolha pessoal, a cor institucional é herdada.",
                        )}
                      </p>
                      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                        <dt>
                          {t(
                            "settings:themeStudio.colors.workspaceColor",
                            "Workspace",
                          )}
                        </dt>
                        <dd className="font-mono text-foreground">
                          {workspaceAccentColor}
                        </dd>
                        <dt>
                          {t(
                            "settings:themeStudio.colors.personalColor",
                            "Pessoal",
                          )}
                        </dt>
                        <dd className="font-mono text-foreground">
                          {draft.accentColor ??
                            t(
                              "settings:themeStudio.inherit.inherited",
                              "herdando",
                            )}
                        </dd>
                      </dl>
                    </div>
                  </section>
                )}

                {activeTab === "interface" && (
                  <ThemeStudioInterfaceTab
                    draft={draft}
                    updateDraft={updateDraft}
                    densityOptions={densityOptions}
                    motionOptions={motionOptions}
                  />
                )}
              </div>

              <aside className="min-w-0 lg:sticky lg:top-0 lg:self-start">
                {previewBlock}
              </aside>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              data-testid="theme-studio-error"
              className="mx-5 mb-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3 sm:space-x-0">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={handleReset}
                data-testid="theme-studio-reset"
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {t("settings:accent.restoreDefault", "Restaurar padrão")}
              </Button>
              {hasChanges && (
                <span
                  className="hidden text-[11px] text-muted-foreground sm:inline"
                  data-testid="theme-studio-pending"
                >
                  {t("settings:themeStudio.pending", "Alterações pendentes")}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={closeWithoutSaving}
                data-testid="theme-studio-cancel"
              >
                {t("common:cancel", "Cancelar")}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving || !hasChanges}
                onClick={() => void handleSave()}
                data-testid="theme-studio-apply"
              >
                {saving
                  ? t("settings:saveStatus.saving", "Salvando...")
                  : t("settings:themeStudio.apply", "Aplicar alterações")}
              </Button>
            </div>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
