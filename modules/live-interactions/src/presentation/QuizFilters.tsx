import type { QuizStatus } from "@meetstack/contracts";
import { Button, Input, Select } from "@meetstack/ui";
import { LayoutGrid, List, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
export function QuizFilters({
  statusTabs,
  statusFilter,
  setStatusFilter,
  setPage,
  search,
  setSearch,
  sortBy,
  sortOrder,
  setSortBy,
  setSortOrder,
  setViewMode,
  viewMode,
}: {
  statusTabs: { id: QuizStatus | "active"; label: string; count?: number }[];
  statusFilter: "draft" | "published" | "archived" | "active";
  setStatusFilter: React.Dispatch<
    React.SetStateAction<"draft" | "published" | "archived" | "active">
  >;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  search: string;
  setSearch: React.Dispatch<React.SetStateAction<string>>;
  sortBy: "title" | "createdAt" | "updatedAt";
  sortOrder: "asc" | "desc";
  setSortBy: React.Dispatch<
    React.SetStateAction<"title" | "createdAt" | "updatedAt">
  >;
  setSortOrder: React.Dispatch<React.SetStateAction<"asc" | "desc">>;
  setViewMode: React.Dispatch<React.SetStateAction<"table" | "cards">>;
  viewMode: "table" | "cards";
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
      <div
        role="tablist"
        aria-label={t(
          "quiz:dashboard.filterByStatusAria",
          "Filtrar quizzes por status",
        )}
        className="flex items-center gap-1 p-1 rounded-lg bg-muted/60 border border-border overflow-x-auto"
      >
        {statusTabs.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <Button
              variant="ghost"
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={`h-auto px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap items-center gap-1.5 ${
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && tab.count > 0 && (
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {tab.count}
                </span>
              )}
            </Button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t(
              "quiz:dashboard.searchPlaceholder",
              "Buscar quizzes...",
            )}
            aria-label={t("quiz:dashboard.searchPlaceholder", "Buscar quizzes")}
            className="h-auto w-full pl-9 pr-3 py-1.5 rounded-lg bg-card border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <Select
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [sb, so] = e.target.value.split(":") as [
              "title" | "createdAt" | "updatedAt",
              "asc" | "desc",
            ];
            setSortBy(sb);
            setSortOrder(so);
          }}
          aria-label={t("quiz:dashboard.sortAria", "Ordenar quizzes")}
          wrapperClassName="w-auto"
          className="h-auto px-3 py-1.5 rounded-lg bg-card border border-border text-sm text-foreground"
        >
          <option value="updatedAt:desc">
            {t("quiz:dashboard.sortUpdated", "Atualizados recentemente")}
          </option>
          <option value="createdAt:desc">
            {t("quiz:dashboard.sortNewest", "Mais novos")}
          </option>
          <option value="title:asc">
            {t("quiz:dashboard.sortNameAsc", "Nome (A-Z)")}
          </option>
          <option value="title:desc">
            {t("quiz:dashboard.sortNameDesc", "Nome (Z-A)")}
          </option>
        </Select>

        <div className="flex items-center gap-0.5 p-1 rounded-lg bg-muted/60 border border-border">
          <Button
            variant="ghost"
            type="button"
            onClick={() => setViewMode("table")}
            aria-label={t(
              "quiz:dashboard.tableViewAria",
              "Visualização em tabela",
            )}
            className={`h-auto p-1.5 rounded-md ${
              viewMode === "table"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            <List className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={() => setViewMode("cards")}
            aria-label={t(
              "quiz:dashboard.cardsViewAria",
              "Visualização em galeria",
            )}
            className={`h-auto p-1.5 rounded-md ${
              viewMode === "cards"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
