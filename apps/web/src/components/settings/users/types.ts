import type { PublicUser, SystemRoleSlug } from "@meetstack/contracts";

export interface AdminUserRow extends PublicUser {
  assignedRoles?: {
    id: string;
    slug: string;
    displayName: string;
    isSystem: boolean;
  }[];
}

export interface UsersListResponse {
  users: AdminUserRow[];
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  summary?: {
    total: number;
    active: number;
    disabled: number;
  };
}

export type EditUserPreferencesTab =
  | "information"
  | "access"
  | "security"
  | "activity";

export interface UserAuditEvent {
  id: string;
  timestamp: string;
  actorName?: string;
  actorId?: string | null;
  action: string;
  target: string;
  category: string;
}

export const NATIVE_ROLE_LABELS: Record<SystemRoleSlug, string> = {
  admin: "Administrador",
  organizer: "Organizador",
  host: "Apresentador",
  moderator: "Moderador",
  viewer: "Visualizador",
};

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function friendlyRoleName(
  slug: string,
  displayName: string | undefined,
): string {
  return NATIVE_ROLE_LABELS[slug as SystemRoleSlug] ?? displayName ?? slug;
}

export function permissionDomain(permission: string): string {
  return permission.split(".")[0] || "system";
}

export function friendlyPermissionDomain(domain: string): string {
  const labels: Record<string, string> = {
    users: "Usuários",
    roles: "Perfis e acesso",
    audit: "Auditoria",
    settings: "Configurações",
    modules: "Módulos",
    presentations: "Apresentações",
    quiz: "Quiz",
    wordcloud: "Nuvem de palavras",
    raffle: "Sorteios",
    racer: "Mascote Racer",
    crm: "CRM",
    results: "Resultados",
    public: "Participação pública",
  };
  return labels[domain] ?? domain;
}
