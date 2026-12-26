import { useEffect } from "react";
import { readSettingsTab, pushSettingsTab } from "./shared.js";
import { useTranslation } from "react-i18next";
import {
  Lock,
  Shield,
} from "lucide-react";
import {
  Badge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@meetstack/ui";
import type {
  InfrastructureReport,
  InfrastructureServiceItem,
  InfrastructureServiceState,
  SystemAbout,
  AccentColor,
  ThemeFamily,
  ThemePreference,
  WorkspaceSettings,
} from "@meetstack/contracts";
import {
  SettingsRow,
  SettingsSection,
} from "../SettingsPrimitives.js";
import {
  THEME_FAMILIES,
  getThemeFamilyDefinition,
  resolveThemeVariant,
} from "../../../lib/theme-registry.js";
import { AccessControlRows } from "../AccessControlToggle.js";


export function SecurityAdminPanel() {
  const { t } = useTranslation("settings");
  const securityTabs = ["governance", "access"] as const;
  type SecurityTab = (typeof securityTabs)[number];
  const [activeTab, setActiveTab] = useState<SecurityTab>(() =>
    readSettingsTab(securityTabs, "governance"),
  );

  useEffect(() => {
    const handlePopState = () =>
      setActiveTab(readSettingsTab(securityTabs, "governance"));
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  return (
    <div className="space-y-3" data-testid="settings-security-panel">
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (!securityTabs.includes(value as SecurityTab)) return;
          setActiveTab(value as SecurityTab);
          pushSettingsTab(value);
        }}
        className="space-y-3"
      >
        <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg border border-border bg-muted/50 p-1">
          <TabsTrigger
            value="governance"
            data-testid="security-tab-governance"
            className="shrink-0 gap-1.5 text-xs"
          >
            <Shield className="h-3.5 w-3.5" />
            {t("settings:security.tabs.governance", "Governança e proteção")}
          </TabsTrigger>
          <TabsTrigger
            value="access"
            data-testid="security-tab-access"
            className="shrink-0 gap-1.5 text-xs"
          >
            <Lock className="h-3.5 w-3.5" />
            {t("settings:security.tabs.access", "Controle de acesso")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="governance" className="mt-0">
          <SettingsSection
            title={t("settings:security.title", "Segurança e governança")}
            description={t(
              "settings:security.desc",
              "Políticas ativas de proteção, isolamento por workspace e recuperação administrativa.",
            )}
            scope="SYSTEM"
          >
            <SettingsRow
              title={t(
                "settings:security.rbacTitle",
                "Controle de acesso administrativo (RBAC)",
              )}
              description={t(
                "settings:security.rbacDesc",
                "Operações administrativas exigem privilégios validados pelo servidor.",
              )}
            >
              <Badge
                variant="outline"
                className="gap-1 border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
              >
                <Lock className="h-3 w-3" />
                <span>{t("settings:active", "Ativo")}</span>
              </Badge>
            </SettingsRow>
            <SettingsRow
              title={t(
                "settings:security.criticalTitle",
                "Proteção de módulos essenciais",
              )}
              description={t(
                "settings:security.criticalDesc",
                "Os módulos settings, feature_flags e auth são protegidos contra desativação acidental.",
              )}
            >
              <Badge
                variant="outline"
                className="border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
              >
                {t("settings:security.enforced", "Imposto")}
              </Badge>
            </SettingsRow>
            <SettingsRow
              title={t(
                "settings:security.workspaceIsolation",
                "Isolamento por Workspace",
              )}
              description={t(
                "settings:security.workspaceIsolationDesc",
                "Overrides de workspace não podem contornar bloqueios globais nem Kill Switches.",
              )}
            >
              <Badge
                variant="outline"
                className="border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
              >
                {t("settings:security.enforced", "Imposto")}
              </Badge>
            </SettingsRow>
          </SettingsSection>
        </TabsContent>
        <TabsContent value="access" className="mt-0">
          <SettingsSection
            title={t("settings:access.title")}
            description={t("settings:access.desc")}
            scope="SYSTEM"
          >
            <AccessControlRows />
          </SettingsSection>
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface CombinedAuditRow {
  id: string;
  timestamp: string;
  actorId: string | null;
  actorName: string;
  category: string;
  target: string;
  scope: string;
  action: string;
  previousValue: string | null;
  newValue: string | null;
  reason: string | null;
  result: "success" | "failure";
}

