import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type {
  AccentColor,
  DensityPreference,
  ThemeFamily,
} from "@meetstack/contracts";
import { cn } from "@meetstack/ui";
import { APP_VERSION } from "../../lib/app-version.js";
import { getAccentCssVariables } from "../../lib/accent-tokens.js";
import type { ThemeVariant } from "../../lib/theme-registry.js";

export type ThemePreviewView = "workspace" | "admin" | "docs";

export interface ThemePreviewProps {
  family: ThemeFamily;
  variant: ThemeVariant;
  accentColor: AccentColor;
  density: DensityPreference;
  highContrast?: boolean;
  view: ThemePreviewView;
  className?: string;
}

const DENSITY_STYLES: Record<
  DensityPreference,
  {
    content: string;
    gap: string;
    card: string;
    row: string;
    input: string;
    sidebarItem: string;
    text: string;
  }
> = {
  compact: {
    content: "space-y-2 p-2.5",
    gap: "gap-2",
    card: "rounded-md border border-border bg-card p-2",
    row: "py-0.5",
    input: "h-5 rounded border border-input bg-background px-1.5",
    sidebarItem: "px-1.5 py-1",
    text: "text-[8px]",
  },
  comfortable: {
    content: "space-y-3 p-3.5",
    gap: "gap-2.5",
    card: "rounded-lg border border-border bg-card p-2.5",
    row: "py-1",
    input: "h-6 rounded-md border border-input bg-background px-2",
    sidebarItem: "px-2 py-1.5",
    text: "text-[9px]",
  },
  spacious: {
    content: "space-y-4 p-4",
    gap: "gap-3",
    card: "rounded-xl border border-border bg-card p-3",
    row: "py-1.5",
    input: "h-7 rounded-md border border-input bg-background px-2",
    sidebarItem: "px-2 py-2",
    text: "text-[10px]",
  },
};

function MiniBadge({
  tone,
  children,
}: {
  tone: "success" | "warning" | "info" | "destructive";
  children: React.ReactNode;
}) {
  const toneClass = {
    success: "border-success/30 bg-success/15 text-success",
    warning: "border-warning/30 bg-warning/15 text-warning",
    info: "border-info/30 bg-info/15 text-info",
    destructive: "border-destructive/30 bg-destructive/15 text-destructive",
  }[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-1.5 py-0.5 text-[8px] font-semibold leading-none",
        toneClass,
      )}
    >
      {children}
    </span>
  );
}

function MiniInput({
  placeholder,
  className,
}: {
  placeholder: string;
  className: string;
}) {
  return (
    <div className={cn("flex items-center text-muted-foreground", className)}>
      <span className="truncate">{placeholder}</span>
    </div>
  );
}

export function ThemePreview({
  family,
  variant,
  accentColor,
  density,
  highContrast = false,
  view,
  className,
}: ThemePreviewProps) {
  const { t } = useTranslation("settings");
  const accentVars = getAccentCssVariables(
    accentColor,
    variant,
  ) as CSSProperties;
  const styles = DENSITY_STYLES[density];

  const navItems =
    view === "admin"
      ? [
          t("settings:themeStudio.preview.adminNavOverview", "Visão geral"),
          t("settings:themeStudio.preview.adminNavUsers", "Usuários"),
          t("settings:themeStudio.preview.adminNavModules", "Módulos"),
          t("settings:themeStudio.preview.adminNavAudit", "Auditoria"),
        ]
      : view === "docs"
        ? [
            t("settings:themeStudio.preview.docsNavStart", "Começando"),
            t("settings:themeStudio.preview.docsNavAdmin", "Administração"),
            t("settings:themeStudio.preview.docsNavDev", "Desenvolvedores"),
            t("settings:themeStudio.preview.docsNavChangelog", "Novidades"),
          ]
        : [
            t("settings:themeStudio.preview.navOverview", "Visão geral"),
            t("settings:themeStudio.preview.navPresentations", "Apresentações"),
            t("settings:themeStudio.preview.navQuiz", "Quiz ao vivo"),
            t("settings:themeStudio.preview.navSettings", "Configurações"),
          ];

  const activeNavIndex = view === "docs" ? 0 : 0;

  return (
    <div
      data-testid="theme-studio-preview"
      data-theme-family={family}
      data-preview-family={family}
      data-preview-theme={variant}
      data-preview-view={view}
      data-preview-density={density}
      data-contrast={highContrast ? "high" : "normal"}
      style={accentVars}
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-sm transition-colors duration-150",
        variant === "dark" && "dark",
        className,
      )}
    >
      <div
        data-testid="accent-contextual-preview"
        data-theme-family={family}
        data-preview-theme={variant}
        data-preview-view={view}
        style={accentVars}
        className="grid min-h-[300px] grid-cols-[92px_minmax(0,1fr)]"
      >
        <aside className="flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
          <div className="flex items-center gap-1.5 border-b border-sidebar-border px-2 py-2 text-[9px] font-bold tracking-tight">
            <span className="flex h-4 w-4 items-center justify-center rounded bg-primary text-[7px] font-bold text-primary-foreground">
              M
            </span>
            <span className="truncate">
              {view === "admin"
                ? t("settings:themeStudio.preview.adminBrand", "Admin")
                : view === "docs"
                  ? t("settings:themeStudio.preview.docsBrand", "Docs")
                  : "MeetStack"}
            </span>
          </div>
          <div className="flex-1 space-y-0.5 p-1.5">
            {navItems.map((item, index) => (
              <div
                key={item}
                className={cn(
                  "flex items-center gap-1.5 rounded text-[8px] font-medium",
                  styles.sidebarItem,
                  index === activeNavIndex
                    ? "bg-selected font-semibold text-selected-foreground"
                    : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    index === activeNavIndex
                      ? "bg-primary"
                      : "bg-muted-foreground/40",
                  )}
                />
                <span className="truncate">{item}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-sidebar-border p-2">
            <div className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[7px] font-semibold text-muted-foreground">
                MS
              </span>
              <div className="min-w-0">
                <div className="truncate text-[8px] font-medium">Marina</div>
                <div className="truncate text-[7px] text-muted-foreground">
                  admin
                </div>
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col bg-background">
          <div className="flex h-8 items-center justify-between gap-2 border-b border-border bg-card px-2.5">
            <span className="truncate text-[8px] font-medium text-foreground">
              {view === "admin"
                ? t(
                    "settings:themeStudio.preview.adminCrumb",
                    "Admin Center / Visão geral",
                  )
                : view === "docs"
                  ? t(
                      "settings:themeStudio.preview.docsCrumb",
                      "Documentação / Guia rápido",
                    )
                  : t(
                      "settings:themeStudio.preview.workspaceCrumb",
                      "Workspace / Visão geral",
                    )}
            </span>
            <MiniInput
              placeholder={t(
                "settings:themeStudio.preview.search",
                "Buscar...",
              )}
              className={cn(styles.input, "w-20 text-[8px]")}
            />
          </div>

          <div className={cn("min-w-0 flex-1", styles.content)}>
            {view === "workspace" && (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[8px] text-muted-foreground">
                      {t(
                        "settings:themeStudio.preview.greetingLabel",
                        "Workspace",
                      )}
                    </p>
                    <h3 className="text-[11px] font-semibold tracking-tight">
                      {t(
                        "settings:themeStudio.preview.greeting",
                        "Olá, Marina",
                      )}
                    </h3>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <span className="rounded-md bg-primary px-2 py-1 text-[8px] font-semibold text-primary-foreground">
                      {t(
                        "settings:themeStudio.preview.primaryAction",
                        "Nova sessão",
                      )}
                    </span>
                    <span className="rounded-md border border-border bg-card px-2 py-1 text-[8px] font-medium text-foreground">
                      {t(
                        "settings:themeStudio.preview.secondaryAction",
                        "Exportar",
                      )}
                    </span>
                  </div>
                </div>

                <div className={cn("grid grid-cols-2", styles.gap)}>
                  <div className={styles.card}>
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] text-muted-foreground">
                        {t(
                          "settings:themeStudio.preview.activeSessions",
                          "Sessões ativas",
                        )}
                      </span>
                      <MiniBadge tone="success">
                        {t("settings:themeStudio.preview.operational", "Ativo")}
                      </MiniBadge>
                    </div>
                    <div className="mt-1 text-[14px] font-semibold leading-none">
                      12
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-[68%] rounded-full bg-primary" />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[7px] text-muted-foreground">
                      <span>68%</span>
                      <span className="inline-flex items-center gap-1">
                        <span className="flex h-3 w-5 justify-end rounded-full bg-primary p-0.5">
                          <span className="h-2 w-2 rounded-full bg-primary-foreground" />
                        </span>
                        {t("settings:themeStudio.preview.switch", "Ativo")}
                      </span>
                    </div>
                  </div>
                  <div className={styles.card}>
                    <div className="text-[8px] text-muted-foreground">
                      {t(
                        "settings:themeStudio.preview.quickFilter",
                        "Filtro rápido",
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <MiniInput
                        placeholder={t(
                          "settings:themeStudio.preview.inputPlaceholder",
                          "Nome do evento",
                        )}
                        className={cn(styles.input, "flex-1 text-[8px]")}
                      />
                      <span className="flex h-3.5 w-3.5 items-center justify-center rounded border border-primary bg-primary text-[7px] text-primary-foreground">
                        ✓
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <span className="rounded-md bg-selected px-1.5 py-0.5 text-[7px] font-medium text-selected-foreground">
                        {t(
                          "settings:themeStudio.preview.selected",
                          "Selecionado",
                        )}
                      </span>
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[7px] text-muted-foreground">
                        {t("settings:themeStudio.preview.hover", "Hover")}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
                    <span className="text-[8px] font-semibold">
                      {t(
                        "settings:themeStudio.preview.tableTitle",
                        "Últimas sessões",
                      )}
                    </span>
                    <div className="flex gap-1">
                      <MiniBadge tone="success">OK</MiniBadge>
                      <MiniBadge tone="warning">
                        {t("settings:themeStudio.preview.warning", "Alerta")}
                      </MiniBadge>
                      <MiniBadge tone="info">
                        {t("settings:themeStudio.preview.info", "Info")}
                      </MiniBadge>
                      <MiniBadge tone="destructive">
                        {t("settings:themeStudio.preview.error", "Erro")}
                      </MiniBadge>
                    </div>
                  </div>
                  <table className="w-full text-left text-[8px]">
                    <thead className="bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="px-2 py-1 font-semibold">
                          {t(
                            "settings:themeStudio.preview.tableName",
                            "Sessão",
                          )}
                        </th>
                        <th className="px-2 py-1 font-semibold">
                          {t(
                            "settings:themeStudio.preview.tableStatus",
                            "Status",
                          )}
                        </th>
                        <th className="px-2 py-1 text-right font-semibold">
                          {t(
                            "settings:themeStudio.preview.tableCount",
                            "Participantes",
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {[
                        ["PRES-4821", "success", "42"],
                        ["QUIZ-2048", "info", "120"],
                        ["CRM-1190", "warning", "18"],
                      ].map(([name, tone, count]) => (
                        <tr key={name} className={styles.row}>
                          <td className="px-2 font-mono text-foreground">
                            {name}
                          </td>
                          <td className="px-2">
                            <MiniBadge
                              tone={tone as "success" | "info" | "warning"}
                            >
                              {tone === "success"
                                ? t(
                                    "settings:themeStudio.preview.operational",
                                    "Ativo",
                                  )
                                : tone === "info"
                                  ? t(
                                      "settings:themeStudio.preview.info",
                                      "Info",
                                    )
                                  : t(
                                      "settings:themeStudio.preview.warning",
                                      "Alerta",
                                    )}
                            </MiniBadge>
                          </td>
                          <td className="px-2 text-right tabular-nums text-muted-foreground">
                            {count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {view === "admin" && (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[8px] text-muted-foreground">
                      {t(
                        "settings:themeStudio.preview.adminContext",
                        "Administração",
                      )}
                    </p>
                    <h3 className="text-[11px] font-semibold tracking-tight">
                      {t(
                        "settings:themeStudio.preview.adminTitle",
                        "Saúde dos serviços",
                      )}
                    </h3>
                  </div>
                  <span className="rounded-md bg-primary px-2 py-1 text-[8px] font-semibold text-primary-foreground">
                    {t(
                      "settings:themeStudio.preview.save",
                      "Salvar alterações",
                    )}
                  </span>
                </div>
                <div className={cn("grid grid-cols-2", styles.gap)}>
                  <div className={styles.card}>
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] text-muted-foreground">
                        PostgreSQL
                      </span>
                      <MiniBadge tone="success">
                        {t("settings:themeStudio.preview.operational", "Ativo")}
                      </MiniBadge>
                    </div>
                    <div className="mt-1.5 text-[14px] font-semibold leading-none">
                      12ms
                    </div>
                    <div className="mt-2 flex items-center gap-1 text-[7px] text-muted-foreground">
                      <span className="h-1.5 w-1.5 rounded-full bg-success" />
                      Local-First
                    </div>
                  </div>
                  <div className={styles.card}>
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] text-muted-foreground">
                        Redis
                      </span>
                      <MiniBadge tone="warning">
                        {t(
                          "settings:themeStudio.preview.degraded",
                          "Degradado",
                        )}
                      </MiniBadge>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <MiniInput
                        placeholder={t(
                          "settings:themeStudio.preview.auditFilter",
                          "Filtrar auditoria...",
                        )}
                        className={cn(styles.input, "flex-1 text-[8px]")}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[7px] text-muted-foreground">
                      <span>
                        {t(
                          "settings:themeStudio.preview.autoRefresh",
                          "Atualização automática",
                        )}
                      </span>
                      <span className="flex h-3 w-5 justify-end rounded-full bg-muted p-0.5">
                        <span className="h-2 w-2 rounded-full bg-background shadow-sm" />
                      </span>
                    </div>
                  </div>
                </div>
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <div className="border-b border-border px-2 py-1.5 text-[8px] font-semibold">
                    {t(
                      "settings:themeStudio.preview.adminTableTitle",
                      "Usuários e perfis",
                    )}
                  </div>
                  <table className="w-full text-left text-[8px]">
                    <thead className="bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="px-2 py-1 font-semibold">
                          {t(
                            "settings:themeStudio.preview.adminTableUser",
                            "Usuário",
                          )}
                        </th>
                        <th className="px-2 py-1 font-semibold">
                          {t(
                            "settings:themeStudio.preview.adminTableRole",
                            "Perfil",
                          )}
                        </th>
                        <th className="px-2 py-1 font-semibold">
                          {t(
                            "settings:themeStudio.preview.tableStatus",
                            "Status",
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      <tr className={styles.row}>
                        <td className="px-2 font-medium">Marina Alves</td>
                        <td className="px-2 text-muted-foreground">Admin</td>
                        <td className="px-2">
                          <MiniBadge tone="success">
                            {t(
                              "settings:themeStudio.preview.operational",
                              "Ativo",
                            )}
                          </MiniBadge>
                        </td>
                      </tr>
                      <tr className={styles.row}>
                        <td className="px-2 font-medium">Lucas Prado</td>
                        <td className="px-2 text-muted-foreground">
                          Organizador
                        </td>
                        <td className="px-2">
                          <MiniBadge tone="info">Beta</MiniBadge>
                        </td>
                      </tr>
                      <tr className={styles.row}>
                        <td className="px-2 font-medium">Conta suspensa</td>
                        <td className="px-2 text-muted-foreground">Viewer</td>
                        <td className="px-2">
                          <MiniBadge tone="destructive">
                            {t("settings:themeStudio.preview.error", "Erro")}
                          </MiniBadge>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {view === "docs" && (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[8px] text-muted-foreground">
                      {t(
                        "settings:themeStudio.preview.docsContext",
                        "Documentação",
                      )}
                    </p>
                    <h3 className="text-[11px] font-semibold tracking-tight">
                      {t(
                        "settings:themeStudio.preview.docsTitle",
                        "Guia de arquitetura",
                      )}
                    </h3>
                  </div>
                  <span className="rounded-md border border-border bg-card px-2 py-1 text-[8px] text-muted-foreground">
                    v{APP_VERSION}
                  </span>
                </div>
                <div
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_74px]",
                    styles.gap,
                  )}
                >
                  <div className={styles.card}>
                    <p className="text-[8px] leading-relaxed text-muted-foreground">
                      {t(
                        "settings:themeStudio.preview.docsParagraph",
                        "Tokens semânticos centralizam superfícies, bordas e ações para toda a interface.",
                      )}
                    </p>
                    <p className="mt-1.5 text-[8px] leading-relaxed">
                      <span className="font-medium text-link underline underline-offset-2">
                        {t(
                          "settings:themeStudio.preview.docsLink",
                          "Ver arquitetura",
                        )}
                      </span>
                    </p>
                    <div className="mt-2 rounded-md border border-border bg-muted p-1.5 font-mono text-[7px] leading-relaxed text-foreground">
                      <div>
                        <span className="text-link">themeFamily</span>:{" "}
                        <span className="text-info">&quot;graphite&quot;</span>
                      </div>
                      <div>
                        <span className="text-link">density</span>:{" "}
                        <span className="text-info">&quot;{density}&quot;</span>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-2">
                    <div className="text-[8px] font-semibold">
                      {t(
                        "settings:themeStudio.preview.docsToc",
                        "Nesta página",
                      )}
                    </div>
                    <div className="mt-1.5 space-y-1 text-[7px] text-muted-foreground">
                      <div className="border-l-2 border-primary pl-1.5 font-medium text-foreground">
                        {t(
                          "settings:themeStudio.preview.docsTocOverview",
                          "Visão geral",
                        )}
                      </div>
                      <div className="pl-2">
                        {t(
                          "settings:themeStudio.preview.docsTocTokens",
                          "Tokens",
                        )}
                      </div>
                      <div className="pl-2">
                        {t(
                          "settings:themeStudio.preview.docsTocExamples",
                          "Exemplos",
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <table className="w-full text-left text-[8px]">
                    <thead className="bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="px-2 py-1 font-semibold">
                          {t(
                            "settings:themeStudio.preview.docsTableToken",
                            "Token",
                          )}
                        </th>
                        <th className="px-2 py-1 font-semibold">
                          {t(
                            "settings:themeStudio.preview.docsTableUse",
                            "Uso",
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      <tr className={styles.row}>
                        <td className="px-2 font-mono text-[7px]">
                          --background
                        </td>
                        <td className="px-2 text-muted-foreground">
                          {t(
                            "settings:themeStudio.preview.docsTableSurface",
                            "Superfície base",
                          )}
                        </td>
                      </tr>
                      <tr className={styles.row}>
                        <td className="px-2 font-mono text-[7px]">--primary</td>
                        <td className="px-2 text-muted-foreground">
                          {t(
                            "settings:themeStudio.preview.docsTableAction",
                            "Ações primárias",
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="flex gap-1.5">
                  <MiniBadge tone="info">
                    {t("settings:themeStudio.preview.info", "Info")}
                  </MiniBadge>
                  <MiniBadge tone="success">
                    {t("settings:themeStudio.preview.operational", "Ativo")}
                  </MiniBadge>
                  <MiniBadge tone="warning">
                    {t("settings:themeStudio.preview.warning", "Alerta")}
                  </MiniBadge>
                  <MiniBadge tone="destructive">
                    {t(
                      "settings:themeStudio.preview.destructive",
                      "Destrutivo",
                    )}
                  </MiniBadge>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
