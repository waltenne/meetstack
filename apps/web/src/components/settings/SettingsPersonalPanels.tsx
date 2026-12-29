import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  DatabaseBackup,
  Layers,
  RotateCcw,
  Shield,
  Users,
} from "lucide-react";
import { AccentColorPicker } from "./AccentColorPicker.js";
import { ThemeSelectorCards } from "./ThemeSelectorCards.js";
import { ThemeFamilyThumbnail } from "../theme-studio/ThemeFamilyThumbnail.js";
import {
  THEME_FAMILIES,
  getThemeFamilyDefinition,
  resolveThemeVariant,
} from "../../lib/theme-registry.js";
import { useTheme } from "../../context/ThemeContext.js";
import { useWorkspaceSettings } from "../../context/WorkspaceSettingsContext.js";
import { Button, Card, Input, Switch, cn, Select } from "@meetstack/ui";
import type {
  DateFormat,
  DefaultRoute,
  DensityPreference,
  InfrastructureReport,
  MotionPreference,
  SettingsCategoryId,
  SidebarBehavior,
  TextScale,
  TimeFormat,
} from "@meetstack/contracts";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import { LanguageSelector } from "../LanguageSelector.js";
import { formatRegionalDateTime } from "../../lib/regional-format.js";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives.js";

export function SettingsOverviewPanel({
  onSelectCategory,
  infraSummary,
  canManageModules,
}: {
  onSelectCategory: (cat: SettingsCategoryId) => void;
  infraSummary: InfrastructureReport | null;
  canManageModules: boolean;
}) {
  const { t } = useTranslation("settings");
  const { hasPermission } = useCapabilities();

  const canReadUsers = hasPermission("users.read");
  const canReadRoles = hasPermission("roles.read");
  const canManageSettings = hasPermission("settings.manage");

  const adminCards: {
    id: SettingsCategoryId;
    title: string;
    desc: string;
    icon: typeof Shield;
    visible: boolean;
  }[] = [
    {
      id: "users",
      title: t("settings:nav.users", "Usuários"),
      desc: t(
        "settings:users.desc",
        "Gerencie contas, perfis de acesso e status no workspace.",
      ),
      icon: Users,
      visible: canReadUsers,
    },
    {
      id: "roles",
      title: t("settings:nav.roles", "Perfis e permissões"),
      desc: t(
        "settings:roles.desc",
        "Perfis nativos, perfis personalizados e matriz RBAC.",
      ),
      icon: Shield,
      visible: canReadRoles,
    },
    {
      id: "modules",
      title: t("settings:shortcuts.modulesTitle", "Gerenciar módulos"),
      desc: t(
        "settings:shortcuts.modulesDesc",
        "Ative módulos, testes internos e feature flags.",
      ),
      icon: Layers,
      visible: canManageModules,
    },
    {
      id: "infrastructure",
      title: t("settings:shortcuts.infraTitle", "Verificar infraestrutura"),
      desc: t(
        "settings:shortcuts.infraDesc",
        "Status do Fastify, PostgreSQL, Redis e Storage.",
      ),
      icon: Activity,
      visible: canManageSettings,
    },
    {
      id: "data-recovery",
      title: t("settings:nav.dataRecovery", "Dados e recuperação"),
      desc: t(
        "settings:dataRecovery.docsDesc",
        "Procedimentos operacionais de backup, verificação e restore.",
      ),
      icon: DatabaseBackup,
      visible: canManageSettings,
    },
  ];

  const visibleAdminCards = adminCards.filter((c) => c.visible);

  return (
    <div className="space-y-6" data-testid="settings-overview-panel">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        {t("settings:title", "Configurações")}
      </h1>
      {/* Discreet Operational Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-border bg-card/60">
        <div className="flex items-center gap-2.5">
          <CheckCircle2
            className={cn(
              "w-4 h-4 shrink-0",
              !infraSummary
                ? "text-muted-foreground"
                : infraSummary.overallStatus === "offline"
                  ? "text-rose-500"
                  : infraSummary.overallStatus === "degraded"
                    ? "text-amber-500"
                    : "text-emerald-500",
            )}
          />
          <div className="text-xs">
            <span className="font-semibold text-foreground">
              {!infraSummary
                ? t("settings:infra.states.unknown", "Status não verificado")
                : infraSummary.overallStatus === "offline"
                  ? t("settings:infra.states.offline", "Indisponível")
                  : infraSummary.overallStatus === "degraded"
                    ? t("settings:infra.states.degraded", "Degradado")
                    : t("settings:infra.states.operational", "Operacional")}
            </span>
            <span className="text-muted-foreground ml-2">
              {t(
                "settings:overview.infraNote",
                "Operação Local-First • Clique para detalhes dos serviços",
              )}
            </span>
          </div>
        </div>
        {canManageSettings && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onSelectCategory("infrastructure")}
            className="h-7 text-xs gap-1 self-start sm:self-center"
          >
            <span>
              {t("settings:overview.viewInfra", "Ver infraestrutura")}
            </span>
            <ArrowRight className="w-3 h-3" />
          </Button>
        )}
      </div>

      {/* Administration Grid (Gated by RBAC) */}
      {visibleAdminCards.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("settings:groups.system", "Administração")}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visibleAdminCards.map((item) => {
              const Icon = item.icon;
              return (
                <Card
                  key={item.id}
                  onClick={() => onSelectCategory(item.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectCategory(item.id);
                    }
                  }}
                  data-testid={`overview-shortcut-${item.id}`}
                  className="p-4 border border-border bg-card hover:bg-accent/40 hover:border-primary/30 transition-colors cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-foreground">
                          {item.title}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-transform shrink-0 mt-1" />
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function GeneralPreferencesPanel({
  highlightedKey,
}: {
  highlightedKey: string | null;
}) {
  const { t } = useTranslation("settings");
  const { preferences, updatePreferences } = useUserPreferences();
  const { isAllowed, loading: capabilitiesLoading } = useCapabilities();

  const allRouteOptions: {
    value: DefaultRoute;
    label: string;
    featureKey: string;
  }[] = [
    {
      value: "catalog",
      label: t("settings:generalPrefs.routes.catalog", "Catálogo"),
      featureKey: "catalog",
    },
    {
      value: "live-quiz",
      label: t("settings:generalPrefs.routes.quiz", "Quiz ao vivo"),
      featureKey: "interactions",
    },
    {
      value: "word-cloud",
      label: t("settings:generalPrefs.routes.wordCloud", "Nuvem de palavras"),
      featureKey: "interactions",
    },
    {
      value: "live-presentations",
      label: t(
        "settings:generalPrefs.routes.presentations",
        "Apresentações ao vivo",
      ),
      featureKey: "presentations",
    },
    {
      value: "raffle",
      label: t("settings:generalPrefs.routes.raffle", "Sorteios ao vivo"),
      featureKey: "draws",
    },
    { value: "crm", label: "CRM", featureKey: "crm" },
  ];
  const routeOptions = allRouteOptions.filter((option) =>
    isAllowed(option.featureKey, option.value === "catalog"),
  );

  const sidebarOptions: { value: SidebarBehavior; label: string }[] = [
    {
      value: "adaptive",
      label: t("settings:generalPrefs.sidebarModes.adaptive", "Adaptativa"),
    },
    {
      value: "expanded",
      label: t("settings:generalPrefs.sidebarModes.expanded", "Expandida"),
    },
    {
      value: "collapsed",
      label: t("settings:generalPrefs.sidebarModes.collapsed", "Recolhida"),
    },
  ];

  return (
    <div className="space-y-6" data-testid="settings-general-panel">
      <SettingsSection
        title={t(
          "settings:generalPrefs.navigationTitle",
          "Navegação e produtividade",
        )}
        description={t(
          "settings:generalPrefs.navigationDesc",
          "Preferências pessoais de inicialização e comportamento da interface.",
        )}
        scope="USER"
      >
        <SettingsRow
          settingKey="user.defaultRoute"
          highlighted={highlightedKey === "user.defaultRoute"}
          title={t(
            "settings:generalPrefs.defaultRouteTitle",
            "Página inicial preferida",
          )}
          description={t(
            "settings:generalPrefs.defaultRouteDesc",
            "Define qual área é carregada ao abrir o MeetStack.",
          )}
        >
          <Select
            value={
              routeOptions.some(
                (option) => option.value === preferences.defaultRoute,
              )
                ? preferences.defaultRoute
                : "catalog"
            }
            disabled={capabilitiesLoading}
            data-testid="default-route-select"
            onChange={(event) =>
              void updatePreferences({
                defaultRoute: event.target.value as DefaultRoute,
              })
            }
            className="h-9 min-w-48 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {routeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </SettingsRow>

        <SettingsRow
          settingKey="user.sidebarBehavior"
          highlighted={highlightedKey === "user.sidebarBehavior"}
          title={t(
            "settings:generalPrefs.sidebarTitle",
            "Comportamento da sidebar",
          )}
          description={t(
            "settings:generalPrefs.sidebarDesc",
            "Controla o estado inicial do menu lateral.",
          )}
        >
          <div className="flex gap-1.5">
            {sidebarOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  void updatePreferences({ sidebarBehavior: opt.value })
                }
                className={cn(
                  "px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors",
                  preferences.sidebarBehavior === opt.value
                    ? "bg-primary/10 border-primary text-primary font-semibold"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </SettingsRow>

        <SettingsRow
          settingKey="user.presentationBetaImportModes"
          highlighted={highlightedKey === "user.presentationBetaImportModes"}
          title={t(
            "settings:generalPrefs.betaImportsTitle",
            "Modos beta de importação",
          )}
          description={t(
            "settings:generalPrefs.betaImportsDesc",
            "Habilita importação por link (Google Slides/Canva). A disponibilidade do Slidev é definida nas configurações do módulo.",
          )}
        >
          <Switch
            checked={preferences.presentationBetaImportModes}
            data-testid="presentation-beta-imports-switch"
            onCheckedChange={(checked) =>
              void updatePreferences({ presentationBetaImportModes: checked })
            }
            aria-label={t(
              "settings:generalPrefs.betaImportsTitle",
              "Modos beta de importação",
            )}
          />
        </SettingsRow>

        <SettingsRow
          settingKey="user.presentationEnabledFormats"
          highlighted={highlightedKey === "user.presentationEnabledFormats"}
          title={t(
            "settings:generalPrefs.presentationFormatsTitle",
            "Formatos habilitados na apresentação ao vivo",
          )}
          description={t(
            "settings:generalPrefs.presentationFormatsDesc",
            "Escolha quais formatos de arquivo podem ser importados ao criar uma apresentação ao vivo. Pelo menos um formato deve permanecer ativo.",
          )}
        >
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "pdf", label: "PDF (.pdf)" },
                { key: "pptx", label: "PowerPoint (.pptx)" },
                { key: "markdown", label: "Markdown (.md)" },
              ] as const
            ).map((fmt) => {
              const enabled = preferences.presentationEnabledFormats[fmt.key];
              const activeCount = Object.values(
                preferences.presentationEnabledFormats,
              ).filter(Boolean).length;
              const isLastActive = enabled && activeCount <= 1;

              return (
                <button
                  key={fmt.key}
                  type="button"
                  disabled={isLastActive}
                  data-testid={`presentation-format-toggle-${fmt.key}`}
                  onClick={() => {
                    if (isLastActive) return;
                    void updatePreferences({
                      presentationEnabledFormats: {
                        ...preferences.presentationEnabledFormats,
                        [fmt.key]: !enabled,
                      },
                    });
                  }}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors",
                    enabled
                      ? "bg-primary/10 border-primary text-primary font-semibold"
                      : "border-border text-muted-foreground hover:text-foreground",
                    isLastActive && "opacity-60 cursor-not-allowed",
                  )}
                >
                  {fmt.label}
                </button>
              );
            })}
          </div>
        </SettingsRow>
      </SettingsSection>

      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void updatePreferences({
              defaultRoute: "catalog",
              sidebarBehavior: "adaptive",
              presentationBetaImportModes: false,
              presentationEnabledFormats: {
                pdf: true,
                pptx: true,
                markdown: true,
              },
            })
          }
          data-testid="reset-preferences-btn"
          className="gap-1.5 text-xs"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t("settings:restoreDefaults", "Restaurar padrões")}</span>
        </Button>
      </div>
    </div>
  );
}

export function AppearancePanel({
  highlightedKey,
  onOpenAccessibility,
}: {
  highlightedKey: string | null;
  onOpenAccessibility: () => void;
}) {
  const { t, i18n } = useTranslation("settings");
  const { preferences, resolvedAppearance, updatePreferences } =
    useUserPreferences();
  const { workspaceVisualDefaults, workspaceAccentColor } =
    useWorkspaceSettings();
  const { systemTheme } = useTheme();
  const isPortuguese = i18n.resolvedLanguage?.startsWith("pt") ?? true;

  const densityOptions: { value: DensityPreference; label: string }[] = [
    {
      value: "compact",
      label: t("settings:appearance.densities.compact", "Compacta"),
    },
    {
      value: "comfortable",
      label: t("settings:appearance.densities.comfortable", "Confortável"),
    },
    {
      value: "spacious",
      label: t("settings:appearance.densities.spacious", "Espaçosa"),
    },
  ];

  const familyName = (id: (typeof THEME_FAMILIES)[number]["id"]) => {
    const definition = getThemeFamilyDefinition(id);
    return isPortuguese ? definition.name["pt-BR"] : definition.name.en;
  };

  return (
    <div className="space-y-6" data-testid="settings-appearance-panel">
      <div
        id="setting-user.theme"
        className={cn(
          "space-y-3 rounded-xl p-1 transition-colors",
          highlightedKey === "user.theme" &&
            "ring-1 ring-primary/40 bg-primary/5",
        )}
      >
        <div className="border-b border-border/60 pb-2">
          <h3 className="text-sm font-semibold text-foreground">
            {t("settings:appearance.themeTitle", "Tema da interface")}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t(
              "settings:appearance.themeDesc",
              "Selecione o modo de aparência ou acompanhe o sistema operacional.",
            )}
          </p>
        </div>
        <ThemeSelectorCards
          value={resolvedAppearance.appearanceMode}
          onChange={(theme) => void updatePreferences({ theme })}
        />
        {preferences.theme !== null && (
          <button
            type="button"
            onClick={() => void updatePreferences({ theme: null })}
            className="text-xs font-medium text-link underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          >
            {t(
              "settings:themeStudio.inherit.useWorkspaceMode",
              "Herdar padrão do workspace ({{mode}})",
              {
                mode: workspaceVisualDefaults.defaultAppearanceMode,
              },
            )}
          </button>
        )}
      </div>

      <SettingsSection
        title={t("settings:themeStudio.families.title", "Família visual")}
        description={t(
          "settings:themeStudio.families.description",
          "Superfícies, bordas e contraste. A cor de destaque é independente.",
        )}
        scope="USER"
      >
        <div className="p-4">
          <div
            role="radiogroup"
            aria-label={t(
              "settings:themeStudio.families.title",
              "Família visual",
            )}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
          >
            {THEME_FAMILIES.map((definition) => {
              const selected = resolvedAppearance.themeFamily === definition.id;
              const name = familyName(definition.id);
              const previewVariant = resolveThemeVariant(
                resolvedAppearance.appearanceMode,
                systemTheme,
              );
              return (
                <button
                  key={definition.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`settings-theme-family-${definition.id}`}
                  onClick={() =>
                    void updatePreferences({ themeFamily: definition.id })
                  }
                  className={cn(
                    "rounded-xl border p-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                    selected
                      ? "border-primary bg-selected/50"
                      : "border-border bg-card hover:bg-accent/40",
                  )}
                >
                  <ThemeFamilyThumbnail
                    family={definition.id}
                    variant={previewVariant}
                    accentColor={resolvedAppearance.accentColor}
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-foreground">
                      {name}
                    </span>
                    {selected && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {preferences.themeFamily === null ? (
            <p className="mt-3 text-[11px] text-muted-foreground">
              {t(
                "settings:themeStudio.inherit.usingWorkspaceFamily",
                "Usando padrão do workspace: {{family}}",
                {
                  family: familyName(
                    workspaceVisualDefaults.defaultThemeFamily,
                  ),
                },
              )}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => void updatePreferences({ themeFamily: null })}
              className="mt-3 rounded text-xs font-medium text-link underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(
                "settings:themeStudio.inherit.useWorkspaceFamily",
                "Herdar padrão do workspace ({{family}})",
                {
                  family: familyName(
                    workspaceVisualDefaults.defaultThemeFamily,
                  ),
                },
              )}
            </button>
          )}
        </div>
      </SettingsSection>

      {/* Personal Accent Color */}
      <SettingsSection
        title={t("settings:accent.title", "Cor de destaque")}
        description={t(
          "settings:accent.desc",
          "Personaliza a cor de destaque da sua interface pessoal sem alterar o workspace.",
        )}
        scope="USER"
      >
        <div className="p-4">
          <AccentColorPicker
            value={resolvedAppearance.accentColor}
            language={preferences.language}
            inherited={preferences.accentColor === null}
            inheritedColor={workspaceAccentColor}
            onInherit={() => void updatePreferences({ accentColor: null })}
            onChange={(accentColor) => void updatePreferences({ accentColor })}
            onReset={() => void updatePreferences({ accentColor: null })}
          />
        </div>
      </SettingsSection>

      {/* Density & Motion */}
      <SettingsSection
        title={t("settings:appearance.layoutSection", "Densidade")}
        scope="USER"
      >
        <SettingsRow
          settingKey="user.density"
          highlighted={highlightedKey === "user.density"}
          title={t("settings:appearance.densityTitle", "Densidade visual")}
          description={t(
            "settings:appearance.densityDesc",
            "Ajusta espaçamento e altura das linhas em listas e formulários.",
          )}
        >
          <div role="radiogroup" className="flex flex-wrap gap-1.5">
            {densityOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={preferences.density === opt.value}
                data-testid={`density-option-${opt.value}`}
                onClick={() => void updatePreferences({ density: opt.value })}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors",
                  preferences.density === opt.value
                    ? "bg-primary/10 border-primary text-primary font-semibold"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsSection>
      <button
        type="button"
        onClick={onOpenAccessibility}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
      >
        {t(
          "settings:appearance.motionShortcut",
          "Configurar movimento em Acessibilidade",
        )}
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function LanguageRegionPanel({
  highlightedKey,
}: {
  highlightedKey: string | null;
}) {
  const { t } = useTranslation("settings");
  const { preferences, updatePreferences } = useUserPreferences();

  const timezones = useMemo(() => {
    const friendlyNames: Record<string, string> = {
      "America/Sao_Paulo": "Brasília",
      "America/New_York": "Nova York",
      "Europe/London": "Londres",
      "Europe/Lisbon": "Lisboa",
      UTC: "UTC",
    };
    const intlWithTimezones = Intl as typeof Intl & {
      supportedValuesOf?: (key: "timeZone") => string[];
    };
    const values = intlWithTimezones.supportedValuesOf?.("timeZone") ?? [
      "America/Sao_Paulo",
      "America/New_York",
      "Europe/London",
      "Europe/Lisbon",
    ];
    return Array.from(new Set(["UTC", ...values])).map((value) => ({
      value,
      label: friendlyNames[value]
        ? `${friendlyNames[value]} — ${value}`
        : value.replaceAll("_", " "),
    }));
  }, []);

  const dateFormats: DateFormat[] = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"];
  const timeFormats: TimeFormat[] = ["24h", "12h"];

  const formattedPreview = useMemo(() => {
    return formatRegionalDateTime(new Date(), preferences);
  }, [preferences]);

  return (
    <div className="space-y-6" data-testid="settings-language-panel">
      <SettingsSection
        title={t("settings:languageRegion.title", "Idioma e localização")}
        description={t(
          "settings:languageRegion.desc",
          "Alterações de idioma são aplicadas imediatamente sem recarregar a página.",
        )}
        scope="USER"
      >
        <SettingsRow
          settingKey="user.language"
          highlighted={highlightedKey === "user.language"}
          title={t(
            "settings:languageRegion.interfaceLang",
            "Idioma da interface",
          )}
          description={t(
            "settings:languageRegion.interfaceLangDesc",
            "Selecione o idioma padrão para menus, controles e mensagens.",
          )}
        >
          <LanguageSelector variant="full" testIdPrefix="settings-language" />
        </SettingsRow>

        <SettingsRow
          settingKey="user.timezone"
          highlighted={highlightedKey === "user.timezone"}
          title={t("settings:languageRegion.timezone", "Fuso horário (IANA)")}
          description={`${t("settings:languageRegion.preview", "Pré-visualização")}: ${formattedPreview}`}
        >
          <>
            <Input
              list="settings-timezones"
              value={preferences.timezone}
              onChange={(event) =>
                void updatePreferences({ timezone: event.target.value })
              }
              data-testid="timezone-combobox"
              className="h-9 w-full sm:w-72 rounded-lg border-border text-xs text-foreground"
              aria-label={t("settings:languageRegion.timezone", "Fuso horário")}
            />
            <datalist id="settings-timezones">
              {timezones.map((timezone) => (
                <option key={timezone.value} value={timezone.value}>
                  {timezone.label}
                </option>
              ))}
            </datalist>
          </>
        </SettingsRow>

        <SettingsRow
          settingKey="user.dateFormat"
          highlighted={highlightedKey === "user.dateFormat"}
          title={t("settings:languageRegion.dateFormat", "Formato de data")}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1">
              {dateFormats.map((df) => (
                <button
                  key={df}
                  type="button"
                  onClick={() => void updatePreferences({ dateFormat: df })}
                  className={cn(
                    "px-2 py-1 rounded-md border text-[11px] font-mono",
                    preferences.dateFormat === df
                      ? "bg-primary/10 border-primary text-primary font-semibold"
                      : "border-border text-muted-foreground",
                  )}
                >
                  {df === "DD/MM/YYYY"
                    ? "25/11/2026"
                    : df === "MM/DD/YYYY"
                      ? "11/25/2026"
                      : "2026-11-25"}
                </button>
              ))}
            </div>
          </div>
        </SettingsRow>
        <SettingsRow
          settingKey="user.timeFormat"
          highlighted={highlightedKey === "user.timeFormat"}
          title={t("settings:languageRegion.timeFormat", "Formato de hora")}
        >
          <div className="flex gap-1">
            {timeFormats.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => void updatePreferences({ timeFormat: tf })}
                className={cn(
                  "px-2 py-1 rounded-md border text-[11px] font-mono",
                  preferences.timeFormat === tf
                    ? "bg-primary/10 border-primary text-primary font-semibold"
                    : "border-border text-muted-foreground",
                )}
              >
                {tf === "24h" ? "24 horas" : "12 horas"}
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}

export function AccessibilityPanel({
  highlightedKey,
}: {
  highlightedKey: string | null;
}) {
  const { t } = useTranslation("settings");
  const { preferences, updatePreferences } = useUserPreferences();

  const textScales: { value: TextScale; label: string }[] = [
    { value: "sm", label: t("settings:accessibility.scales.sm", "Pequeno") },
    { value: "md", label: t("settings:accessibility.scales.md", "Padrão") },
    { value: "lg", label: t("settings:accessibility.scales.lg", "Grande") },
  ];

  const motionOptions: { value: MotionPreference; label: string }[] = [
    {
      value: "system",
      label: t("settings:appearance.motions.system", "Seguir sistema"),
    },
    {
      value: "enabled",
      label: t("settings:appearance.motions.enabled", "Animações habilitadas"),
    },
    {
      value: "reduced",
      label: t("settings:appearance.motions.reduced", "Movimento reduzido"),
    },
  ];

  return (
    <div className="space-y-6" data-testid="settings-accessibility-panel">
      <SettingsSection
        title={t("settings:accessibility.motionGroup", "Movimento")}
        description={t(
          "settings:accessibility.desc",
          "Preferências pessoais de movimento, contraste e leitura.",
        )}
        scope="USER"
      >
        <SettingsRow
          settingKey="user.motion"
          highlighted={highlightedKey === "user.motion"}
          title={t(
            "settings:accessibility.motionPreference",
            "Preferência de movimento",
          )}
          description={t(
            "settings:accessibility.reducedMotionDesc",
            "Minimiza animações e transições. Reflete automaticamente em Aparência.",
          )}
        >
          <div role="radiogroup" className="flex flex-wrap gap-1.5">
            {motionOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={preferences.motion === option.value}
                data-testid={`motion-option-${option.value}`}
                onClick={() => void updatePreferences({ motion: option.value })}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg border text-xs font-medium",
                  preferences.motion === option.value
                    ? "bg-primary/10 border-primary text-primary font-semibold"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title={t("settings:accessibility.visualGroup", "Visual")}
        scope="USER"
      >
        <SettingsRow
          settingKey="user.highContrast"
          highlighted={highlightedKey === "user.highContrast"}
          title={t("settings:accessibility.highContrast", "Contraste elevado")}
          description={t(
            "settings:accessibility.highContrastDesc",
            "Reforça bordas e divisores para maior legibilidade.",
          )}
        >
          <Switch
            checked={preferences.highContrast}
            data-testid="a11y-high-contrast-switch"
            onCheckedChange={(checked) =>
              void updatePreferences({ highContrast: checked })
            }
            aria-label={t(
              "settings:accessibility.highContrast",
              "Contraste elevado",
            )}
          />
        </SettingsRow>

        <SettingsRow
          settingKey="user.textScale"
          highlighted={highlightedKey === "user.textScale"}
          title={t("settings:accessibility.textScale", "Escala de texto")}
          description={t(
            "settings:accessibility.textScaleDesc",
            "Ajusta o tamanho base da tipografia na interface.",
          )}
        >
          <div className="flex gap-1.5">
            {textScales.map((sc) => (
              <button
                key={sc.value}
                type="button"
                onClick={() => void updatePreferences({ textScale: sc.value })}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg border text-xs font-medium",
                  preferences.textScale === sc.value
                    ? "bg-primary/10 border-primary text-primary font-semibold"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
