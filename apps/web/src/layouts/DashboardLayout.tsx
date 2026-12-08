import { useEffect, useState, ReactNode } from "react";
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
  const [isStudioImmersive, setIsStudioImmersive] = useState<boolean>(() =>
    typeof document !== "undefined"
      ? document.documentElement.dataset.studioImmersive === "true"
      : false,
  );

  useEffect(() => {
    const syncImmersive = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setIsStudioImmersive(
        typeof detail === "boolean"
          ? detail
          : document.documentElement.dataset.studioImmersive === "true",
      );
    };
    window.addEventListener("meetstack:studio-immersive", syncImmersive);
    return () => {
      window.removeEventListener("meetstack:studio-immersive", syncImmersive);
    };
  }, []);

  const isFixedLayoutRoute =
    isStudioImmersive ||
    currentRoute === "raffle" ||
    currentRoute === "sorteio" ||
    currentRoute === "live-raffle" ||
    currentRoute === "live-presentations" ||
    currentRoute === "live-quiz" ||
    currentRoute === "word-cloud" ||
    currentRoute === "mascot-racer";

  return (
    <div
      className={`flex bg-background text-foreground selection:bg-primary/20 selection:text-primary ${
        isFixedLayoutRoute ? "h-screen overflow-hidden" : "min-h-screen"
      }`}
    >
      {/* Hide global sidebar during immersive Studio editing */}
      {!isStudioImmersive && (
        <Sidebar
          currentRoute={currentRoute}
          onNavigate={onNavigate}
          isMobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Main Container */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          isFixedLayoutRoute ? "h-screen overflow-hidden" : ""
        }`}
      >
        {!isStudioImmersive && (
          <Header
            currentRoute={currentRoute}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        )}

        <main
          className={`flex-1 w-full mx-auto min-h-0 ${
            isStudioImmersive
              ? "overflow-hidden flex flex-col"
              : currentRoute === "live-quiz" || currentRoute === "word-cloud"
                ? "overflow-y-auto lg:overflow-hidden flex flex-col"
                : isFixedLayoutRoute
                  ? "max-w-7xl p-3 sm:p-4 md:p-5 overflow-y-auto lg:overflow-hidden flex flex-col"
                  : "max-w-7xl p-4 sm:p-6 md:p-8"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
