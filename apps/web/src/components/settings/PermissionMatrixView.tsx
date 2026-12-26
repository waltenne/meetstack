import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Lock,
  Minus,
  Search,
} from "lucide-react";
import {
  Badge,
  Card,
  Input,
  Select,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@meetstack/ui";
import type {
  PermissionDescriptor,
  RoleRecord,
  SystemRoleSlug,
} from "@meetstack/contracts";

const NATIVE_ROLE_LABELS: Record<SystemRoleSlug, string> = {
  admin: "Administrador",
  organizer: "Organizador",
  host: "Apresentador",
  moderator: "Moderador",
  viewer: "Visualizador",
};

function roleName(role: RoleRecord): string {
  return role.isSystem
    ? (NATIVE_ROLE_LABELS[role.slug as SystemRoleSlug] ?? role.displayName)
    : role.displayName;
}

export function PermissionMatrixView({
  roles,
  permissions,
}: {
  roles: RoleRecord[];
  permissions: PermissionDescriptor[];
}) {
  const { t } = useTranslation("settings");
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    roles.slice(0, 4).map((r) => r.id),
  );
  const [search, setSearch] = useState("");
  const [domainFilter, setDomainFilter] = useState("all");
  const [differenceOnly, setDifferenceOnly] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  const selectedRoles = useMemo(
    () => roles.filter((r) => selectedIds.includes(r.id)).slice(0, 5),
    [roles, selectedIds],
  );

  const domains = useMemo(
    () =>
      Array.from(
        new Set(permissions.map((p) => p.domain || p.module || "System")),
      ),
    [permissions],
  );

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, PermissionDescriptor[]>();
    const query = search.trim().toLowerCase();
    for (const p of permissions) {
      const group = p.domain || p.module || "System";
      if (domainFilter !== "all" && group !== domainFilter) continue;
      if (
        query &&
        !`${p.key} ${p.description} ${p.module} ${group}`
          .toLowerCase()
          .includes(query)
      )
        continue;
      if (differenceOnly) {
        const values = selectedRoles.map((role) =>
          role.permissions.includes(p.key),
        );
        if (values.every((value) => value === values[0])) continue;
      }
      const list = map.get(group) ?? [];
      list.push(p);
      map.set(group, list);
    }
    return Array.from(map.entries());
  }, [permissions, search, domainFilter, differenceOnly, selectedRoles]);

  const toggleRole = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  return (
    <div className="space-y-4" data-testid="permission-matrix-view">
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t(
              "settings:roles.matrixSearch",
              "Buscar permissão...",
            )}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Select
          value={domainFilter}
          onChange={(event) => setDomainFilter(event.target.value)}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
          aria-label={t("settings:roles.matrixDomain", "Filtrar domínio")}
        >
          <option value="all">
            {t("settings:roles.allDomains", "Todos os domínios")}
          </option>
          {domains.map((domain) => (
            <option key={domain} value={domain}>
              {domain}
            </option>
          ))}
        </Select>
        <label className="inline-flex items-center gap-2 whitespace-nowrap text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={differenceOnly}
            onChange={(event) => setDifferenceOnly(event.target.checked)}
          />
          {t("settings:roles.differencesOnly", "Somente diferenças")}
        </label>
      </div>
      {/* Role Selector */}
      <Card className="p-3.5 border border-border bg-card space-y-2">
        <div className="text-xs font-medium text-foreground">
          {t(
            "settings:roles.matrixSelect",
            "Selecione até 5 perfis para comparar",
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {roles.map((r) => {
            const active = selectedIds.includes(r.id);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => toggleRole(r.id)}
                className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                  active
                    ? "bg-primary/10 border-primary/40 text-primary font-medium"
                    : "bg-background border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{roleName(r)}</span>
                <span className="ml-1 font-mono text-[10px] opacity-70">
                  {r.slug}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Desktop Matrix Table */}
      <div className="hidden md:block rounded-xl border border-border bg-card overflow-x-auto">
        <Table className="w-full text-left border-collapse">
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow className="border-b border-border bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <TableHead className="px-4 py-2.5 min-w-[240px]">
                {t("settings:roles.colCapability", "Permissão")}
              </TableHead>
              {selectedRoles.map((r) => (
                <TableHead
                  key={r.id}
                  className="px-3 py-2.5 text-center min-w-[110px]"
                >
                  <div className="truncate">{roleName(r)}</div>
                  <div className="font-mono text-[9px] font-normal text-muted-foreground">
                    {r.slug}
                  </div>
                  {r.isSystem && (
                    <span className="text-[9px] font-normal text-muted-foreground">
                      (Nativo)
                    </span>
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border text-xs">
            {groupedPermissions.map(([domain, perms]) => (
              <>
                <TableRow key={`group-${domain}`} className="bg-muted/20">
                  <TableCell
                    colSpan={selectedRoles.length + 1}
                    className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5"
                      onClick={() =>
                        setCollapsedGroups((previous) => ({
                          ...previous,
                          [domain]: !previous[domain],
                        }))
                      }
                      aria-expanded={!collapsedGroups[domain]}
                      aria-label={`${collapsedGroups[domain] ? "Expandir" : "Recolher"} ${domain}`}
                    >
                      {collapsedGroups[domain] ? (
                        <ChevronRight className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      {domain}
                    </button>
                  </TableCell>
                </TableRow>
                {!collapsedGroups[domain] &&
                  perms.map((perm) => (
                    <TableRow
                      key={perm.key}
                      className={`hover:bg-accent/20 ${selectedRoles.length > 1 && new Set(selectedRoles.map((role) => role.permissions.includes(perm.key))).size > 1 ? "bg-amber-500/5" : ""}`}
                    >
                      <TableCell className="px-4 py-2.5">
                        <div className="font-medium text-foreground flex items-center gap-1.5">
                          <span>{perm.description}</span>
                          {perm.critical && (
                            <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground">
                          {perm.key}
                        </div>
                      </TableCell>
                      {selectedRoles.map((r) => {
                        const allowed = r.permissions.includes(perm.key);
                        return (
                          <TableCell
                            key={r.id}
                            className="px-3 py-2.5 text-center"
                          >
                            {allowed ? (
                              <span
                                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                aria-label={t(
                                  "settings:roles.allowed",
                                  "Permitido",
                                )}
                              >
                                <Check
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-muted text-muted-foreground"
                                aria-label={t(
                                  "settings:roles.denied",
                                  "Não permitido",
                                )}
                              >
                                <Minus
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              </span>
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
              </>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Grouped Cards */}
      <div className="md:hidden space-y-3">
        {groupedPermissions.map(([domain, perms]) => (
          <Card
            key={domain}
            className="p-3.5 border border-border bg-card space-y-2.5"
          >
            <button
              type="button"
              className="flex w-full items-center gap-1.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              onClick={() =>
                setCollapsedGroups((previous) => ({
                  ...previous,
                  [domain]: !previous[domain],
                }))
              }
              aria-expanded={!collapsedGroups[domain]}
            >
              {collapsedGroups[domain] ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              {domain}
            </button>
            {!collapsedGroups[domain] && (
              <div className="space-y-2 divide-y divide-border/60">
                {perms.map((perm) => (
                  <div key={perm.key} className="pt-2 first:pt-0 space-y-1.5">
                    <div className="text-xs font-medium text-foreground">
                      {perm.description}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {selectedRoles.map((r) => {
                        const allowed = r.permissions.includes(perm.key);
                        return (
                          <Badge
                            key={r.id}
                            variant={allowed ? "secondary" : "outline"}
                            className={`text-[10px] gap-1 ${
                              allowed
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                : "text-muted-foreground"
                            }`}
                          >
                            {allowed ? (
                              <Check className="w-2.5 h-2.5" />
                            ) : (
                              <Minus className="w-2.5 h-2.5" />
                            )}
                            {roleName(r)}
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
