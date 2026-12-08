import {
  FeatureDefinition,
  FeatureDefinitionSchema,
} from "@meetstack/contracts";

export class FeatureCycleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FeatureCycleError";
  }
}

export const DEFAULT_MEETSTACK_FEATURES: FeatureDefinition[] = [
  {
    key: "catalog",
    moduleKey: "catalog",
    parentKey: null,
    name: "Catálogo",
    description: "Central de ferramentas e módulos disponíveis no MeetStack.",
    kind: "module",
    category: "core",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: [],
    isSystemCritical: false,
    routePrefixes: ["/"],
    apiPrefixes: ["/api/tools"],
    wsNamespaces: [],
    defaultPermissions: ["read"],
    operations: ["view"],
    version: "1.0.0",
  },
  {
    key: "erp",
    moduleKey: "erp",
    parentKey: null,
    name: "ERP",
    description: "Gestão financeira, faturamento e operações administrativas.",
    kind: "module",
    category: "management",
    lifecycleStatus: "PLANNED",
    defaultAvailability: "DISABLED",
    dependencies: [],
    isSystemCritical: false,
    routePrefixes: ["/erp", "/tools/erp"],
    apiPrefixes: ["/api/erp"],
    wsNamespaces: [],
    defaultPermissions: ["read", "write"],
    operations: ["view", "create", "update"],
    version: "0.1.0",
  },
  {
    key: "crm",
    moduleKey: "crm",
    parentKey: null,
    name: "CRM",
    description:
      "Gestão de contatos, empresas, funis de relacionamento e eventos.",
    kind: "module",
    category: "management",
    lifecycleStatus: "BETA",
    defaultAvailability: "DISABLED",
    dependencies: [],
    isSystemCritical: false,
    routePrefixes: ["/tools/crm", "/crm"],
    apiPrefixes: ["/api/crm"],
    wsNamespaces: [],
    defaultPermissions: ["read", "write"],
    operations: ["view", "create", "update", "delete"],
    version: "1.0.0",
  },
  {
    key: "event_management",
    moduleKey: "event_management",
    parentKey: null,
    name: "Gestão de eventos",
    description:
      "Planejamento de agenda, credenciamento, palestrantes e salas.",
    kind: "module",
    category: "management",
    lifecycleStatus: "PLANNED",
    defaultAvailability: "DISABLED",
    dependencies: [],
    isSystemCritical: false,
    routePrefixes: ["/events", "/tools/events"],
    apiPrefixes: ["/api/events"],
    wsNamespaces: [],
    defaultPermissions: ["read", "write"],
    operations: ["view", "create"],
    version: "0.1.0",
  },
  {
    key: "live_engagement",
    moduleKey: "live_engagement",
    parentKey: null,
    name: "Engajamento ao vivo",
    description:
      "Suite de interação em tempo real para eventos e apresentações.",
    kind: "module",
    category: "live_engagement",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: [],
    isSystemCritical: false,
    routePrefixes: [
      "/tools/live-presentations",
      "/tools/raffle",
      "/tools/live-interactions",
    ],
    apiPrefixes: [],
    wsNamespaces: [],
    defaultPermissions: ["read"],
    operations: ["view"],
    version: "2.2.0",
  },
  {
    key: "presentations",
    moduleKey: "live_engagement",
    parentKey: "live_engagement",
    name: "Apresentações ao vivo",
    description:
      "Controle de slides, sincronização de telão e controle remoto.",
    kind: "submodule",
    category: "live_engagement",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: ["live_engagement"],
    isSystemCritical: false,
    routePrefixes: [
      "/tools/live-presentations",
      "/presentations",
      "/stage",
      "/remote",
    ],
    apiPrefixes: ["/api/presentations"],
    wsNamespaces: ["/presentations"],
    defaultPermissions: ["read", "write", "present"],
    operations: ["view", "create", "present", "import"],
    version: "1.2.0",
  },
  {
    key: "draws",
    moduleKey: "live_engagement",
    parentKey: "live_engagement",
    name: "Sorteios ao vivo",
    description:
      "Sorteios auditáveis com QR Code, telão e controle de participantes.",
    kind: "submodule",
    category: "live_engagement",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: ["live_engagement"],
    isSystemCritical: false,
    routePrefixes: ["/tools/raffle", "/raffle", "/draw"],
    apiPrefixes: ["/api/raffle", "/api/sessions"],
    wsNamespaces: ["/"],
    defaultPermissions: ["read", "write", "draw"],
    operations: ["view", "create", "draw"],
    version: "1.3.0",
  },
  {
    key: "mascot_racer",
    moduleKey: "live_engagement",
    parentKey: "live_engagement",
    name: "Mascot Racer",
    description:
      "Sorteio gamificado com corridas animadas de mascotes, temas e pelotões.",
    kind: "submodule",
    category: "live_engagement",
    lifecycleStatus: "BETA",
    defaultAvailability: "ENABLED",
    dependencies: ["live_engagement", "draws"],
    isSystemCritical: false,
    routePrefixes: ["/tools/mascot-racer", "/racer"],
    apiPrefixes: ["/api/mascot-racer"],
    wsNamespaces: ["/racer"],
    defaultPermissions: ["read", "write", "draw"],
    operations: ["view", "create", "race", "upload_mascot"],
    version: "0.1.0",
  },
  {
    key: "interactions",
    moduleKey: "live_engagement",
    parentKey: "live_engagement",
    name: "Interações ao vivo",
    description:
      "Central de dinâmicas ao vivo: Quizzes, Nuvem de palavras, Polls e Pulse.",
    kind: "submodule",
    category: "live_engagement",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: ["live_engagement"],
    isSystemCritical: false,
    routePrefixes: ["/tools/live-interactions", "/interactions"],
    apiPrefixes: ["/api/interactions"],
    wsNamespaces: [],
    defaultPermissions: ["read", "write"],
    operations: ["view", "create", "host"],
    version: "2.2.0",
  },
  {
    key: "quiz",
    moduleKey: "live_engagement",
    parentKey: "interactions",
    name: "Quizzes",
    description:
      "Quizzes competitivos em tempo real com ranking, timer e telão.",
    kind: "feature",
    category: "live_engagement",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: ["live_engagement", "interactions"],
    isSystemCritical: false,
    routePrefixes: ["/tools/live-interactions/quiz", "/interactions/quiz"],
    apiPrefixes: ["/api/quizzes", "/api/quiz-sessions", "/api/quiz"],
    wsNamespaces: ["/quiz"],
    defaultPermissions: ["read", "write", "host"],
    operations: ["view", "create", "publish", "host", "export"],
    version: "2.2.0",
  },
  {
    key: "quiz.analytics",
    moduleKey: "live_engagement",
    parentKey: "quiz",
    name: "Analytics de Quiz",
    description:
      "Métricas detalhadas de acertos, tempo de resposta e engajamento.",
    kind: "feature",
    category: "live_engagement",
    lifecycleStatus: "BETA",
    defaultAvailability: "ENABLED",
    dependencies: ["quiz"],
    isSystemCritical: false,
    routePrefixes: [],
    apiPrefixes: ["/api/quiz-sessions/analytics"],
    wsNamespaces: [],
    defaultPermissions: ["read"],
    operations: ["view"],
    version: "2.0.0",
  },
  {
    key: "quiz.export",
    moduleKey: "live_engagement",
    parentKey: "quiz",
    name: "Exportação de Quiz",
    description: "Exportação de quizzes e resultados em JSON/CSV.",
    kind: "operation",
    category: "live_engagement",
    lifecycleStatus: "BETA",
    defaultAvailability: "ENABLED",
    dependencies: ["quiz"],
    isSystemCritical: false,
    routePrefixes: [],
    apiPrefixes: ["/api/quizzes/export"],
    wsNamespaces: [],
    defaultPermissions: ["read", "export"],
    operations: ["export"],
    version: "2.0.0",
  },
  {
    key: "word_cloud",
    moduleKey: "live_engagement",
    parentKey: "interactions",
    name: "Nuvem de palavras",
    description:
      "Coleta e visualização em tempo real de nuvem de palavras com moderação.",
    kind: "feature",
    category: "live_engagement",
    lifecycleStatus: "BETA",
    defaultAvailability: "ENABLED",
    dependencies: ["live_engagement", "interactions"],
    isSystemCritical: false,
    routePrefixes: ["/tools/live-interactions/word-cloud", "/wordcloud"],
    apiPrefixes: ["/api/wordcloud"],
    wsNamespaces: ["/wordcloud"],
    defaultPermissions: ["read", "write", "moderate"],
    operations: ["view", "create", "host", "moderate", "export"],
    version: "2.2.0",
  },
  {
    key: "documentation",
    moduleKey: "documentation",
    parentKey: null,
    name: "Documentação",
    description: "Guias de uso, arquitetura e referência técnica do MeetStack.",
    kind: "module",
    category: "documentation",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: [],
    isSystemCritical: false,
    routePrefixes: ["/docs"],
    apiPrefixes: [],
    wsNamespaces: [],
    defaultPermissions: ["read"],
    operations: ["view"],
    version: "1.0.0",
  },
  {
    key: "settings",
    moduleKey: "settings",
    parentKey: null,
    name: "Configurações",
    description: "Preferências do sistema, tema, idioma e administração.",
    kind: "module",
    category: "administration",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: [],
    isSystemCritical: true,
    routePrefixes: ["/settings"],
    apiPrefixes: ["/api/settings"],
    wsNamespaces: [],
    defaultPermissions: ["read", "admin"],
    operations: ["view", "update"],
    version: "1.0.0",
  },
  {
    key: "feature_flags",
    moduleKey: "settings",
    parentKey: "settings",
    name: "Módulos e funcionalidades",
    description:
      "Plataforma centralizada de gerenciamento de módulos e feature flags.",
    kind: "submodule",
    category: "administration",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: ["settings"],
    isSystemCritical: true,
    routePrefixes: ["/settings/modules"],
    apiPrefixes: [
      "/api/admin/modules",
      "/api/admin/features",
      "/api/admin/workspaces",
    ],
    wsNamespaces: [],
    defaultPermissions: ["admin"],
    operations: ["view", "update", "rollback", "kill_switch"],
    version: "1.0.0",
  },
  {
    key: "auth",
    moduleKey: "auth",
    parentKey: null,
    name: "Autenticação e Acesso",
    description:
      "Identidade, capacidades do usuário e isolamento por workspace.",
    kind: "module",
    category: "administration",
    lifecycleStatus: "STABLE",
    defaultAvailability: "ENABLED",
    dependencies: [],
    isSystemCritical: true,
    routePrefixes: [],
    apiPrefixes: ["/api/me"],
    wsNamespaces: [],
    defaultPermissions: ["read"],
    operations: ["view"],
    version: "1.0.0",
  },
];

export class FeatureRegistry {
  private readonly definitions = new Map<string, FeatureDefinition>();

  constructor(
    initialDefinitions: FeatureDefinition[] = DEFAULT_MEETSTACK_FEATURES,
  ) {
    for (const def of initialDefinitions) {
      this.register(def);
    }
    this.validateNoCycles();
  }

  register(definition: FeatureDefinition): void {
    const parsed = FeatureDefinitionSchema.parse(definition);
    this.definitions.set(parsed.key, parsed);
  }

  get(key: string): FeatureDefinition | undefined {
    return this.definitions.get(key);
  }

  has(key: string): boolean {
    return this.definitions.has(key);
  }

  list(): FeatureDefinition[] {
    return Array.from(this.definitions.values());
  }

  getChildren(parentKey: string): FeatureDefinition[] {
    return this.list().filter((def) => def.parentKey === parentKey);
  }

  getDirectDependents(featureKey: string): string[] {
    return this.list()
      .filter(
        (def) =>
          def.key !== featureKey &&
          (def.parentKey === featureKey ||
            def.dependencies.includes(featureKey)),
      )
      .map((def) => def.key);
  }

  getTransitiveDependents(featureKey: string): string[] {
    const visited = new Set<string>();
    const queue = [...this.getDirectDependents(featureKey)];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      for (const next of this.getDirectDependents(current)) {
        if (!visited.has(next)) {
          queue.push(next);
        }
      }
    }

    return Array.from(visited);
  }

  getDependencyChain(featureKey: string): string[] {
    const visited = new Set<string>();
    const result: string[] = [];

    const visit = (key: string) => {
      const def = this.definitions.get(key);
      if (!def) return;
      if (def.parentKey && !visited.has(def.parentKey)) {
        visited.add(def.parentKey);
        visit(def.parentKey);
        result.push(def.parentKey);
      }
      for (const dep of def.dependencies) {
        if (!visited.has(dep)) {
          visited.add(dep);
          visit(dep);
          result.push(dep);
        }
      }
    };

    visit(featureKey);
    return result;
  }

  validateNoCycles(): void {
    const state = new Map<string, "visiting" | "visited">();

    const dfs = (key: string, trail: string[]) => {
      const currentState = state.get(key);
      if (currentState === "visiting") {
        throw new FeatureCycleError(
          `Circular feature dependency detected: ${[...trail, key].join(" -> ")}`,
        );
      }
      if (currentState === "visited") return;

      state.set(key, "visiting");
      const def = this.definitions.get(key);
      if (def) {
        const edges = new Set<string>(def.dependencies);
        if (def.parentKey) edges.add(def.parentKey);
        for (const dep of edges) {
          if (dep === key) {
            throw new FeatureCycleError(
              `Self-referencing feature dependency detected on '${key}'`,
            );
          }
          if (this.definitions.has(dep)) {
            dfs(dep, [...trail, key]);
          }
        }
      }
      state.set(key, "visited");
    };

    for (const key of this.definitions.keys()) {
      dfs(key, []);
    }
  }
}
