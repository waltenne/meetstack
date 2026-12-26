import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CheckCircle2,
  ChevronDown,
  Edit3,
  Eye,
  EyeOff,
  History,
  KeyRound,
  LockKeyhole,
  MoreHorizontal,
  Plus,
  Search,
  Shield,
  UserCheck,
  UserPlus,
  Users as UsersIcon,
  UserX,
} from "lucide-react";
import { Badge, Button, Card, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, studioFetch, Select, Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@meetstack/ui";
import type {
  EffectivePermissions,
  RoleRecord,
  SystemRoleSlug,
  UserStatus,
} from "@meetstack/contracts";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { formatRegionalDateTime } from "../../lib/regional-format.js";
import { SettingsPagination } from "./SettingsPrimitives.js";
import {
  AuthenticationGate,
  requestGlobalLogin,
} from "../AuthenticationGate.js";
import {
  type AdminUserRow,
  type UsersListResponse,
  type EditUserPreferencesTab,
  type UserAuditEvent,
  initials,
  friendlyRoleName,
  permissionDomain,
  friendlyPermissionDomain,
} from "./users/types.js";

export interface UsersAdminDialogsProps {
  t: ReturnType<typeof useTranslation>["t"];
  roles: RoleSummary[];
  preferences: ReturnType<typeof useUserPreferences>["preferences"];
  createOpen: boolean;
  setCreateOpen: (open: boolean) => void;
  createName: string;
  setCreateName: (v: string) => void;
  createEmail: string;
  setCreateEmail: (v: string) => void;
  createPassword: string;
  setCreatePassword: (v: string) => void;
  createRoleId: string;
  setCreateRoleId: (v: string) => void;
  createPasswordVisible: boolean;
  setCreatePasswordVisible: React.Dispatch<React.SetStateAction<boolean>>;
  createMustChange: boolean;
  setCreateMustChange: (v: boolean) => void;
  createError: string | null;
  creating: boolean;
  handleCreateUser: (e: React.FormEvent) => Promise<void> | void;
  editingUser: AdminUserRow | null;
  setEditingUser: (u: AdminUserRow | null) => void;
  editName: string;
  setEditName: (v: string) => void;
  editEmail: string;
  setEditEmail: (v: string) => void;
  editRoleId: string;
  setEditRoleId: (v: string) => void;
  editMustChange: boolean;
  setEditMustChange: (v: boolean) => void;
  editEffective: EffectivePermissions | null;
  editAudit: UserAuditEvent[];
  savingEdit: boolean;
  editError: string | null;
  editTab: EditUserPreferencesTab;
  setEditTab: (tab: EditUserPreferencesTab) => void;
  handleSaveEdit: (e: React.FormEvent) => Promise<void> | void;
  handleResetPassword: (user: AdminUserRow) => Promise<void> | void;
  handleRevokeSessions: (user: AdminUserRow) => Promise<void> | void;
  resetResult: { email: string; tempPassword?: string; message: string } | null;
  setResetResult: (v: { email: string; tempPassword?: string; message: string } | null) => void;
  onUserUpdated?: () => void;
  isLastAdmin?: (u: AdminUserRow) => boolean;
}

export function UsersAdminDialogs({
  t,
  roles,
  preferences,
  createOpen,
  setCreateOpen,
  createName,
  setCreateName,
  createEmail,
  setCreateEmail,
  createPassword,
  setCreatePassword,
  createRoleId,
  setCreateRoleId,
  createPasswordVisible,
  setCreatePasswordVisible,
  createMustChange,
  setCreateMustChange,
  createError,
  creating,
  handleCreateUser,
  editingUser,
  setEditingUser,
  editName,
  setEditName,
  editEmail,
  setEditEmail,
  editRoleId,
  setEditRoleId,
  editMustChange,
  setEditMustChange,
  editEffective,
  editAudit,
  savingEdit,
  editError,
  editTab,
  setEditTab,
  handleSaveEdit,
  handleResetPassword,
  handleRevokeSessions,
  resetResult,
  setResetResult,
}: UsersAdminDialogsProps) {
  return (
    <>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>
              {t("settings:users.createTitle", "Novo usuário")}
            </DialogTitle>
            <DialogDescription>
              {t(
                "settings:users.createDesc",
                "Crie uma conta no workspace e atribua um perfil de acesso.",
              )}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleCreateUser(e)}
            className="space-y-3"
          >
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("settings:profile.nameLabel", "Nome completo")}
              </label>
              <Input
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                required
                minLength={2}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("settings:profile.emailLabel", "E-mail")}
              </label>
              <Input
                type="email"
                value={createEmail}
                onChange={(e) => setCreateEmail(e.target.value)}
                required
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t(
                  "settings:users.initialPassword",
                  "Senha inicial (mín. 12 caracteres)",
                )}
              </label>
              <Input
                type={createPasswordVisible ? "text" : "password"}
                value={createPassword}
                onChange={(e) => setCreatePassword(e.target.value)}
                required
                minLength={12}
                maxLength={128}
                className="h-8 text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">
                  {t(
                    "settings:users.passwordRequirements",
                    "12 a 128 caracteres, conforme à política IAM.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setCreatePasswordVisible((visible) => !visible)
                  }
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                  aria-label={
                    createPasswordVisible
                      ? t("settings:users.hidePassword", "Ocultar senha")
                      : t("settings:users.showPassword", "Mostrar senha")
                  }
                >
                  {createPasswordVisible ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  {createPasswordVisible
                    ? t("settings:users.hidePassword", "Ocultar")
                    : t("settings:users.showPassword", "Mostrar")}
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("settings:users.colRole", "Perfil de acesso")}
              </label>
              <Select
                value={createRoleId}
                onChange={(e) => setCreateRoleId(e.target.value)}
                required
                className="w-full h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground"
              >
                <option value="" disabled>
                  {t("settings:users.chooseRole", "Selecione um perfil...")}
                </option>
                <optgroup
                  label={t("settings:roles.systemGroup", "Perfis do sistema")}
                >
                  {roles
                    .filter((r) => r.isSystem && r.status !== "disabled")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {friendlyRoleName(r.slug, r.displayName)} ({r.slug})
                      </option>
                    ))}
                </optgroup>
                {roles.some((r) => !r.isSystem && r.status !== "disabled") && (
                  <optgroup
                    label={t(
                      "settings:roles.customGroup",
                      "Perfis personalizados",
                    )}
                  >
                    {roles
                      .filter((r) => !r.isSystem && r.status !== "disabled")
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {friendlyRoleName(r.slug, r.displayName)} ({r.slug})
                        </option>
                      ))}
                  </optgroup>
                )}
              </Select>
              {createRoleId &&
                (() => {
                  const selected = roles.find(
                    (r) => r.id === createRoleId || r.slug === createRoleId,
                  );
                  return selected?.description ? (
                    <p className="text-[11px] text-muted-foreground">
                      {selected.description}
                    </p>
                  ) : null;
                })()}
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={createMustChange}
                onChange={(e) => setCreateMustChange(e.target.checked)}
              />
              {t(
                "settings:users.mustChangePassword",
                "Exigir alteração de senha no primeiro login",
              )}
            </label>
            {createError && (
              <div className="text-xs text-destructive">{createError}</div>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateOpen(false)}
                className="text-xs"
              >
                {t("common:cancel", "Cancelar")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={creating}
                className="text-xs gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {creating
                  ? "Criando..."
                  : t("settings:users.createSubmit", "Criar usuário")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingUser(null);
            onNavigatePath?.("/settings/users");
          }
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] max-h-[92vh] overflow-hidden sm:max-w-[820px]">
          <DialogHeader className="shrink-0 border-b border-border pb-3 pr-8">
            <DialogTitle>
              {t("settings:users.editTitle", "Editar usuário")}
            </DialogTitle>
            <DialogDescription className="truncate">
              {editingUser?.name} · {editingUser?.email}
            </DialogDescription>
          </DialogHeader>
          {editingUser && (
            <form
              onSubmit={(e) => void handleSaveEdit(e)}
              className="flex min-h-0 flex-col gap-3"
            >
              <div
                className="flex shrink-0 flex-wrap gap-1 border-b border-border"
                role="tablist"
                aria-label={t(
                  "settings:users.editTabs",
                  "Administração do usuário",
                )}
                data-testid="user-edit-preferences"
              >
                {(
                  [
                    [
                      "information",
                      "Informações",
                      "user-edit-prefs-tab-general",
                    ],
                    ["access", "Acesso", "user-edit-prefs-tab-appearance"],
                    ["security", "Segurança", "user-edit-prefs-tab-language"],
                    [
                      "activity",
                      "Atividade",
                      "user-edit-prefs-tab-accessibility",
                    ],
                  ] as const
                ).map(([value, label, testId]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={editTab === value}
                    data-testid={testId}
                    onClick={() => setEditTab(value)}
                    className={`border-b-2 px-3 py-2 text-xs font-medium ${editTab === value ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                  >
                    {t(`settings:users.editTab.${value}`, label)}
                  </button>
                ))}
              </div>
              <div
                className="min-h-0 flex-1 overflow-y-auto py-1"
                data-testid="user-edit-tab-panel"
              >
                {editTab === "information" && (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground">
                        {t("settings:profile.nameLabel", "Nome completo")}
                      </label>
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                        minLength={2}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground">
                        {t("settings:profile.emailLabel", "E-mail")}
                      </label>
                      <Input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        required
                        className="h-8 text-xs"
                      />
                    </div>
                    {canManageRoles && editingUser.id !== authUser.id && (
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-foreground">
                          {t("settings:users.colRole", "Perfil de acesso")}
                        </label>
                        <Select
                          value={editRoleId}
                          onChange={(e) => setEditRoleId(e.target.value)}
                          className="w-full h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground"
                        >
                          <optgroup
                            label={t(
                              "settings:roles.systemGroup",
                              "Perfis do sistema",
                            )}
                          >
                            {roles
                              .filter(
                                (r) => r.isSystem && r.status !== "disabled",
                              )
                              .map((r) => (
                                <option key={r.id} value={r.id}>
                                  {friendlyRoleName(r.slug, r.displayName)} (
                                  {r.slug})
                                </option>
                              ))}
                          </optgroup>
                          {roles.some(
                            (r) => !r.isSystem && r.status !== "disabled",
                          ) && (
                            <optgroup
                              label={t(
                                "settings:roles.customGroup",
                                "Perfis personalizados",
                              )}
                            >
                              {roles
                                .filter(
                                  (r) => !r.isSystem && r.status !== "disabled",
                                )
                                .map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {friendlyRoleName(r.slug, r.displayName)} (
                                    {r.slug})
                                  </option>
                                ))}
                            </optgroup>
                          )}
                        </Select>
                      </div>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {t(
                        "settings:users.personalSettingsExcluded",
                        "Preferências pessoais são administradas pelo próprio usuário e não fazem parte deste fluxo administrativo.",
                      )}
                    </p>
                  </div>
                )}
                {editTab === "access" && editEffective && (
                  <div className="p-2.5 rounded-lg bg-muted/40 border border-border space-y-1">
                    <div className="text-[11px] font-medium text-foreground">
                      {t(
                        "settings:users.effectivePerms",
                        "Permissões efetivas",
                      )}{" "}
                      ({editEffective.permissions.length})
                    </div>
                    <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
                      {Array.from(
                        new Set(
                          editEffective.permissions.map(permissionDomain),
                        ),
                      ).map((domain) => (
                        <div
                          key={domain}
                          className="rounded-md border border-border/70 bg-background/60 p-2"
                        >
                          <div className="mb-1 text-[11px] font-semibold">
                            {friendlyPermissionDomain(domain)}
                          </div>
                          <div className="space-y-1">
                            {editEffective.permissions
                              .filter(
                                (permission) =>
                                  permissionDomain(permission) === domain,
                              )
                              .map((permission) => (
                                <div
                                  key={permission}
                                  className="flex items-center gap-1.5 text-[10px]"
                                >
                                  <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                  <span className="font-mono text-muted-foreground">
                                    {permission}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="hidden flex-wrap gap-1 max-h-24 overflow-y-auto">
                      {editEffective.permissions.map((p) => (
                        <Badge
                          key={p}
                          variant="outline"
                          className="text-[10px] font-mono"
                        >
                          {p}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {editTab === "security" && (
                  <div className="space-y-4 border-t border-border pt-3">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <LockKeyhole className="h-4 w-4 text-primary" />
                      {t("settings:users.securityTitle", "Segurança da conta")}
                    </div>
                    <label className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={editMustChange}
                        onChange={(e) => setEditMustChange(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-medium">
                          {t(
                            "settings:users.mustChangePassword",
                            "Exigir alteração de senha no próximo login",
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {t(
                            "settings:users.mustChangePasswordDesc",
                            "O IAM bloqueará as demais operações até a troca da senha.",
                          )}
                        </span>
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const target = editingUser;
                          setEditingUser(null);
                          onNavigatePath?.("/settings/users");
                          void handleResetPassword(target);
                        }}
                        className="text-xs"
                        data-testid="user-edit-reset-password-btn"
                      >
                        <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                        {t("settings:users.resetPassword", "Redefinir senha")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRevokeSessions(editingUser)}
                        className="text-xs"
                      >
                        <LockKeyhole className="mr-1.5 h-3.5 w-3.5" />
                        {t("settings:users.revokeSessions", "Revogar sessões")}
                      </Button>
                    </div>
                  </div>
                )}
                {editTab === "activity" && (
                  <div className="space-y-4 border-t border-border pt-3">
                    <div className="rounded-lg border border-border bg-muted/20 p-3">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <History className="h-4 w-4 text-primary" />
                        {t("settings:users.lastLogin", "Último acesso")}
                      </div>
                      <p className="mt-1 text-sm">
                        {editingUser.lastLoginAt
                          ? formatRegionalDateTime(
                              editingUser.lastLoginAt,
                              preferences,
                            )
                          : t("settings:users.neverLoggedIn", "Nunca acessou")}
                      </p>
                    </div>
                    <div>
                      <h3 className="mb-2 text-xs font-semibold">
                        {t("settings:users.recentAudit", "Auditoria recente")}
                      </h3>
                      {editAudit.length > 0 ? (
                        <div className="divide-y divide-border rounded-lg border border-border">
                          {editAudit.map((event) => (
                            <div
                              key={event.id}
                              className="flex items-start justify-between gap-3 p-2.5 text-xs"
                            >
                              <div>
                                <div className="font-medium">
                                  {event.action.replaceAll("_", " ")}
                                </div>
                                <div className="font-mono text-[10px] text-muted-foreground">
                                  {event.target}
                                </div>
                              </div>
                              <time className="shrink-0 text-[10px] text-muted-foreground">
                                {formatRegionalDateTime(
                                  event.timestamp,
                                  preferences,
                                )}
                              </time>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {t(
                            "settings:users.noRecentAudit",
                            "Nenhum evento recente encontrado.",
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {editError && (
                <div className="text-xs text-destructive">{editError}</div>
              )}
              <DialogFooter className="flex-wrap gap-2 sm:justify-between">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingUser(null)}
                    className="text-xs"
                  >
                    {t("common:cancel", "Cancelar")}
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={savingEdit}
                    className="text-xs"
                  >
                    {savingEdit
                      ? "Salvando..."
                      : t("settings:workspace.save", "Salvar alterações")}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* One-time Reset Password Result */}
      <Dialog
        open={Boolean(resetResult)}
        onOpenChange={(open) => !open && setResetResult(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t("settings:users.resetResultTitle", "Redefinição de senha")}
            </DialogTitle>
            <DialogDescription>{resetResult?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs">
            <p className="text-muted-foreground">{resetResult?.message}</p>
            {resetResult?.tempPassword && (
              <div className="p-3 rounded-lg bg-muted border border-border font-mono text-xs select-all break-all">
                {resetResult.tempPassword}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              size="sm"
              onClick={() => setResetResult(null)}
              className="text-xs"
            >
              OK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
