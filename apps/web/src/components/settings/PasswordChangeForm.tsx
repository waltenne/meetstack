import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { Button, Input, cn, setStudioCsrf, studioFetch } from "@meetstack/ui";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives.js";

export interface PasswordChangeFormProps {
  mode?: "panel" | "dialog";
  resetTrigger?: number;
  onSuccess?: (info: { sessionRotated: boolean }) => void;
  onCancel?: () => void;
}

export function PasswordChangeForm({
  mode = "panel",
  resetTrigger = 0,
  onSuccess,
  onCancel,
}: PasswordChangeFormProps) {
  const { t } = useTranslation(["settings", "common"]);
  const { refreshAuth } = useCapabilities();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setPasswordFeedback(null);
  }, [resetTrigger]);

  const hasMinLength = newPassword.length >= 12;
  const hasMaxLength = newPassword.length <= 128;
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (changingPassword) return;
    setPasswordFeedback(null);

    if (!hasMinLength || !hasMaxLength) {
      setPasswordFeedback({
        type: "error",
        message: t(
          "settings:accountSecurity.passwordMinLength",
          "A nova senha deve ter entre 12 e 128 caracteres.",
        ),
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: t(
          "settings:accountSecurity.passwordMismatch",
          "A confirmação da nova senha não confere.",
        ),
      });
      return;
    }

    setChangingPassword(true);
    try {
      const res = await studioFetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
        };
        if (res.status === 429) {
          throw new Error(
            err.error ||
              t(
                "settings:accountSecurity.rateLimited",
                "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.",
              ),
          );
        }
        if (res.status === 401 && err.code === "UNAUTHORIZED") {
          throw new Error(
            t(
              "settings:quickSettings.sessionExpired",
              "Sua sessão expirou. Faça login novamente para continuar.",
            ),
          );
        }
        throw new Error(
          err.error ||
            t(
              "settings:accountSecurity.passwordError",
              "Não foi possível alterar a senha.",
            ),
        );
      }

      const data = (await res.json().catch(() => ({}))) as {
        csrfToken?: string;
      };
      if (typeof data.csrfToken === "string") {
        setStudioCsrf(data.csrfToken);
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        type: "success",
        message: t(
          "settings:accountSecurity.passwordChanged",
          "Senha alterada com sucesso. Sua sessão atual foi renovada e outras sessões foram encerradas.",
        ),
      });
      await refreshAuth();
      window.dispatchEvent(new Event("meetstack:auth-session-changed"));
      window.dispatchEvent(new Event("meetstack:auth-changed"));
      onSuccess?.({ sessionRotated: true });
    } catch (err) {
      setPasswordFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : t(
                "settings:accountSecurity.passwordError",
                "Não foi possível alterar a senha.",
              ),
      });
    } finally {
      setChangingPassword(false);
    }
  };

  if (mode === "dialog") {
    return (
      <form
        onSubmit={(e) => void handleChangePassword(e)}
        className="space-y-4"
        data-testid="quick-password-form"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="quick-current-password"
            className="text-xs font-medium text-foreground"
          >
            {t("settings:accountSecurity.currentPassword", "Senha atual")}
          </label>
          <div className="relative">
            <Input
              id="quick-current-password"
              type={showCurrent ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
              disabled={changingPassword}
              data-testid="current-password-input"
              className="h-9 pr-10 text-sm"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowCurrent((v) => !v)}
              aria-label={
                showCurrent
                  ? t("settings:accountSecurity.hidePassword", "Ocultar senha")
                  : t("settings:accountSecurity.showPassword", "Mostrar senha")
              }
              aria-pressed={showCurrent}
              className="absolute inset-y-0 right-0 flex h-auto w-9 items-center justify-center rounded-md p-0 text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
            >
              {showCurrent ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="quick-new-password"
            className="text-xs font-medium text-foreground"
          >
            {t("settings:accountSecurity.newPassword", "Nova senha")}
          </label>
          <div className="relative">
            <Input
              id="quick-new-password"
              type={showNew ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              disabled={changingPassword}
              data-testid="new-password-input"
              className="h-9 pr-10 text-sm"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowNew((v) => !v)}
              aria-label={
                showNew
                  ? t("settings:accountSecurity.hidePassword", "Ocultar senha")
                  : t("settings:accountSecurity.showPassword", "Mostrar senha")
              }
              aria-pressed={showNew}
              className="absolute inset-y-0 right-0 flex h-auto w-9 items-center justify-center rounded-md p-0 text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
            >
              {showNew ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="quick-confirm-password"
            className="text-xs font-medium text-foreground"
          >
            {t(
              "settings:accountSecurity.confirmPassword",
              "Confirmar nova senha",
            )}
          </label>
          <div className="relative">
            <Input
              id="quick-confirm-password"
              type={showConfirm ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              disabled={changingPassword}
              data-testid="confirm-password-input"
              className="h-9 pr-10 text-sm"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={
                showConfirm
                  ? t("settings:accountSecurity.hidePassword", "Ocultar senha")
                  : t("settings:accountSecurity.showPassword", "Mostrar senha")
              }
              aria-pressed={showConfirm}
              className="absolute inset-y-0 right-0 flex h-auto w-9 items-center justify-center rounded-md p-0 text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span>
              {t(
                "settings:accountSecurity.policyHeader",
                "Requisitos de senha",
              )}
            </span>
          </div>
          <ul className="space-y-1 text-[11px]">
            <li
              className={cn(
                "flex items-center gap-1.5",
                hasMinLength && hasMaxLength
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-muted-foreground",
              )}
            >
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>
                {t(
                  "settings:accountSecurity.requirementLengthRule",
                  "Entre 12 e 128 caracteres",
                )}
              </span>
            </li>
            <li
              className={cn(
                "flex items-center gap-1.5",
                passwordsMatch
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-muted-foreground",
              )}
            >
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>
                {t(
                  "settings:accountSecurity.requirementMatchRule",
                  "Confirmação idêntica à nova senha",
                )}
              </span>
            </li>
          </ul>
        </div>

        {passwordFeedback && (
          <div
            role={passwordFeedback.type === "error" ? "alert" : "status"}
            className={
              passwordFeedback.type === "success"
                ? "flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400"
                : "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            }
          >
            {passwordFeedback.type === "success" && (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{passwordFeedback.message}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={changingPassword}
              onClick={onCancel}
              data-testid="quick-password-cancel-btn"
            >
              {t("common:cancel", "Cancelar")}
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={
              changingPassword ||
              !currentPassword ||
              !hasMinLength ||
              !hasMaxLength ||
              !passwordsMatch
            }
            data-testid="change-password-submit"
            className="gap-1.5"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {changingPassword
              ? t("settings:saveStatus.saving", "Salvando...")
              : t("settings:accountSecurity.changePassword", "Alterar senha")}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={(e) => void handleChangePassword(e)}>
      <SettingsSection
        title={t("settings:accountSecurity.passwordTitle", "Alterar senha")}
        description={t(
          "settings:accountSecurity.passwordDesc",
          "Use uma senha forte com pelo menos 12 caracteres.",
        )}
        scope="USER"
      >
        <SettingsRow
          title={t("settings:accountSecurity.currentPassword", "Senha atual")}
        >
          <Input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full sm:w-72 h-8 text-xs"
            autoComplete="current-password"
            required
            data-testid="current-password-input"
          />
        </SettingsRow>
        <SettingsRow
          title={t("settings:accountSecurity.newPassword", "Nova senha")}
          description={t(
            "settings:accountSecurity.passwordPolicy",
            "Mínimo de 12 caracteres.",
          )}
        >
          <Input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full sm:w-72 h-8 text-xs"
            autoComplete="new-password"
            minLength={12}
            required
            data-testid="new-password-input"
          />
        </SettingsRow>
        <SettingsRow
          title={t(
            "settings:accountSecurity.confirmPassword",
            "Confirmar nova senha",
          )}
        >
          <Input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full sm:w-72 h-8 text-xs"
            autoComplete="new-password"
            minLength={12}
            required
            data-testid="confirm-password-input"
          />
        </SettingsRow>
      </SettingsSection>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
        <div className="text-xs">
          {passwordFeedback && (
            <span
              className={
                passwordFeedback.type === "success"
                  ? "text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5"
                  : "text-destructive"
              }
            >
              {passwordFeedback.type === "success" && (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              {passwordFeedback.message}
            </span>
          )}
        </div>
        <Button
          type="submit"
          size="sm"
          disabled={changingPassword}
          className="text-xs gap-1.5"
          data-testid="change-password-submit"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {changingPassword
            ? t("settings:saveStatus.saving", "Salvando...")
            : t("settings:accountSecurity.updatePassword", "Atualizar senha")}
        </Button>
      </div>
    </form>
  );
}
