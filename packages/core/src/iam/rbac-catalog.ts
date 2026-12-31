import type {
  PermissionKey,
  RoleScopeType,
  SystemRoleSlug,
} from "@meetstack/contracts";

export interface PermissionCatalogEntry {
  key: PermissionKey;
  module: string;
  description: string;
  domain?: string;
  dependencies?: PermissionKey[];
  critical?: boolean;
  delegable?: boolean;
}

export const PERMISSION_CATALOG: readonly PermissionCatalogEntry[] = [
  {
    key: "users.read",
    module: "IAM & Users",
    description: "List and inspect user accounts",
  },
  {
    key: "users.manage",
    module: "IAM & Users",
    description:
      "Create, update, activate/disable, reset password, and revoke sessions",
  },
  {
    key: "users.reset_password",
    module: "IAM & Users",
    description: "Administratively reset passwords and revoke user sessions",
    dependencies: ["users.read"],
    critical: true,
    delegable: false,
  },
  {
    key: "roles.read",
    module: "IAM & Roles",
    description: "Inspect roles and permission catalog",
  },
  {
    key: "roles.manage",
    module: "IAM & Roles",
    description:
      "Create/update/delete custom roles and manage role assignments",
  },
  {
    key: "audit.read",
    module: "Audit",
    description: "Read administrative audit logs and internal metrics",
  },
  {
    key: "settings.manage",
    module: "System",
    description: "Manage global/workspace settings, SMTP, and URLs",
  },
  {
    key: "modules.manage",
    module: "System",
    description: "Enable/disable modules, feature flags, and kill switches",
  },
  {
    key: "presentations.create",
    module: "Presentations",
    description: "Create/import presentation decks and start sessions",
  },
  {
    key: "presentations.read",
    module: "Presentations",
    description: "Read decks, session history, and configuration",
  },
  {
    key: "presentations.update",
    module: "Presentations",
    description: "Edit slides, speaker notes, and deck links",
  },
  {
    key: "presentations.delete",
    module: "Presentations",
    description: "Delete decks or end/delete sessions",
  },
  {
    key: "presentations.operate",
    module: "Presentations",
    description:
      "Operate stage: navigate, blackout, pointer, timer, links, polls",
  },
  {
    key: "presentations.moderate",
    module: "Presentations",
    description: "Moderate Q&A questions (publish, highlight, answer, dismiss)",
  },
  {
    key: "quiz.create",
    module: "Live Quiz",
    description: "Create and duplicate quizzes and questions",
  },
  {
    key: "quiz.manage",
    module: "Live Quiz",
    description: "Edit, publish, archive, delete quizzes and sessions",
  },
  {
    key: "quiz.operate",
    module: "Live Quiz",
    description: "Run live quiz sessions, reveal answers, and control podium",
  },
  {
    key: "wordcloud.manage",
    module: "Word Cloud",
    description: "Create, edit, publish, archive, and delete word clouds",
  },
  {
    key: "wordcloud.moderate",
    module: "Word Cloud",
    description: "Moderate/merge terms and control live word cloud submissions",
  },
  {
    key: "raffle.manage",
    module: "Live Draw",
    description: "Create/configure raffles and manage registrations",
  },
  {
    key: "raffle.operate",
    module: "Live Draw",
    description: "Execute CSPRNG draw and reveal winners on stage",
  },
  {
    key: "racer.manage",
    module: "Mascot Racer",
    description: "Create, edit, and delete mascot races",
  },
  {
    key: "racer.operate",
    module: "Mascot Racer",
    description: "Start ready check, race countdown, and round controls",
  },
  {
    key: "crm.manage",
    module: "CRM",
    description:
      "Access and manage CRM contacts, organizations, sponsorships, and CSV",
  },
  {
    key: "events.read",
    module: "Events",
    description: "View events, engagement channels, and session bindings",
  },
  {
    key: "events.manage",
    module: "Events",
    description:
      "Create and update events, manage lifecycle, channels, and session bindings",
  },
  {
    key: "events.operate",
    module: "Events",
    description: "Switch or deactivate active activities on event channels",
  },
  {
    key: "results.export",
    module: "Export",
    description: "Export results, leaderboards, winners, and reports",
  },
  {
    key: "public.participate",
    module: "Public",
    description:
      "Join via QR code and participate in public session interactions",
  },
] as const;

export interface SystemRoleSeed {
  slug: SystemRoleSlug;
  displayName: string;
  description: string;
  scopeType: RoleScopeType;
  permissions: readonly PermissionKey[];
}

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] =
  PERMISSION_CATALOG.map((p) => p.key);

export const ESSENTIAL_ADMIN_PERMISSIONS: readonly PermissionKey[] = [
  "users.read",
  "users.manage",
  "roles.read",
  "roles.manage",
];

export const SYSTEM_ROLE_SEEDS: readonly SystemRoleSeed[] = [
  {
    slug: "admin",
    displayName: "ADMIN",
    description:
      "Full platform administration, IAM, RBAC, settings, and modules",
    scopeType: "global",
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    slug: "organizer",
    displayName: "ORGANIZER",
    description:
      "Creates, manages, and operates event activities and exports results",
    scopeType: "workspace",
    permissions: [
      "events.read",
      "events.manage",
      "events.operate",
      "presentations.create",
      "presentations.read",
      "presentations.update",
      "presentations.delete",
      "presentations.operate",
      "presentations.moderate",
      "quiz.create",
      "quiz.manage",
      "quiz.operate",
      "wordcloud.manage",
      "wordcloud.moderate",
      "raffle.manage",
      "raffle.operate",
      "racer.manage",
      "racer.operate",
      "results.export",
      "public.participate",
    ],
  },
  {
    slug: "host",
    displayName: "HOST",
    description:
      "Operates live presentations, quizzes, raffles, and mascot races within session scope",
    scopeType: "session",
    permissions: [
      "events.read",
      "events.operate",
      "presentations.read",
      "presentations.operate",
      "presentations.moderate",
      "quiz.operate",
      "wordcloud.moderate",
      "raffle.operate",
      "racer.operate",
      "public.participate",
    ],
  },
  {
    slug: "moderator",
    displayName: "MODERATOR",
    description:
      "Moderates Q&A, word clouds, and raffle registrations within session scope",
    scopeType: "session",
    permissions: [
      "events.read",
      "presentations.read",
      "presentations.moderate",
      "wordcloud.moderate",
      "raffle.manage",
      "public.participate",
    ],
  },
  {
    slug: "viewer",
    displayName: "VIEWER",
    description: "Read-only access to presentations and result exports",
    scopeType: "workspace",
    permissions: [
      "events.read",
      "presentations.read",
      "results.export",
      "public.participate",
    ],
  },
] as const;

export const SYSTEM_ROLE_PRIORITY: readonly SystemRoleSlug[] = [
  "admin",
  "organizer",
  "host",
  "moderator",
  "viewer",
];

export const ROLE_TEMPLATES = [
  {
    slug: "mc",
    displayName: "MC",
    description: "Event master of ceremonies",
    permissions: [
      "presentations.read",
      "presentations.operate",
      "public.participate",
    ],
  },
  {
    slug: "presenter",
    displayName: "Presenter",
    description: "Presentation operator",
    permissions: [
      "presentations.read",
      "presentations.operate",
      "presentations.moderate",
    ],
  },
  {
    slug: "volunteer",
    displayName: "Volunteer",
    description: "Event support volunteer",
    permissions: ["public.participate", "results.export"],
  },
  {
    slug: "moderator",
    displayName: "Moderator",
    description: "Audience and content moderator",
    permissions: [
      "presentations.read",
      "presentations.moderate",
      "wordcloud.moderate",
      "raffle.manage",
    ],
  },
  {
    slug: "tech-operator",
    displayName: "Tech Operator",
    description: "Live technical operator",
    permissions: [
      "presentations.read",
      "presentations.operate",
      "quiz.operate",
      "raffle.operate",
      "racer.operate",
    ],
  },
] as const satisfies ReadonlyArray<{
  slug: string;
  displayName: string;
  description: string;
  permissions: readonly PermissionKey[];
}>;

/**
 * Advisory lock key used in PostgreSQL transactions to serialize mutations that
 * could deactivate, delete, or demote the last active ADMIN account.
 */
export const LAST_ADMIN_ADVISORY_LOCK_KEY = 72819401;
