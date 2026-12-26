import { useTranslation } from "react-i18next";
import {
  Check,
  Copy,
} from "lucide-react";
import {
  Button,
} from "@meetstack/ui";
import type {
  SystemAbout,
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


export function AboutSystemPanel() {
  const { t } = useTranslation("settings");
  const [about, setAbout] = useState<SystemAbout | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/settings/about")
      .then((res) => (res.ok ? (res.json() as Promise<SystemAbout>) : null))
      .then((data) => {
        if (data) setAbout(data);
      })
      .catch(() => {});
  }, []);

  const handleCopyDiagnostics = async () => {
    if (!about) return;
    const sanitized = JSON.stringify(
      {
        name: about.name,
        version: about.version,
        environment: about.environment,
        mode: about.mode,
        uptimeSeconds: Math.round(about.uptime),
        nodeVersion: about.nodeVersion,
        architecture: about.architecture,
        platform: about.platform,
      },
      null,
      2,
    );
    await navigator.clipboard?.writeText(sanitized);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6" data-testid="settings-about-panel">
      <SettingsSection
        title={t("settings:about.title", "Sobre o MeetStack")}
        description={t(
          "settings:about.desc",
          "Informações técnicas da instalação atual e diagnóstico sanitizado.",
        )}
      >
        <SettingsRow title={t("settings:about.platform", "Plataforma")}>
          <span className="text-xs font-semibold">
            {about?.name ?? "MeetStack"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.version", "Versão")}>
          <div className="text-right text-xs">
            <div className="font-mono">v{about?.version ?? "0.1.0"}</div>
            <div className="text-[10px] text-emerald-600">
              {t("settings:about.installed", "Instalada")}
            </div>
          </div>
        </SettingsRow>
        <SettingsRow title={t("settings:about.mode", "Arquitetura")}>
          <span className="text-xs">
            {about?.mode ?? "Local-First Event OS"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.runtime", "Runtime")}>
          <span className="text-xs font-mono">
            {about
              ? `${about.nodeVersion} (${about.platform}/${about.architecture})`
              : "Node.js"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.licenses", "Licenças")}>
          <span className="text-xs text-muted-foreground">
            {about?.licenses.join(" • ") ?? "MIT"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.links", "Links")}>
          <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-xs">
            <a
              className="text-primary underline-offset-2 hover:underline"
              href="/docs/architecture-overview"
            >
              {t("settings:about.architectureLink", "Arquitetura")}
            </a>
            <a
              className="text-primary underline-offset-2 hover:underline"
              href="/docs/persistence-backup-recovery"
            >
              {t("settings:about.recoveryLink", "Recuperação")}
            </a>
          </div>
        </SettingsRow>
      </SettingsSection>

      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleCopyDiagnostics()}
          className="gap-1.5 text-xs"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>
            {copied
              ? t("settings:about.copied", "Diagnóstico copiado")
              : t(
                  "settings:about.copyDiagnostics",
                  "Copiar diagnóstico sanitizado",
                )}
          </span>
        </Button>
      </div>
    </div>
  );
}

