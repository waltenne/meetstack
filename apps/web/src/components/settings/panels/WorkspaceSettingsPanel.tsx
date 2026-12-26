import { useEffect, useMemo, useState } from "react";
import { ADMIN_HEADERS } from "./shared.js";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  HardDrive,
  History,
  Info,
  Layers,
  Lock,
  Palette,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldCheck,
  WifiOff,
  X,
} from "lucide-react";
import {
  Button,
  Input,
  Textarea,
  studioFetch,
  MeetStackLogo,
} from "@meetstack/ui";
import type {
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
import { useWorkspaceSettings } from "../../../context/WorkspaceSettingsContext.js";


export function WorkspaceSettingsPanel() {
  const { t } = useTranslation("settings");
  const {
    settings: serverState,
    loading,
    commitSettings,
  } = useWorkspaceSettings();
  const [name, setName] = useState("MeetStack Workspace");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!serverState) return;
    setName(serverState.name);
    setDescription(serverState.description);
  }, [serverState]);

  const isDirty = useMemo(() => {
    if (!serverState) return false;
    return name !== serverState.name || description !== serverState.description;
  }, [serverState, name, description]);

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await studioFetch("/api/settings/workspace", {
        method: "PATCH",
        headers: ADMIN_HEADERS,
        body: JSON.stringify({
          name,
          description,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const updated = (await res.json()) as WorkspaceSettings;
      commitSettings(updated);
      setStatusMsg(
        t("settings:workspace.saved", "Configurações do workspace salvas."),
      );
    } catch {
      setStatusMsg(
        t("settings:workspace.saveError", "Falha ao salvar alterações."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (!serverState) return;
    setName(serverState.name);
    setDescription(serverState.description);
  };

  if (loading && !serverState) {
    return (
      <div className="py-10 text-center text-xs text-muted-foreground">
        {t("settings:loading", "Carregando configurações...")}
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="settings-workspace-panel">
      <SettingsSection
        title={t("settings:workspace.title", "Informações do Workspace")}
        description={t(
          "settings:workspace.desc",
          "Identidade e padrões compartilhados do workspace ativo.",
        )}
        scope="WORKSPACE"
      >
        <div className="flex items-center gap-3 border-b border-border/60 p-4">
          <MeetStackLogo size="lg" variant="icon" decorative />
          <div>
            <div className="text-sm font-semibold">MeetStack Admin Center</div>
            <div className="text-xs text-muted-foreground">
              {t(
                "settings:about.sanitizedCopy",
                "Diagnósticos sem segredos, tokens ou dados pessoais.",
              )}
            </div>
          </div>
        </div>
        <SettingsRow title={t("settings:workspace.name", "Nome do workspace")}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-64 h-8 text-xs"
            data-testid="workspace-name-input"
          />
        </SettingsRow>

        <SettingsRow title={t("settings:workspace.description", "Descrição")}>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full sm:w-96 min-h-20 text-xs resize-y"
          />
        </SettingsRow>
      </SettingsSection>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          {isDirty
            ? t("settings:workspace.pendingChanges", "Alterações pendentes")
            : (statusMsg ?? "")}
        </div>
        <div className="flex items-center gap-2">
          {isDirty && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDiscard}
              className="text-xs"
            >
              {t("settings:workspace.discard", "Descartar")}
            </Button>
          )}
          <Button
            size="sm"
            disabled={!isDirty || saving}
            onClick={() => void handleSave()}
            data-testid="workspace-save-btn"
            className="text-xs"
          >
            {saving
              ? t("settings:saveStatus.saving", "Salvando...")
              : t("settings:workspace.save", "Salvar alterações")}
          </Button>
        </div>
      </div>
    </div>
  );
}

