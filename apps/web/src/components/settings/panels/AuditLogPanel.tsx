import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { History, Search, X } from "lucide-react";
import { Badge, Button, Card, Input, Select, Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@meetstack/ui";
import { SettingsPagination } from "../SettingsPrimitives.js";
import { useUserPreferences } from "../../../context/UserPreferencesContext.js";
import { formatRegionalDateTime } from "../../../lib/regional-format.js";
import { ADMIN_HEADERS, type CombinedAuditRow } from "./shared.js";

export function AuditLogPanel() {
  const { t } = useTranslation("settings");
  const { preferences } = useUserPreferences();
  const [events, setEvents] = useState<CombinedAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedEvent, setSelectedEvent] = useState<CombinedAuditRow | null>(
    null,
  );

  useEffect(() => {
    if (!selectedEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedEvent(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedEvent]);

  useEffect(() => {
    setLoading(true);
    fetch("/api/settings/audit", { headers: ADMIN_HEADERS })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ events: CombinedAuditRow[] }>) : null,
      )
      .then((data) => {
        if (data) setEvents(data.events);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter(
      (ev) =>
        (categoryFilter === "ALL" || ev.category === categoryFilter) &&
        (!q ||
          ev.target.toLowerCase().includes(q) ||
          ev.action.toLowerCase().includes(q) ||
          ev.actorName.toLowerCase().includes(q) ||
          (ev.actorId ?? "").toLowerCase().includes(q) ||
          (ev.reason ?? "").toLowerCase().includes(q)),
    );
  }, [events, query, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [query, categoryFilter, pageSize]);

  const actionLabel = (action: string) => {
    const labels: Record<string, string> = {
      WORKSPACE_SETTINGS_UPDATED: t(
        "settings:audit.actions.WORKSPACE_SETTINGS_UPDATED",
        "Configurações do workspace atualizadas",
      ),
      CREATED: t("settings:audit.actions.CREATED", "Configuração criada"),
      UPDATED: t("settings:audit.actions.UPDATED", "Configuração atualizada"),
      ENABLED: t("settings:audit.actions.ENABLED", "Funcionalidade ativada"),
      DISABLED: t(
        "settings:audit.actions.DISABLED",
        "Funcionalidade desativada",
      ),
      ROLLED_BACK: t(
        "settings:audit.actions.ROLLED_BACK",
        "Alteração revertida",
      ),
    };
    return labels[action] ?? action.replaceAll("_", " ").toLowerCase();
  };

  return (
    <div className="space-y-4" data-testid="settings-audit-panel">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              "settings:audit.search",
              "Filtrar por módulo, ação ou usuário...",
            )}
            className="pl-8 h-8 text-xs"
          />
        </div>
        <Select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2 text-xs"
          aria-label={t("settings:audit.category", "Categoria")}
        >
          <option value="ALL">
            {t("settings:audit.allCategories", "Todas")}
          </option>
          <option value="modules">
            {t("settings:audit.modules", "Módulos")}
          </option>
          <option value="workspace">Workspace</option>
          <option value="iam">IAM</option>
        </Select>
        <Badge variant="outline" className="text-xs">
          {t("settings:audit.recordCount", {
            count: filtered.length,
            defaultValue: `${filtered.length} registros`,
          })}
        </Badge>
      </div>

      <Card className="border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            Carregando auditoria...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
            <History className="w-5 h-5 opacity-60" />
            <span>
              {t(
                "settings:audit.empty",
                "Nenhum evento de auditoria registrado.",
              )}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="w-full text-left text-xs">
              <TableHeader className="bg-muted/40 border-b border-border text-muted-foreground">
                <TableRow>
                  <TableHead className="py-2.5 px-3 font-semibold">Data/Hora</TableHead>
                  <TableHead className="py-2.5 px-3 font-semibold">Usuário</TableHead>
                  <TableHead className="py-2.5 px-3 font-semibold">Categoria</TableHead>
                  <TableHead className="py-2.5 px-3 font-semibold">Alvo</TableHead>
                  <TableHead className="py-2.5 px-3 font-semibold">Ação</TableHead>
                  <TableHead className="py-2.5 px-3 font-semibold">Transição</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border/60">
                {paged.map((ev) => (
                  <TableRow
                    key={ev.id}
                    className="hover:bg-muted/20 cursor-pointer"
                    tabIndex={0}
                    onClick={() => setSelectedEvent(ev)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedEvent(ev);
                      }
                    }}
                  >
                    <TableCell className="py-2.5 px-3 whitespace-nowrap text-muted-foreground">
                      {formatRegionalDateTime(ev.timestamp, preferences)}
                    </TableCell>
                    <TableCell className="py-2.5 px-3">
                      <div className="font-medium">{ev.actorName}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {ev.actorId ?? "—"}
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5 px-3">{ev.category}</TableCell>
                    <TableCell className="py-2.5 px-3 font-mono">{ev.target}</TableCell>
                    <TableCell className="py-2.5 px-3 font-medium">
                      {actionLabel(ev.action)}
                    </TableCell>
                    <TableCell className="py-2.5 px-3 text-muted-foreground">
                      {ev.previousValue ? `${ev.previousValue} → ` : ""}
                      {ev.newValue ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <SettingsPagination
        page={safePage}
        totalPages={totalPages}
        onPageChange={setPage}
        totalItems={filtered.length}
        pageSize={pageSize}
        pageSizeOptions={[10, 20, 50]}
        onPageSizeChange={setPageSize}
      />

      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-detail-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-xl border border-border bg-background p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 id="audit-detail-title" className="text-base font-bold">
                  {actionLabel(selectedEvent.action)}
                </h3>
                <p className="text-xs font-mono text-muted-foreground">
                  {selectedEvent.id}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedEvent(null)}
                aria-label={t("common:close", "Fechar")}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-3 text-xs">
              <dt className="text-muted-foreground">Usuário</dt>
              <dd>
                <div className="font-medium">{selectedEvent.actorName}</div>
                <div className="font-mono text-[10px] text-muted-foreground">
                  {selectedEvent.actorId ?? "—"}
                </div>
              </dd>
              <dt className="text-muted-foreground">Alvo</dt>
              <dd>{selectedEvent.target}</dd>
              <dt className="text-muted-foreground">Escopo</dt>
              <dd>{selectedEvent.scope}</dd>
              <dt className="text-muted-foreground">Anterior</dt>
              <dd>{selectedEvent.previousValue ?? "—"}</dd>
              <dt className="text-muted-foreground">Posterior</dt>
              <dd>{selectedEvent.newValue ?? "—"}</dd>
              <dt className="text-muted-foreground">Resultado</dt>
              <dd>{selectedEvent.result}</dd>
              <dt className="text-muted-foreground">Data e hora</dt>
              <dd>
                {formatRegionalDateTime(selectedEvent.timestamp, preferences)}
              </dd>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
