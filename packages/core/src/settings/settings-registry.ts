import {
  SettingsRegistryItem,
  SettingsRegistryItemSchema,
} from "@meetstack/contracts";

export const DEFAULT_SETTINGS_REGISTRY: SettingsRegistryItem[] = [
  // User — General
  {
    key: "user.defaultRoute",
    category: "general",
    scope: "USER",
    type: "enum",
    defaultValue: "catalog",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Página inicial preferida",
    description: "Define qual área é aberta ao iniciar o MeetStack.",
    searchKeywords: [
      "inicio",
      "home",
      "catalogo",
      "rota",
      "default route",
      "start",
    ],
  },
  {
    key: "user.sidebarBehavior",
    category: "general",
    scope: "USER",
    type: "enum",
    defaultValue: "adaptive",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Comportamento da sidebar",
    description:
      "Controla se a navegação lateral inicia expandida, recolhida ou adaptativa.",
    searchKeywords: ["sidebar", "menu", "navegacao", "recolhida", "expandida"],
  },
  // User — Appearance
  {
    key: "user.theme",
    category: "accessibility",
    scope: "USER",
    type: "enum",
    defaultValue: "dark",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Tema da interface",
    description:
      "Escolha entre modo claro, escuro ou acompanhar o sistema operacional.",
    searchKeywords: [
      "tema",
      "dark mode",
      "light mode",
      "claro",
      "escuro",
      "sistema",
      "theme",
    ],
  },
  {
    key: "user.density",
    category: "appearance",
    scope: "USER",
    type: "enum",
    defaultValue: "comfortable",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Densidade visual",
    description:
      "Ajusta espaçamento, padding e altura de linhas dos componentes.",
    searchKeywords: [
      "densidade",
      "compacto",
      "confortavel",
      "espacoso",
      "density",
      "spacing",
    ],
  },
  {
    key: "user.motion",
    category: "appearance",
    scope: "USER",
    type: "enum",
    defaultValue: "system",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Animações da interface",
    description:
      "Habilita transições suaves, movimento reduzido ou preferência do sistema.",
    searchKeywords: ["animacoes", "motion", "reduced motion", "transicoes"],
  },

  // User — Language & Region
  {
    key: "user.language",
    category: "language",
    scope: "USER",
    type: "enum",
    defaultValue: "pt-BR",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Idioma da interface",
    description: "Altera imediatamente o idioma exibido no MeetStack.",
    searchKeywords: [
      "idioma",
      "language",
      "portugues",
      "ingles",
      "english",
      "pt-br",
      "en",
    ],
  },
  {
    key: "user.timezone",
    category: "language",
    scope: "USER",
    type: "enum",
    defaultValue: "America/Sao_Paulo",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Fuso horário",
    description: "Timezone IANA utilizado para exibição de datas e eventos.",
    searchKeywords: ["fuso", "horario", "timezone", "iana", "sao paulo", "utc"],
  },
  {
    key: "user.dateFormat",
    category: "language",
    scope: "USER",
    type: "enum",
    defaultValue: "DD/MM/YYYY",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Formato de data",
    description: "Define a ordem de dia, mês e ano exibida na interface.",
    searchKeywords: ["data", "formato", "date"],
  },
  {
    key: "user.timeFormat",
    category: "language",
    scope: "USER",
    type: "enum",
    defaultValue: "24h",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Formato de hora",
    description: "Define a exibição do relógio em 24 ou 12 horas.",
    searchKeywords: ["hora", "formato", "24h", "12h", "time"],
  },

  // User — Accessibility
  {
    key: "user.highContrast",
    category: "accessibility",
    scope: "USER",
    type: "boolean",
    defaultValue: false,
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Contraste elevado",
    description: "Aumenta o contraste de bordas, textos e estados de foco.",
    searchKeywords: [
      "contraste",
      "acessibilidade",
      "wcag",
      "high contrast",
      "a11y",
    ],
  },
  {
    key: "user.textScale",
    category: "accessibility",
    scope: "USER",
    type: "enum",
    defaultValue: "md",
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "user-profile",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Escala de texto",
    description:
      "Ajusta o tamanho base da tipografia para melhor legibilidade.",
    searchKeywords: [
      "texto",
      "fonte",
      "tamanho",
      "escala",
      "text scale",
      "zoom",
    ],
  },
  // Workspace Settings (Admin)
  {
    key: "workspace.profile",
    category: "workspace",
    scope: "WORKSPACE",
    type: "string",
    defaultValue: "MeetStack Workspace",
    requiredPermissions: ["admin"],
    requiredFeature: null,
    persistenceStrategy: "workspace-config",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Perfil do workspace",
    description: "Nome, descrição e identidade visual do workspace.",
    searchKeywords: [
      "workspace",
      "organizacao",
      "identidade",
      "branding",
      "cor",
    ],
  },

  // System Administration
  {
    key: "system.modules",
    category: "modules",
    scope: "SYSTEM",
    type: "action",
    defaultValue: null,
    requiredPermissions: ["admin"],
    requiredFeature: "feature_flags",
    persistenceStrategy: "system-config",
    editable: true,
    requiresRestart: false,
    sensitive: false,
    title: "Módulos e funcionalidades",
    description:
      "Gerencie disponibilidade, testes internos, manutenção, CRM, ERP e kill switch.",
    searchKeywords: [
      "modulos",
      "feature flags",
      "crm",
      "erp",
      "quiz",
      "word cloud",
      "kill switch",
    ],
  },
  {
    key: "system.infrastructure",
    category: "infrastructure",
    scope: "RUNTIME",
    type: "readonly",
    defaultValue: null,
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "environment",
    editable: false,
    requiresRestart: true,
    sensitive: false,
    title: "Infraestrutura e serviços locais",
    description:
      "Monitoramento em tempo real de Fastify API, PostgreSQL, Redis, RustFS e modo Local-First.",
    searchKeywords: [
      "infraestrutura",
      "health",
      "postgres",
      "postgresql",
      "redis",
      "rustfs",
      "storage",
      "local-first",
      "latency",
    ],
  },
  {
    key: "system.security",
    category: "security",
    scope: "SYSTEM",
    type: "readonly",
    defaultValue: null,
    requiredPermissions: ["admin"],
    requiredFeature: "settings",
    persistenceStrategy: "system-config",
    editable: false,
    requiresRestart: false,
    sensitive: false,
    title: "Segurança e políticas de acesso",
    description:
      "Isolamento por workspace, proteção de módulos críticos e regras de autenticação.",
    searchKeywords: [
      "seguranca",
      "rbac",
      "permissoes",
      "politicas",
      "security",
      "access",
    ],
  },
  {
    key: "system.audit",
    category: "audit",
    scope: "SYSTEM",
    type: "readonly",
    defaultValue: null,
    requiredPermissions: ["admin"],
    requiredFeature: "feature_flags",
    persistenceStrategy: "system-config",
    editable: false,
    requiresRestart: false,
    sensitive: false,
    title: "Auditoria e atividades",
    description:
      "Registro imutável de alterações administrativas de módulos e configurações.",
    searchKeywords: ["auditoria", "logs", "historico", "rollback", "audit"],
  },
  {
    key: "system.about",
    category: "about",
    scope: "RUNTIME",
    type: "readonly",
    defaultValue: null,
    requiredPermissions: [],
    requiredFeature: null,
    persistenceStrategy: "environment",
    editable: false,
    requiresRestart: false,
    sensitive: false,
    title: "Sobre o MeetStack",
    description:
      "Versão, ambiente, arquitetura e diagnóstico sanitizado para suporte.",
    searchKeywords: [
      "sobre",
      "versao",
      "about",
      "changelog",
      "licencas",
      "diagnostico",
    ],
  },
];

export class SettingsRegistry {
  private readonly items = new Map<string, SettingsRegistryItem>();

  constructor(
    initialItems: SettingsRegistryItem[] = DEFAULT_SETTINGS_REGISTRY,
  ) {
    for (const item of initialItems) {
      const parsed = SettingsRegistryItemSchema.parse(item);
      this.items.set(parsed.key, parsed);
    }
  }

  listAll(): SettingsRegistryItem[] {
    return Array.from(this.items.values());
  }

  listForCaller(
    options: {
      role?: string;
      isFeatureAllowed?: (featureKey: string) => boolean;
    } = {},
  ): SettingsRegistryItem[] {
    const isAdmin = options.role === "admin";
    return this.listAll().filter((item) => {
      if (item.sensitive) return false;
      if (item.requiredPermissions.includes("admin") && !isAdmin) return false;
      if (
        item.requiredFeature &&
        options.isFeatureAllowed &&
        !options.isFeatureAllowed(item.requiredFeature)
      ) {
        return false;
      }
      return true;
    });
  }
}
