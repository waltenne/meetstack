import { useState } from "react";
import {
  Boxes,
  Presentation,
  Gift,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@meetstack/ui";

export type NavRoute =
  "catalog" | "live-presentations" | "live-raffle" | "docs";

interface SidebarProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  currentRoute,
  onNavigate,
  isMobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  const navItems: Array<{
    route: NavRoute;
    label: string;
    icon: typeof Boxes;
    badge?: string;
    badgeVariant?: "blue" | "violet" | "default";
  }> = [
    {
      route: "catalog",
      label: "Catálogo de Ferramentas",
      icon: Boxes,
    },
    {
      route: "live-presentations",
      label: "Live Presentations",
      icon: Presentation,
      badge: "Palco",
      badgeVariant: "blue",
    },
    {
      route: "live-raffle",
      label: "Live Raffle",
      icon: Gift,
      badge: "Sorteio",
      badgeVariant: "violet",
    },
    {
      route: "docs",
      label: "Arquitetura & Docs",
      icon: BookOpen,
    },
  ];

  const handleSelect = (route: NavRoute) => {
    onNavigate(route);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div>
        {/* Brand Header */}
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between">
          <button
            onClick={() => handleSelect("catalog")}
            className="flex items-center gap-3 text-left group overflow-hidden"
          >
            <div className="p-2 rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20 group-hover:scale-105 transition-transform shrink-0">
              <Boxes className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="text-base font-black tracking-tight text-foreground block truncate">
                  MeetStack
                </span>
                <span className="text-[10px] font-mono tracking-wider uppercase text-primary font-bold block">
                  Event OS · MVP
                </span>
              </div>
            )}
          </button>

          {/* Close button on mobile */}
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          {/* Desktop collapse toggle */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden md:flex p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            title={
              collapsed ? "Expandir barra lateral" : "Recolher barra lateral"
            }
            aria-label={
              collapsed ? "Expandir barra lateral" : "Recolher barra lateral"
            }
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation Section */}
        <nav className="p-3 space-y-1.5">
          {!collapsed && (
            <span className="px-3 text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-2">
              Navegação
            </span>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentRoute === item.route;

            return (
              <button
                key={item.route}
                onClick={() => handleSelect(item.route)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-xl transition-all text-left group",
                  active
                    ? "bg-primary/10 text-primary font-semibold shadow-sm shadow-primary/5"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  collapsed && "justify-center px-2",
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={cn(
                      "w-4 h-4 shrink-0 transition-transform group-hover:scale-110",
                      active
                        ? "text-primary"
                        : item.badgeVariant === "blue"
                          ? "text-cyan-400"
                          : item.badgeVariant === "violet"
                            ? "text-purple-400"
                            : "text-muted-foreground",
                    )}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>

                {!collapsed && item.badge && (
                  <span
                    className={cn(
                      "text-[10px] px-2 py-0.5 rounded-full font-medium border",
                      item.badgeVariant === "blue"
                        ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
                        : "bg-purple-500/10 text-purple-400 border-purple-500/20",
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Info */}
      {!collapsed && (
        <div className="p-4 border-t border-border/60 text-[11px] text-muted-foreground space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-foreground">
              MeetStack Event OS
            </span>
            <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded">
              v0.1.0
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground/80 leading-relaxed">
            Plataforma modular local-first para conferências, workshops e
            meetups.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={cn(
          "hidden md:flex border-r border-border bg-card flex-col justify-between h-screen shrink-0 sticky top-0 transition-all duration-300 z-20",
          collapsed ? "w-16" : "w-64",
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (Sheet Backdrop & Panel) */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-in fade-in-0"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[85vw] bg-card border-r border-border h-full shadow-2xl z-10 flex flex-col animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
