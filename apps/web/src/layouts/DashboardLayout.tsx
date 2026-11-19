import { useState, ReactNode } from "react";
import { Sidebar, NavRoute } from "../components/Sidebar.js";
import { Header } from "../components/Header.js";

interface DashboardLayoutProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  children: ReactNode;
}

export function DashboardLayout({
  currentRoute,
  onNavigate,
  children,
}: DashboardLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary">
      {/* Sidebar with Desktop + Mobile Sheet Drawer */}
      <Sidebar
        currentRoute={currentRoute}
        onNavigate={onNavigate}
        isMobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header
          currentRoute={currentRoute}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
