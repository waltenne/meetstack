import { useEffect, useState, ReactNode } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("docs");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isStudioImmersive, setIsStudioImmersive] = useState<boolean>(() => {
    if (typeof document === "undefined") {
      return false;
    }
    return document.documentElement.dataset.studioImmersive === "true";
  });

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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        {t("skipToContent", "Ir para o conteúdo principal")}
      </a>
      {/* Hide global sidebar during immersive Studio editing */}
      {!isStudioImmersive && (
        <Sidebar
          currentRoute={currentRoute}
          onNavigate={onNavigate}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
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
            onOpenMobileMenu={() => setMobileOpen(true)}
          />
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className={`flex-1 w-full mx-auto min-h-0 focus:outline-none ${
            isStudioImmersive
              ? "overflow-hidden flex flex-col"
              : currentRoute === "live-quiz" || currentRoute === "word-cloud"
                ? "overflow-y-auto lg:overflow-hidden flex flex-col"
                : isFixedLayoutRoute
                  ? "max-w-7xl p-3 sm:p-4 md:p-5 overflow-y-auto lg:overflow-hidden flex flex-col"
                  : currentRoute === "settings"
                    ? "px-4 sm:px-6 lg:px-8 py-5"
                    : "max-w-7xl p-4 sm:p-6 md:p-8"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
