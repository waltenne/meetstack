import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  ArrowLeft,
  Building2,
  ChevronRight,
  Eye,
  Globe,
  History,
  Info,
  Layers,
  LayoutGrid,
  Palette,
  Search,
  Settings,
  Shield,
  Sliders,
  X,
} from "lucide-react";
import { Button, Input, cn } from "@meetstack/ui";
import type {
  InfrastructureReport,
  SettingsCategoryId,
  SettingsRegistryItem,
} from "@meetstack/contracts";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { useUserPreferences } from "../context/UserPreferencesContext.js";
import { ModuleManagerView } from "./ModuleManagerView.js";
import { SettingsSaveIndicator } from "./settings/SettingsPrimitives.js";
import {
  AccessibilityPanel,
  AppearancePanel,
  GeneralPreferencesPanel,
  LanguageRegionPanel,
  SettingsOverviewPanel,
} from "./settings/SettingsPersonalPanels.js";
import {
  AboutSystemPanel,
  AuditLogPanel,
  InfrastructureCenterPanel,
  SecurityAdminPanel,
  WorkspaceSettingsPanel,
} from "./settings/SettingsAdminPanels.js";

const VALID_CATEGORIES: SettingsCategoryId[] = [
  "overview",
  "general",
  "appearance",
  "language",
  "accessibility",
  "workspace",
  "modules",
  "infrastructure",
  "security",
  "audit",
  "about",
];

function parseCategoryFromUrl(): SettingsCategoryId {
  if (typeof window === "undefined") return "overview";
  const match = window.location.pathname.match(/\/settings\/([a-z-]+)/i);
  const candidate = match?.[1]?.toLowerCase() as SettingsCategoryId | undefined;
  if (candidate && VALID_CATEGORIES.includes(candidate)) {
    return candidate;
  }
  return "overview";
}

interface NavGroup {
  id: string;
  label: string;
  items: {
    id: SettingsCategoryId;
    label: string;
    icon: typeof Settings;
    testId?: string;
    visible: boolean;
  }[];
}

export function SettingsView() {
  const { t } = useTranslation(["settings", "common"]);
  const { isAllowed } = useCapabilities();
  const { saveStatus } = useUserPreferences();

  const [activeCategory, setActiveCategory] =
    useState<SettingsCategoryId>(parseCategoryFromUrl);
  const [mobileShowContent, setMobileShowContent] = useState<boolean>(
    () => parseCategoryFromUrl() !== "overview",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [registryItems, setRegistryItems] = useState<SettingsRegistryItem[]>(
    [],
  );
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [infraSummary, setInfraSummary] = useState<InfrastructureReport | null>(
    null,
  );

  const canManageModules = isAllowed("feature_flags", true);

  useEffect(() => {
    const onPopState = () => {
      const cat = parseCategoryFromUrl();
      setActiveCategory(cat);
      setMobileShowContent(cat !== "overview");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    fetch("/api/settings/registry", {
      headers: { "x-user-role": "admin" },
    })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ items: SettingsRegistryItem[] }>)
          : null,
      )
      .then((data) => {
        if (data) setRegistryItems(data.items);
      })
      .catch(() => {});

    fetch("/api/settings/infrastructure")
      .then((res) =>
        res.ok ? (res.json() as Promise<InfrastructureReport>) : null,
      )
      .then((data) => {
        if (data) setInfraSummary(data);
      })
      .catch(() => {});
  }, []);

  const selectCategory = (
    cat: SettingsCategoryId,
    highlightSettingKey: string | null = null,
  ) => {
    setActiveCategory(cat);
    setMobileShowContent(true);
    setSearchQuery("");
    setHighlightedKey(highlightSettingKey);

    if (typeof window !== "undefined") {
      const targetPath = cat === "overview" ? "/settings" : `/settings/${cat}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ category: cat }, "", targetPath);
      }
    }

    if (highlightSettingKey) {
      window.setTimeout(() => {
        const el = document.getElementById(`setting-${highlightSettingKey}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 80);
      window.setTimeout(() => setHighlightedKey(null), 2600);
    }
  };

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        id: "overview",
        label: t("settings:groups.home", "Início"),
        items: [
          {
            id: "overview",
            label: t("settings:nav.overview", "Visão geral"),
            icon: LayoutGrid,
            visible: true,
          },
        ],
      },
      {
        id: "personal",
        label: t("settings:groups.personal", "Preferências pessoais"),
        items: [
          {
            id: "general",
            label: t("settings:nav.general", "Geral"),
            icon: Sliders,
            visible: true,
          },
          {
            id: "appearance",
            label: t("settings:nav.appearance", "Aparência"),
            icon: Palette,
            visible: true,
          },
          {
            id: "language",
            label: t("settings:nav.language", "Idioma e região"),
            icon: Globe,
            visible: true,
          },
          {
            id: "accessibility",
            label: t("settings:nav.accessibility", "Acessibilidade"),
            icon: Eye,
            visible: true,
          },
        ],
      },
      {
        id: "workspace",
        label: t("settings:groups.workspace", "Workspace"),
        items: [
          {
            id: "workspace",
            label: t("settings:nav.workspace", "Informações gerais"),
            icon: Building2,
            visible: true,
          },
        ],
      },
      {
        id: "system",
        label: t("settings:groups.system", "Administração do sistema"),
        items: [
          {
            id: "modules",
            label: t("settings:nav.modules", "Módulos e funcionalidades"),
            icon: Layers,
            testId: "settings-tab-modules",
            visible: canManageModules,
          },
          {
            id: "infrastructure",
            label: t("settings:nav.infrastructure", "Infraestrutura"),
            icon: Activity,
            visible: true,
          },
          {
            id: "security",
            label: t("settings:nav.security", "Segurança"),
            icon: Shield,
            visible: true,
          },
          {
            id: "audit",
            label: t("settings:nav.audit", "Auditoria"),
            icon: History,
            visible: canManageModules,
          },
        ],
      },
      {
        id: "info",
        label: t("settings:groups.info", "Informações"),
        items: [
          {
            id: "about",
            label: t("settings:nav.about", "Sobre o MeetStack"),
            icon: Info,
            visible: true,
          },
        ],
      },
    ],
    [t, canManageModules],
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return registryItems
      .filter((item) => {
        const inTitle = item.title.toLowerCase().includes(q);
        const inDesc = item.description.toLowerCase().includes(q);
        const inKeywords = item.searchKeywords.some((kw) =>
          kw.toLowerCase().includes(q),
        );
        return inTitle || inDesc || inKeywords;
      })
      .slice(0, 8);
  }, [registryItems, searchQuery]);

  const activeItemLabel = useMemo(() => {
    for (const g of navGroups) {
      const found = g.items.find((i) => i.id === activeCategory);
      if (found) return found.label;
    }
    return t("settings:title", "Configurações");
  }, [navGroups, activeCategory, t]);

  const isWideCategory =
    activeCategory === "modules" ||
    activeCategory === "infrastructure" ||
    activeCategory === "audit";

  return (
    <div
      className="flex flex-col gap-6 w-full overflow-x-hidden animate-in fade-in-0 duration-200"
      data-testid="settings-workspace"
    >
      {/* Top Header + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          {mobileShowContent && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMobileShowContent(false)}
              className="lg:hidden h-8 px-2"
              aria-label={t("common:back", "Voltar")}
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
          )}
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            {activeCategory !== "overview" && (
              <div className="text-xs text-muted-foreground">
                {t("settings:title", "Configurações")}
              </div>
            )}
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
              {activeCategory === "overview"
                ? t("settings:title", "Configurações")
                : activeItemLabel}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <SettingsSaveIndicator status={saveStatus} />
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                "settings:searchPlaceholder",
                "Buscar configurações...",
              )}
              className="pl-8 pr-7 h-8 text-xs"
              data-testid="settings-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Limpar busca"
              >
                <X className="w-3 h-3" />
              </button>
            )}

            {/* Contextual Search Results Popover */}
            {searchQuery.trim().length > 0 && (
              <div
                data-testid="settings-search-results"
                className="absolute right-0 mt-1.5 w-full sm:w-80 rounded-xl border border-border bg-card shadow-xl z-40 p-1.5 space-y-0.5 max-h-80 overflow-y-auto"
              >
                {searchResults.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                    {t(
                      "settings:searchEmpty",
                      "Nenhuma configuração encontrada.",
                    )}
                  </div>
                ) : (
                  searchResults.map((res) => (
                    <button
                      key={res.key}
                      type="button"
                      data-testid={`search-result-${res.key}`}
                      onClick={() => selectCategory(res.category, res.key)}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-accent transition-colors space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {res.title}
                        </span>
                        <span className="text-[10px] text-muted-foreground capitalize">
                          {res.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-1">
                        {res.description}
                      </p>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2-Region Settings Workspace (Contextual Nav + Content) */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Contextual Settings Navigation (240px on Desktop, List on Mobile/Tablet when mobileShowContent=false) */}
        <aside
          aria-label={t("settings:title", "Configurações")}
          className={cn(
            "w-full lg:w-60 shrink-0 space-y-5 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto",
            mobileShowContent ? "hidden lg:block" : "block",
          )}
          data-testid="settings-contextual-nav"
          data-density-surface
        >
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((i) => i.visible);
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.id} className="space-y-1">
                <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeCategory === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={item.testId ?? `settings-nav-${item.id}`}
                        aria-current={active ? "page" : undefined}
                        onClick={() => selectCategory(item.id)}
                        className={cn(
                          "w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors text-left",
                          active
                            ? "bg-primary/10 text-primary font-semibold"
                            : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={cn(
                              "w-3.5 h-3.5 shrink-0",
                              active ? "text-primary" : "text-muted-foreground",
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 lg:hidden text-muted-foreground/60" />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Active Category Content */}
        <main
          className={cn(
            "flex-1 min-w-0 w-full",
            !mobileShowContent ? "hidden lg:block" : "block",
            isWideCategory ? "max-w-none" : "max-w-3xl",
          )}
        >
          {activeCategory === "overview" && (
            <SettingsOverviewPanel
              onSelectCategory={(cat) => selectCategory(cat)}
              infraSummary={infraSummary}
              canManageModules={canManageModules}
            />
          )}
          {activeCategory === "general" && (
            <GeneralPreferencesPanel highlightedKey={highlightedKey} />
          )}
          {activeCategory === "appearance" && (
            <AppearancePanel
              highlightedKey={highlightedKey}
              onOpenAccessibility={() => selectCategory("accessibility")}
            />
          )}
          {activeCategory === "language" && (
            <LanguageRegionPanel highlightedKey={highlightedKey} />
          )}
          {activeCategory === "accessibility" && (
            <AccessibilityPanel highlightedKey={highlightedKey} />
          )}
          {activeCategory === "workspace" && <WorkspaceSettingsPanel />}
          {activeCategory === "modules" && <ModuleManagerView />}
          {activeCategory === "infrastructure" && <InfrastructureCenterPanel />}
          {activeCategory === "security" && <SecurityAdminPanel />}
          {activeCategory === "audit" && <AuditLogPanel />}
          {activeCategory === "about" && <AboutSystemPanel />}
        </main>
      </div>
    </div>
  );
}

export default SettingsView;
