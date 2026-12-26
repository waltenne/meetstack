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

export function UsersAdminPanel({
  selectedUserId = null,
  onNavigatePath,
}: {
  selectedUserId?: string | null;
  onNavigatePath?: (path: string) => void;
} = {}) {
  const { t } = useTranslation(["settings", "common"]);
  const { authUser, hasPermission } = useCapabilities();
  const { preferences } = useUserPreferences();

  const canReadUsers = hasPermission("users.read");
  const canManageUsers = hasPermission("users.manage");
  const canManageRoles = hasPermission("roles.manage");

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, disabled: 0 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create User Dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createRoleId, setCreateRoleId] = useState("");
  const [createPasswordVisible, setCreatePasswordVisible] = useState(false);
  const [createMustChange, setCreateMustChange] = useState(true);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Edit User Dialog
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRoleId, setEditRoleId] = useState("");
  const [editMustChange, setEditMustChange] = useState(false);
  const [editEffective, setEditEffective] =
    useState<EffectivePermissions | null>(null);
  const [editAudit, setEditAudit] = useState<UserAuditEvent[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editTab, setEditTab] = useState<EditUserPreferencesTab>("information");
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  // One-time reset password modal
  const [resetResult, setResetResult] = useState<{
    email: string;
    tempPassword?: string;
    message: string;
  } | null>(null);

  const loadUsers = useCallback(async () => {
    if (!authUser || !canReadUsers) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorCode(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter !== "all") params.set("role", roleFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));

      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) {
        setErrorCode(res.status);
        setLoading(false);
        return;
      }
      const data = (await res.json()) as UsersListResponse;
      const list = data.users ?? [];
      setUsers(list);
      setTotalPages(data.pagination?.totalPages ?? 1);
      setFilteredTotal(data.pagination?.total ?? list.length);
      setSummary(
        data.summary ?? {
          total: list.length,
          active: list.filter((u) => u.status === "active").length,
          disabled: list.filter((u) => u.status !== "active").length,
        },
      );
    } catch {
      setErrorCode(500);
    } finally {
      setLoading(false);
    }
  }, [
    authUser,
    canReadUsers,
    search,
    roleFilter,
    statusFilter,
    page,
    pageSize,
  ]);

  const loadRoles = useCallback(async () => {
    if (!authUser || (!canReadUsers && !canManageRoles)) return;
    try {
      const res = await fetch("/api/admin/roles", { credentials: "include" });
      if (res.ok) {
        const data = (await res.json()) as { roles: RoleRecord[] };
        setRoles(
          (data.roles ?? []).filter((r) => (r.status ?? "active") === "active"),
        );
      }
    } catch {
      // ignore
    }
  }, [authUser, canReadUsers, canManageRoles]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    if (!openActionMenuId) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        !target.closest("[data-user-action-menu]")
      ) {
        setOpenActionMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenActionMenuId(null);
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openActionMenuId]);

  if (!authUser) {
    return (
      <AuthenticationGate
        title={t("settings:users.authTitle", "Entre para gerenciar usuários")}
        description={t(
          "settings:users.authDesc",
          "É necessário autenticar-se para visualizar e administrar contas do workspace.",
        )}
        icon={UsersIcon}
        onLogin={() => requestGlobalLogin("/settings/users")}
      />
    );
  }

  if (!canReadUsers || errorCode === 403) {
    return (
      <Card
        className="p-6 border border-border bg-card text-center space-y-2"
        data-testid="users-forbidden"
      >
        <Shield className="w-8 h-8 text-muted-foreground mx-auto" />
        <h3 className="text-sm font-semibold text-foreground">
          {t("settings:users.forbiddenTitle", "Acesso restrito")}
        </h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          {t(
            "settings:users.forbiddenDesc",
            "Você não possui permissão para gerenciar usuários.",
          )}
        </p>
      </Card>
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createRoleId) {
      setCreateError(
        t("settings:users.roleRequired", "Escolha um perfil de acesso."),
      );
      return;
    }
    if (createPassword.length < 12) {
      setCreateError(
        t(
          "settings:accountSecurity.passwordMinLength",
          "A senha deve ter pelo menos 12 caracteres.",
        ),
      );
      return;
    }
    setCreating(true);
    try {
      const selectedRole = roles.find(
        (r) => r.id === createRoleId || r.slug === createRoleId,
      );
      const baseSystemRole: SystemRoleSlug =
        selectedRole?.isSystem &&
        ["admin", "organizer", "host", "moderator", "viewer"].includes(
          selectedRole.slug,
        )
          ? (selectedRole.slug as SystemRoleSlug)
          : "viewer";

      const res = await studioFetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: createName.trim(),
          email: createEmail.trim(),
          password: createPassword,
          role: baseSystemRole,
          mustChangePassword: createMustChange,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          err.error ||
            t(
              "settings:users.createError",
              "Não foi possível criar o usuário.",
            ),
        );
      }
      const created = (await res.json()) as { user: AdminUserRow };

      // If a custom role was selected, assign it via RBAC endpoint
      if (selectedRole && !selectedRole.isSystem && canManageRoles) {
        await studioFetch(`/api/admin/users/${created.user.id}/roles`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roleIds: [selectedRole.id],
            workspaceId: "global",
          }),
        });
      }

      setCreateOpen(false);
      setCreateName("");
      setCreateEmail("");
      setCreatePassword("");
      setCreateRoleId("");
      setCreatePasswordVisible(false);
      setFeedback(t("settings:users.created", "Usuário criado com sucesso."));
      await loadUsers();
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : t(
              "settings:users.createError",
              "Não foi possível criar o usuário.",
            ),
      );
    } finally {
      setCreating(false);
    }
  };

  const openEditUser = async (user: AdminUserRow) => {
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditMustChange(user.mustChangePassword);
    const primaryAssigned = user.assignedRoles?.[0];
    setEditRoleId(primaryAssigned?.id ?? user.role);
    setEditError(null);
    setEditEffective(null);
    setEditAudit([]);
    setEditTab("information");
    onNavigatePath?.(`/settings/users/${user.id}`);
    try {
      const [permissionsRes, auditRes] = await Promise.all([
        fetch(`/api/admin/users/${user.id}/permissions`, {
          credentials: "include",
        }),
        fetch(
          `/api/settings/audit?search=${encodeURIComponent(user.id)}&limit=10`,
          {
            credentials: "include",
          },
        ),
      ]);
      if (permissionsRes.ok) {
        setEditEffective((await permissionsRes.json()) as EffectivePermissions);
      } else {
        setEditEffective(null);
      }
      if (auditRes.ok) {
        const data = (await auditRes.json()) as { events?: UserAuditEvent[] };
        setEditAudit(data.events ?? []);
      }
    } catch {
      setEditEffective(null);
      setEditAudit([]);
    }
  };

  useEffect(() => {
    if (!selectedUserId || users.length === 0) return;
    const found = users.find((u) => u.id === selectedUserId);
    if (found && editingUser?.id !== found.id) {
      void openEditUser(found);
    }
  }, [selectedUserId, users]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      const patchRes = await studioFetch(`/api/admin/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          email: editEmail.trim(),
          mustChangePassword: editMustChange,
        }),
      });
      if (!patchRes.ok) {
        const err = (await patchRes.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(err.error || "Falha ao atualizar usuário.");
      }

      const selectedRole = roles.find(
        (r) => r.id === editRoleId || r.slug === editRoleId,
      );
      if (selectedRole && canManageRoles && editingUser.id !== authUser.id) {
        const roleRes = await studioFetch(
          `/api/admin/users/${editingUser.id}/roles`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roleIds: [selectedRole.id],
              workspaceId: "global",
            }),
          },
        );
        if (!roleRes.ok) {
          const err = (await roleRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(err.error || "Falha ao atualizar perfil do usuário.");
        }
      }

      setEditingUser(null);
      setFeedback(
        t("settings:users.updated", "Usuário atualizado com sucesso."),
      );
      await loadUsers();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Erro ao salvar alterações.",
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (user: AdminUserRow) => {
    const action = user.status === "active" ? "disable" : "activate";
    const res = await studioFetch(`/api/admin/users/${user.id}/${action}`, {
      method: "POST",
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFeedback(err.error || "Operação não permitida.");
      return;
    }
    setFeedback(
      action === "disable"
        ? t("settings:users.disabledMsg", "Usuário desativado.")
        : t("settings:users.activatedMsg", "Usuário ativado."),
    );
    await loadUsers();
  };

  const handleResetPassword = async (user: AdminUserRow) => {
    const res = await studioFetch(
      `/api/admin/users/${user.id}/reset-password`,
      {
        method: "POST",
      },
    );
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFeedback(err.error || "Não foi possível redefinir a senha.");
      return;
    }
    const data = (await res.json()) as {
      temporaryPassword?: string;
      message?: string;
    };
    setResetResult({
      email: user.email,
      tempPassword: data.temporaryPassword,
      message:
        data.message ||
        "Senha redefinida. O usuário deverá alterá-la no próximo acesso.",
    });
  };

  const handleRevokeSessions = async (user: AdminUserRow) => {
    const res = await studioFetch(`/api/admin/users/${user.id}/sessions`, {
      method: "DELETE",
    });
    if (res.ok) {
      setFeedback(
        t("settings:users.sessionsRevoked", "Sessões do usuário encerradas."),
      );
    }
  };

  const statusBadge = (status: UserStatus) => {
    if (status === "active") {
      return (
        <Badge
          variant="outline"
          className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
        >
          {t("settings:users.statusActive", "Ativo")}
        </Badge>
      );
    }
    if (status === "locked") {
      return (
        <Badge
          variant="outline"
          className="text-[10px] border-amber-500/30 text-amber-600"
        >
          {t("settings:users.statusLocked", "Bloqueado")}
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-[10px]">
        {t("settings:users.statusDisabled", "Desativado")}
      </Badge>
    );
  };

  const roleBadge = (role: { slug: string; displayName?: string }) => (
    <div className="min-w-0">
      <div className="truncate font-medium text-foreground">
        {friendlyRoleName(role.slug, role.displayName)}
      </div>
      <div className="truncate font-mono text-[10px] text-muted-foreground">
        {role.slug}
      </div>
    </div>
  );

  return (
    <div className="space-y-5" data-testid="settings-users-panel">
      {/* Header + Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {t("settings:users.title", "Gerenciamento de usuários")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t(
              "settings:users.desc",
              "Gerencie contas, perfis de acesso e status de ativação no workspace.",
            )}
          </p>
        </div>
        {canManageUsers && (
          <Button
            size="sm"
            onClick={() => {
              setCreateRoleId("");
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="text-xs gap-1.5 self-start sm:self-center"
            data-testid="users-create-btn"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {t("settings:users.newUser", "Novo usuário")}
          </Button>
        )}
      </div>

      {/* Summary Indicators */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3 border border-border bg-card">
          <div className="text-[11px] text-muted-foreground">
            {t("settings:users.total", "Total")}
          </div>
          <div className="text-lg font-bold text-foreground mt-0.5">
            {summary.total}
          </div>
        </Card>
        <Card className="p-3 border border-border bg-card">
          <div className="text-[11px] text-muted-foreground">
            {t("settings:users.activeCount", "Ativos")}
          </div>
          <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {summary.active}
          </div>
        </Card>
        <Card className="p-3 border border-border bg-card">
          <div className="text-[11px] text-muted-foreground">
            {t("settings:users.disabledCount", "Desativados")}
          </div>
          <div className="text-lg font-bold text-muted-foreground mt-0.5">
            {summary.disabled}
          </div>
        </Card>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t(
              "settings:users.searchPlaceholder",
              "Buscar por nome ou e-mail...",
            )}
            className="pl-8 h-8 text-xs"
            data-testid="users-search-input"
          />
        </div>
        <Select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground"
          aria-label={t("settings:users.filterRole", "Filtrar por perfil")}
        >
          <option value="all">
            {t("settings:users.allRoles", "Todos os perfis")}
          </option>
          {roles.map((r) => (
            <option key={r.id} value={r.slug}>
              {r.displayName}
            </option>
          ))}
        </Select>
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground"
          aria-label={t("settings:users.filterStatus", "Filtrar por status")}
        >
          <option value="all">
            {t("settings:users.allStatuses", "Todos os status")}
          </option>
          <option value="active">
            {t("settings:users.statusActive", "Ativo")}
          </option>
          <option value="disabled">
            {t("settings:users.statusDisabled", "Desativado")}
          </option>
        </Select>
      </div>

      {feedback && (
        <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-border bg-card text-xs text-foreground">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-muted-foreground hover:text-foreground text-[11px]"
          >
            OK
          </button>
        </div>
      )}

      {/* List / Table */}
      {loading ? (
        <div className="space-y-2">
          <div className="h-14 rounded-lg bg-card border border-border animate-pulse" />
          <div className="h-14 rounded-lg bg-card border border-border animate-pulse" />
          <div className="h-14 rounded-lg bg-card border border-border animate-pulse" />
        </div>
      ) : users.length === 0 ? (
        <Card className="p-8 border border-border bg-card text-center space-y-1.5">
          <UsersIcon className="w-7 h-7 text-muted-foreground mx-auto" />
          <div className="text-sm font-medium text-foreground">
            {t("settings:users.emptyTitle", "Nenhum usuário encontrado")}
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              "settings:users.emptyDesc",
              "Ajuste os filtros de busca ou crie um novo usuário.",
            )}
          </p>
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-border bg-card overflow-visible">
            <Table className="w-full text-left border-collapse">
              <TableHeader>
                <TableRow className="border-b border-border bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <TableHead className="px-4 py-2.5 first:rounded-tl-xl last:rounded-tr-xl">
                    {t("settings:users.colUser", "Usuário")}
                  </TableHead>
                  <TableHead className="px-4 py-2.5 first:rounded-tl-xl last:rounded-tr-xl">
                    {t("settings:users.colRole", "Perfil")}
                  </TableHead>
                  <TableHead className="px-4 py-2.5 first:rounded-tl-xl last:rounded-tr-xl">
                    {t("settings:users.colStatus", "Status")}
                  </TableHead>
                  <TableHead className="px-4 py-2.5 first:rounded-tl-xl last:rounded-tr-xl">
                    {t("settings:users.colLastLogin", "Último acesso")}
                  </TableHead>
                  {canManageUsers && (
                    <TableHead className="px-4 py-2.5 text-right first:rounded-tl-xl last:rounded-tr-xl">
                      {t("settings:users.colActions", "Ações")}
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border text-xs">
                {users.map((u) => (
                  <TableRow
                    key={u.id}
                    className="hover:bg-accent/30 transition-colors"
                  >
                    <TableCell className="px-4 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary"
                          aria-hidden="true"
                        >
                          {initials(u.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-foreground">
                            {u.name}
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {u.assignedRoles && u.assignedRoles[0]
                        ? roleBadge(u.assignedRoles[0])
                        : roleBadge({ slug: u.role })}
                    </TableCell>
                    <TableCell className="px-4 py-3">{statusBadge(u.status)}</TableCell>
                    <TableCell className="px-4 py-3 text-muted-foreground">
                      {u.lastLoginAt
                        ? formatRegionalDateTime(u.lastLoginAt, preferences)
                        : "—"}
                    </TableCell>
                    {canManageUsers && (
                      <TableCell className="px-4 py-3 text-right">
                        <div
                          className="relative inline-block text-left"
                          data-user-action-menu
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-haspopup="menu"
                            aria-expanded={openActionMenuId === u.id}
                            aria-label={t(
                              "settings:users.rowActions",
                              "Ações do usuário",
                            )}
                            onClick={() =>
                              setOpenActionMenuId((current) =>
                                current === u.id ? null : u.id,
                              )
                            }
                            className="h-8 w-8 p-0"
                            data-testid={`user-actions-${u.id}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                          {openActionMenuId === u.id && (
                            <div
                              role="menu"
                              className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-border bg-popover p-1 text-left shadow-lg"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  void openEditUser(u);
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
                              >
                                <Edit3 className="h-3.5 w-3.5" />{" "}
                                {t("common:edit", "Editar")}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  void handleResetPassword(u);
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
                              >
                                <KeyRound className="h-3.5 w-3.5" />{" "}
                                {t(
                                  "settings:users.resetPassword",
                                  "Redefinir senha",
                                )}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                disabled={u.id === authUser.id}
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  void handleToggleStatus(u);
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {u.status === "active" ? (
                                  <UserX className="h-3.5 w-3.5" />
                                ) : (
                                  <UserCheck className="h-3.5 w-3.5" />
                                )}
                                {u.status === "active"
                                  ? t("settings:users.disable", "Desativar")
                                  : t("settings:users.activate", "Ativar")}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  void handleRevokeSessions(u);
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
                              >
                                <LockKeyhole className="h-3.5 w-3.5" />{" "}
                                {t(
                                  "settings:users.revokeSessions",
                                  "Revogar sessões",
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {users.map((u) => (
              <Card
                key={u.id}
                className="p-3.5 border border-border bg-card space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary"
                      aria-hidden="true"
                    >
                      {initials(u.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">
                        {u.name}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {u.email}
                      </div>
                    </div>
                  </div>
                  {statusBadge(u.status)}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
                  {roleBadge(u.assignedRoles?.[0] ?? { slug: u.role })}
                  <span className="text-[11px] text-muted-foreground">
                    {u.lastLoginAt
                      ? formatRegionalDateTime(u.lastLoginAt, preferences)
                      : t("settings:users.neverLoggedIn", "Nunca acessou")}
                  </span>
                  {canManageUsers && (
                    <div className="relative" data-user-action-menu>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-haspopup="menu"
                        aria-expanded={openActionMenuId === u.id}
                        aria-label={t(
                          "settings:users.rowActions",
                          "Ações do usuário",
                        )}
                        onClick={() =>
                          setOpenActionMenuId((current) =>
                            current === u.id ? null : u.id,
                          )
                        }
                        className="h-7 w-8 p-0"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </Button>
                      {openActionMenuId === u.id && (
                        <div
                          role="menu"
                          className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-border bg-popover p-1 shadow-lg"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenActionMenuId(null);
                              void openEditUser(u);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            {t("common:edit", "Editar")}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenActionMenuId(null);
                              void handleResetPassword(u);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            {t(
                              "settings:users.resetPassword",
                              "Redefinir senha",
                            )}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={u.id === authUser.id}
                            onClick={() => {
                              setOpenActionMenuId(null);
                              void handleToggleStatus(u);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent disabled:opacity-50"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            {u.status === "active"
                              ? t("settings:users.disable", "Desativar")
                              : t("settings:users.activate", "Ativar")}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenActionMenuId(null);
                              void handleRevokeSessions(u);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs hover:bg-accent"
                          >
                            <LockKeyhole className="h-3.5 w-3.5" />
                            {t(
                              "settings:users.revokeSessions",
                              "Revogar sessões",
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          <SettingsPagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            totalItems={filteredTotal}
            pageSize={pageSize}
            pageSizeOptions={[10, 20, 50]}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </>
      )}

      {/* Create User Dialog */}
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
    </div>
  );
}
