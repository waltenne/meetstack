import type { NavRoute } from "../components/Sidebar.js";

export type PlatformDomain =
  "platform-core" | "live-engagement" | "event-management" | "event-business";

export type RouteLayout =
  "dashboard" | "stage" | "audience" | "remote" | "docs";

export type RouteMaturity = "stable" | "beta" | "experimental" | "planned";

export interface RouteRegistryEntry {
  id: string;
  route: NavRoute | string;
  path: string;
  domain: PlatformDomain;
  moduleId?: string;
  labelKey: string;
  group: "core" | "engagement" | "management" | "business" | "system";
  layout: RouteLayout;
  maturity: RouteMaturity;
  authRequired: boolean;
  featureFlag?: string;
  permission?: string;
  breadcrumbKey?: string;
}

/**
 * Declarative Navigation & Route Registry (Wave 1C / FE-08).
 *
 * Establishes a single typed descriptor layer aligned with future Event OS
 * domains (Platform Core, Live Engagement, Event Management, Event Business)
 * without duplicating Module Manager state or altering existing routes.
 */
export const ROUTE_REGISTRY: readonly RouteRegistryEntry[] = [
  {
    id: "home",
    route: "home",
    path: "/",
    domain: "platform-core",
    labelKey: "nav:home",
    group: "core",
    layout: "dashboard",
    maturity: "stable",
    authRequired: true,
    breadcrumbKey: "nav:home",
  },
  {
    id: "live-presentations",
    route: "presentations",
    path: "/tools/live-presentations",
    domain: "live-engagement",
    moduleId: "live-presentations",
    labelKey: "nav:presentations",
    group: "engagement",
    layout: "dashboard",
    maturity: "stable",
    authRequired: true,
    featureFlag: "tool:live-presentations",
    permission: "tool:live-presentations",
    breadcrumbKey: "nav:presentations",
  },
  {
    id: "live-raffle",
    route: "raffle",
    path: "/tools/live-raffle",
    domain: "live-engagement",
    moduleId: "live-raffle",
    labelKey: "nav:raffle",
    group: "engagement",
    layout: "dashboard",
    maturity: "stable",
    authRequired: true,
    featureFlag: "tool:live-raffle",
    permission: "tool:live-raffle",
    breadcrumbKey: "nav:raffle",
  },
  {
    id: "live-quiz",
    route: "quiz",
    path: "/tools/live-quiz",
    domain: "live-engagement",
    moduleId: "live-interactions",
    labelKey: "nav:quiz",
    group: "engagement",
    layout: "dashboard",
    maturity: "stable",
    authRequired: true,
    featureFlag: "tool:live-interactions",
    permission: "tool:live-interactions",
    breadcrumbKey: "nav:quiz",
  },
  {
    id: "live-word-cloud",
    route: "word-cloud",
    path: "/tools/live-word-cloud",
    domain: "live-engagement",
    moduleId: "live-interactions",
    labelKey: "nav:wordCloud",
    group: "engagement",
    layout: "dashboard",
    maturity: "stable",
    authRequired: true,
    featureFlag: "tool:live-interactions",
    permission: "tool:live-interactions",
    breadcrumbKey: "nav:wordCloud",
  },
  {
    id: "mascot-racer",
    route: "mascot-racer",
    path: "/tools/mascot-racer",
    domain: "live-engagement",
    moduleId: "mascot-racer",
    labelKey: "nav:mascotRacer",
    group: "engagement",
    layout: "dashboard",
    maturity: "beta",
    authRequired: true,
    featureFlag: "tool:mascot-racer",
    permission: "tool:mascot-racer",
    breadcrumbKey: "nav:mascotRacer",
  },
  {
    id: "crm",
    route: "crm",
    path: "/tools/crm",
    domain: "event-business",
    moduleId: "crm",
    labelKey: "nav:crm",
    group: "business",
    layout: "dashboard",
    maturity: "beta",
    authRequired: true,
    featureFlag: "tool:crm",
    permission: "tool:crm",
    breadcrumbKey: "nav:crm",
  },
  {
    id: "docs",
    route: "docs",
    path: "/docs",
    domain: "platform-core",
    labelKey: "nav:docs",
    group: "system",
    layout: "docs",
    maturity: "stable",
    authRequired: false,
    breadcrumbKey: "nav:docs",
  },
  {
    id: "settings",
    route: "settings",
    path: "/settings",
    domain: "platform-core",
    labelKey: "nav:settings",
    group: "system",
    layout: "dashboard",
    maturity: "stable",
    authRequired: true,
    breadcrumbKey: "nav:settings",
  },
  {
    id: "stage-presentations",
    route: "stage",
    path: "/stage/:code",
    domain: "live-engagement",
    moduleId: "live-presentations",
    labelKey: "nav:stage",
    group: "engagement",
    layout: "stage",
    maturity: "stable",
    authRequired: false,
  },
  {
    id: "remote-presentations",
    route: "remote",
    path: "/remote/:code",
    domain: "live-engagement",
    moduleId: "live-presentations",
    labelKey: "nav:remote",
    group: "engagement",
    layout: "remote",
    maturity: "stable",
    authRequired: false,
  },
  {
    id: "audience-presentations",
    route: "audience",
    path: "/session/:code",
    domain: "live-engagement",
    moduleId: "live-presentations",
    labelKey: "nav:audience",
    group: "engagement",
    layout: "audience",
    maturity: "stable",
    authRequired: false,
  },
] as const;

export function getRoutesByDomain(
  domain: PlatformDomain,
): RouteRegistryEntry[] {
  return ROUTE_REGISTRY.filter((entry) => entry.domain === domain);
}

export function findRouteById(id: string): RouteRegistryEntry | undefined {
  return ROUTE_REGISTRY.find((entry) => entry.id === id);
}

const ROUTE_ALIASES: Readonly<Record<string, string>> = {
  catalog: "home",
  home: "home",
  presentations: "live-presentations",
  raffle: "live-raffle",
  sorteio: "live-raffle",
  quiz: "live-quiz",
  "word-cloud": "live-word-cloud",
};

export function resolveRouteEntry(
  route: string,
): RouteRegistryEntry | undefined {
  const canonical = ROUTE_ALIASES[route] ?? route;
  return ROUTE_REGISTRY.find(
    (entry) => entry.id === canonical || entry.route === canonical,
  );
}
