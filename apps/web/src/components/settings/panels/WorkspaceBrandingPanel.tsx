import { useEffect, useState } from "react";
import { ADMIN_HEADERS, readSettingsTab, pushSettingsTab } from "./shared.js";
import { useTranslation } from "react-i18next";
import {
  Check,
  Layers,
  Palette,
} from "lucide-react";
import {
  Button,
  Card,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
  studioFetch,
} from "@meetstack/ui";
import type {
  AccentColor,
  ThemeFamily,
  ThemePreference,
  WorkspaceSettings,
} from "@meetstack/contracts";
import {
  SettingsSection,
} from "../SettingsPrimitives.js";
import { AccentColorPicker } from "../AccentColorPicker.js";
import { ThemePreview } from "../../theme-studio/ThemePreview.js";
import { ThemeFamilyThumbnail } from "../../theme-studio/ThemeFamilyThumbnail.js";
import {
  THEME_FAMILIES,
  getThemeFamilyDefinition,
  resolveThemeVariant,
} from "../../../lib/theme-registry.js";
import { useUserPreferences } from "../../../context/UserPreferencesContext.js";
import { useTheme } from "../../../context/ThemeContext.js";
import { useWorkspaceSettings } from "../../../context/WorkspaceSettingsContext.js";


export function WorkspaceBrandingPanel() {
  const { t, i18n } = useTranslation("settings");
  const { preferences } = useUserPreferences();
  const { systemTheme } = useTheme();
  const { settings, loading, setPreviewAccentColor, commitSettings } =
    useWorkspaceSettings();
  const brandingTabs = ["palette", "precedence"] as const;
  type BrandingTab = (typeof brandingTabs)[number];
  const [activeTab, setActiveTab] = useState<BrandingTab>(() =>
    readSettingsTab(brandingTabs, "palette"),
  );
  const [accentColor, setAccentColor] = useState<AccentColor>("#356c58");
  const [defaultThemeFamily, setDefaultThemeFamily] =
    useState<ThemeFamily>("original");
  const [defaultAppearanceMode, setDefaultAppearanceMode] =
    useState<ThemePreference>("dark");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const isPortuguese = i18n.resolvedLanguage?.startsWith("pt") ?? true;

  useEffect(() => {
    if (!settings) return;
    setAccentColor(settings.accentColor as AccentColor);
    setDefaultThemeFamily(settings.defaultThemeFamily ?? "original");
    setDefaultAppearanceMode(settings.defaultAppearanceMode ?? "dark");
  }, [settings]);
  useEffect(() => {
    const handlePopState = () =>
      setActiveTab(readSettingsTab(brandingTabs, "palette"));
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);
  useEffect(() => () => setPreviewAccentColor(null), [setPreviewAccentColor]);

  const isDirty = Boolean(
    settings &&
    (accentColor.toLowerCase() !== settings.accentColor.toLowerCase() ||
      defaultThemeFamily !== (settings.defaultThemeFamily ?? "original") ||
      defaultAppearanceMode !== (settings.defaultAppearanceMode ?? "dark")),
  );

  const familyName = (id: ThemeFamily) => {
    const definition = getThemeFamilyDefinition(id);
    return isPortuguese ? definition.name["pt-BR"] : definition.name.en;
  };

  const previewVariant = resolveThemeVariant(
    defaultAppearanceMode,
    systemTheme,
  );

  const save = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const response = await studioFetch("/api/settings/workspace", {
        method: "PATCH",
        headers: ADMIN_HEADERS,
        body: JSON.stringify({
          accentColor,
          defaultThemeFamily,
          defaultAppearanceMode,
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      commitSettings((await response.json()) as WorkspaceSettings);
      setPreviewAccentColor(null);
      setStatus(t("settings:workspace.saved", "Identidade visual salva."));
    } catch {
      setStatus(
        t("settings:workspace.saveError", "Falha ao salvar alterações."),
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading && !settings)
    return (
      <div className="py-10 text-center text-xs text-muted-foreground">
        {t("settings:loading", "Carregando configurações...")}
      </div>
    );

  return (
    <div className="space-y-3" data-testid="settings-workspace-branding-panel">
      <SettingsSection
        title={t("settings:workspace.identityTitle", "Identidade visual")}
        description={t(
          "settings:workspace.identityDesc",
          "Defina os padrões visuais compartilhados e deixe claro como as preferências são priorizadas.",
        )}
        scope="WORKSPACE"
      >
        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            if (!brandingTabs.includes(value as BrandingTab)) return;
            setActiveTab(value as BrandingTab);
            pushSettingsTab(value);
          }}
          className="space-y-3"
        >
          <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg border border-border bg-muted/50 p-1">
            <TabsTrigger
              value="palette"
              data-testid="branding-tab-palette"
              className="shrink-0 gap-1.5 text-xs"
            >
              <Palette className="h-3.5 w-3.5" />
              {t("settings:workspace.brandingTabs.palette", "Padrões visuais")}
            </TabsTrigger>
            <TabsTrigger
              value="precedence"
              data-testid="branding-tab-precedence"
              className="shrink-0 gap-1.5 text-xs"
            >
              <Layers className="h-3.5 w-3.5" />
              {t(
                "settings:workspace.brandingTabs.precedence",
                "Precedência de cores",
              )}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="palette" className="mt-0 space-y-4 p-4">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-foreground">
                    {t(
                      "settings:themeStudio.families.title",
                      "Família visual padrão",
                    )}
                  </h3>
                  <div
                    role="radiogroup"
                    aria-label={t(
                      "settings:themeStudio.families.title",
                      "Família visual padrão",
                    )}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                  >
                    {THEME_FAMILIES.map((definition) => {
                      const selected = defaultThemeFamily === definition.id;
                      return (
                        <button
                          key={definition.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          data-testid={`workspace-theme-family-${definition.id}`}
                          onClick={() => setDefaultThemeFamily(definition.id)}
                          className={cn(
                            "rounded-lg border p-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            selected
                              ? "border-primary bg-selected/50"
                              : "border-border bg-card hover:bg-accent/40",
                          )}
                        >
                          <ThemeFamilyThumbnail
                            family={definition.id}
                            variant={previewVariant}
                            accentColor={accentColor}
                          />
                          <div className="mt-1.5 flex items-center justify-between gap-1">
                            <span className="truncate text-[11px] font-semibold">
                              {familyName(definition.id)}
                            </span>
                            {selected && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-foreground">
                    {t("settings:themeStudio.modes.title", "Modo padrão")}
                  </h3>
                  <div
                    role="radiogroup"
                    aria-label={t(
                      "settings:themeStudio.modes.title",
                      "Modo padrão",
                    )}
                    className="flex flex-wrap gap-1.5"
                  >
                    {(
                      [
                        [
                          "light",
                          t("settings:appearance.themes.light", "Claro"),
                        ],
                        [
                          "dark",
                          t("settings:appearance.themes.dark", "Escuro"),
                        ],
                        [
                          "system",
                          t("settings:appearance.themes.system", "Sistema"),
                        ],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={defaultAppearanceMode === value}
                        data-testid={`workspace-theme-mode-${value}`}
                        onClick={() => setDefaultAppearanceMode(value)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          defaultAppearanceMode === value
                            ? "border-primary bg-selected/60 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-foreground">
                    {t(
                      "settings:workspace.institutionalColor",
                      "Cor institucional",
                    )}
                  </h3>
                  <AccentColorPicker
                    value={accentColor}
                    language={preferences.language}
                    showPreview={false}
                    showHeader={false}
                    onChange={(color) => {
                      setAccentColor(color);
                    }}
                  />
                </div>
              </div>
              <div className="min-w-0 space-y-2">
                <h3 className="text-xs font-semibold text-foreground">
                  {t(
                    "settings:workspace.previewScope",
                    "Prévia do padrão compartilhado",
                  )}
                </h3>
                <ThemePreview
                  family={defaultThemeFamily}
                  variant={previewVariant}
                  accentColor={accentColor}
                  density="comfortable"
                  view="admin"
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {t(
                    "settings:workspace.defaultScopeNotice",
                    "Aplica-se a quem não definiu preferências pessoais. Preferências pessoais explícitas permanecem intactas.",
                  )}
                </p>
              </div>
            </div>
          </TabsContent>
          <TabsContent value="precedence" className="mt-0 space-y-3 p-4">
            <Card className="border border-border bg-card p-4">
              <h3 className="text-sm font-semibold">
                {t(
                  "settings:workspace.colorPrecedenceTitle",
                  "Precedência de cores",
                )}
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                <ColorPrecedenceRow
                  label={t(
                    "settings:workspace.systemDefault",
                    "Padrão do sistema",
                  )}
                  color="#356c58"
                />
                <ColorPrecedenceRow
                  label={t(
                    "settings:workspace.institutionalColor",
                    "Cor institucional do workspace",
                  )}
                  color={accentColor}
                  highlighted
                />
                <ColorPrecedenceRow
                  label={t(
                    "settings:workspace.personalAccent",
                    "Acento pessoal",
                  )}
                  color={preferences.accentColor ?? accentColor}
                  value={
                    preferences.accentColor ??
                    t(
                      "settings:workspace.inheritsWorkspace",
                      "herda do workspace",
                    )
                  }
                />
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">
                {t(
                  "settings:workspace.colorPrecedenceDesc",
                  "O acento pessoal tem precedência para a sua conta; sem acento pessoal, o workspace usa a cor institucional e, por fim, o padrão do sistema.",
                )}
              </p>
              <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3">
                <div className="rounded-md border border-border/70 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {t("settings:themeStudio.families.title", "Família padrão")}
                  </div>
                  <div className="mt-1 font-medium">
                    {familyName(settings?.defaultThemeFamily ?? "original")}
                  </div>
                </div>
                <div className="rounded-md border border-border/70 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {t("settings:themeStudio.modes.title", "Modo padrão")}
                  </div>
                  <div className="mt-1 font-medium">
                    {settings?.defaultAppearanceMode ?? "dark"}
                  </div>
                </div>
                <div className="rounded-md border border-border/70 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {t(
                      "settings:workspace.personalOverrides",
                      "Overrides pessoais",
                    )}
                  </div>
                  <div className="mt-1 font-medium">
                    {preferences.themeFamily ||
                    preferences.theme ||
                    preferences.accentColor
                      ? t("settings:active", "Ativo")
                      : t(
                          "settings:workspace.inheritsWorkspace",
                          "herda do workspace",
                        )}
                  </div>
                </div>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </SettingsSection>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {isDirty
            ? t("settings:workspace.pendingChanges", "Alterações pendentes")
            : (status ?? "")}
        </span>
        <Button
          size="sm"
          disabled={!isDirty || saving}
          onClick={() => void save()}
          data-testid="workspace-branding-save-btn"
          className="text-xs"
        >
          {saving
            ? t("settings:saveStatus.saving", "Salvando...")
            : t("settings:workspace.save", "Salvar alterações")}
        </Button>
      </div>
    </div>
  );
}

function ColorPrecedenceRow({
  label,
  color,
  value = color,
  highlighted = false,
}: {
  label: string;
  color: string;
  value?: string;
  highlighted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-md border p-2.5",
        highlighted ? "border-primary/30 bg-primary/5" : "border-border/70",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full border border-foreground/15"
          style={{ backgroundColor: color }}
        />
        <span>{label}</span>
      </span>
      <span className="shrink-0 font-mono text-muted-foreground">{value}</span>
    </div>
  );
}

