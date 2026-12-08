import type { CheckpointStore } from "./checkpoint-store.js";
import type {
  AgentAvailabilityState,
  AgentConfig,
  AgentName,
  OrchestrationConfig,
} from "./types.js";

export interface ErrorClassification {
  state: AgentAvailabilityState;
  reason: string;
  retryAfterSeconds?: number;
}

export interface AgentRuntimeStatus {
  state: AgentAvailabilityState;
  consecutiveFailures: number;
  lastCheckedAt: Date;
  cooldownUntil?: Date;
  reason?: string;
  retryAfterSeconds?: number;
}

export class AgentAvailabilityManager {
  private statuses: Map<AgentName, AgentRuntimeStatus> = new Map();
  private readonly config: OrchestrationConfig;
  private readonly checkpoints?: CheckpointStore;

  constructor(config: OrchestrationConfig, checkpoints?: CheckpointStore) {
    this.config = config;
    this.checkpoints = checkpoints;

    const persisted = this.checkpoints?.loadAgentStates() || {};

    for (const [name, agentCfg] of Object.entries(config.agents) as [
      AgentName,
      AgentConfig,
    ][]) {
      const saved = persisted[name];
      if (saved && saved.state) {
        const cd = saved.cooldownUntil
          ? new Date(saved.cooldownUntil)
          : undefined;
        this.statuses.set(name, {
          state: saved.state,
          consecutiveFailures: 0,
          lastCheckedAt: new Date(saved.updatedAt || Date.now()),
          cooldownUntil: cd,
          reason: saved.reason,
        });
      } else {
        this.statuses.set(name, {
          state: agentCfg.enabled ? "AVAILABLE" : "DISABLED",
          consecutiveFailures: 0,
          lastCheckedAt: new Date(),
          reason: agentCfg.enabled
            ? "Inicializado operacional"
            : "Desativado por configuração",
        });
      }
    }
  }

  public classifyError(errorInput: unknown): ErrorClassification {
    const message =
      typeof errorInput === "string"
        ? errorInput
        : errorInput instanceof Error
          ? `${errorInput.name}: ${errorInput.message}`
          : JSON.stringify(errorInput);

    // 0. OPENCODE-SPECIFIC: ALL_FREE_MODELS_EXHAUSTED / WAITING_FOR_FREE_CAPACITY
    if (
      /all free models exhausted|all_free_models_exhausted|waiting_for_free_capacity|no available free model|free quota exhausted/i.test(
        message,
      )
    ) {
      let retrySeconds = 600;
      const retryMatch = message.match(/retry(?:[-_ ]after)?[:\s=]+(\d+)/i);
      if (retryMatch && retryMatch[1]) {
        const parsed = parseInt(retryMatch[1], 10);
        if (!isNaN(parsed) && parsed > 0) {
          retrySeconds = parsed;
        }
      }
      return {
        state: "WAITING_FOR_FREE_CAPACITY",
        reason: `Todos os modelos gratuitos estão esgotados temporariamente (${message.slice(0, 120)})`,
        retryAfterSeconds: retrySeconds,
      };
    }

    // 1. RATE_LIMITED (Temporary quota or concurrency throttle)
    if (
      /429|rate_limit|rate limit|usage limit reached|too many requests|overloaded_error|529|slow down/i.test(
        message,
      )
    ) {
      let retrySeconds = this.config.availability.cooldown_seconds;
      const retryMatch = message.match(/retry(?:[-_ ]after)?[:\s=]+(\d+)/i);
      if (retryMatch && retryMatch[1]) {
        const parsed = parseInt(retryMatch[1], 10);
        if (!isNaN(parsed) && parsed > 0) {
          retrySeconds = parsed;
        }
      }
      return {
        state: "RATE_LIMITED",
        reason: `Limite temporário de requisições atingido (${message.slice(0, 120)})`,
        retryAfterSeconds: retrySeconds,
      };
    }

    // 2. QUOTA_EXHAUSTED (Exceeded monthly budget / zero balance / no credit)
    if (
      /insufficient_quota|credit balance|exceeded your current quota|out of credits|billing|quota exhausted|no_key|quota exceeded/i.test(
        message,
      )
    ) {
      return {
        state: "QUOTA_EXHAUSTED",
        reason: `Cota do provedor esgotada (${message.slice(0, 120)})`,
      };
    }

    // 3. AUTH_ERROR (401, Invalid API key, signature mismatch, token expired)
    if (
      /401|authentication_error|invalid api key|invalid_api_key|token expired|unauthorized|forbidden|403/i.test(
        message,
      )
    ) {
      return {
        state: "AUTH_ERROR",
        reason: `Falha de autenticação ou credencial inválida (${message.slice(0, 120)})`,
      };
    }

    // 4. OFFLINE (Process missing, socket error, network unreachable)
    if (
      /ECONNREFUSED|ETIMEDOUT|socket timeout|process not found|connection closed|ENOTFOUND|CLI has exited/i.test(
        message,
      )
    ) {
      return {
        state: "OFFLINE",
        reason: `Conexão ou processo inacessível (${message.slice(0, 120)})`,
      };
    }

    // 5. Inconclusive / DEGRADED
    return {
      state: "DEGRADED",
      reason: `Falha inconclusiva ou transitória (${message.slice(0, 120)})`,
    };
  }

  public recordFailure(
    agentName: AgentName,
    errorInput: unknown,
  ): AgentRuntimeStatus {
    const current = this.statuses.get(agentName) || {
      state: "AVAILABLE",
      consecutiveFailures: 0,
      lastCheckedAt: new Date(),
    };

    const classification = this.classifyError(errorInput);
    current.consecutiveFailures += 1;
    current.lastCheckedAt = new Date();
    current.reason = classification.reason;
    current.retryAfterSeconds = classification.retryAfterSeconds;

    if (
      classification.state === "RATE_LIMITED" ||
      classification.state === "MODEL_RATE_LIMITED" ||
      classification.state === "ALL_FREE_MODELS_EXHAUSTED" ||
      classification.state === "WAITING_FOR_FREE_CAPACITY" ||
      classification.state === "QUOTA_EXHAUSTED" ||
      classification.state === "AUTH_ERROR" ||
      classification.state === "OFFLINE"
    ) {
      current.state = classification.state;
      if (
        classification.state === "RATE_LIMITED" ||
        classification.state === "MODEL_RATE_LIMITED" ||
        classification.state === "WAITING_FOR_FREE_CAPACITY"
      ) {
        const cooldownMs =
          (classification.retryAfterSeconds ||
            this.config.availability.cooldown_seconds) * 1000;
        current.cooldownUntil = new Date(Date.now() + cooldownMs);
      }
    } else {
      // Degraded: Check circuit breaker threshold
      if (
        current.consecutiveFailures >=
        this.config.availability.circuit_breaker.failure_threshold
      ) {
        current.state = "RATE_LIMITED";
        const cooldownMs =
          this.config.availability.circuit_breaker.reset_timeout_seconds * 1000;
        current.cooldownUntil = new Date(Date.now() + cooldownMs);
        current.reason = `Circuit breaker acionado após ${current.consecutiveFailures} falhas consecutivas`;
      } else {
        current.state = "DEGRADED";
      }
    }

    this.statuses.set(agentName, current);
    this.checkpoints?.saveAgentState(
      agentName,
      current.state,
      current.reason,
      current.cooldownUntil,
    );
    return current;
  }

  public recordSuccess(agentName: AgentName): AgentRuntimeStatus {
    const status: AgentRuntimeStatus = {
      state: "AVAILABLE",
      consecutiveFailures: 0,
      lastCheckedAt: new Date(),
      reason: "Operação concluída com sucesso",
      cooldownUntil: undefined,
      retryAfterSeconds: undefined,
    };
    this.statuses.set(agentName, status);
    this.checkpoints?.saveAgentState(agentName, "AVAILABLE", status.reason);
    return status;
  }

  public setAgentState(
    agentName: AgentName,
    state: AgentAvailabilityState,
    reason?: string,
  ): AgentRuntimeStatus {
    const current = this.statuses.get(agentName) || {
      state: "AVAILABLE",
      consecutiveFailures: 0,
      lastCheckedAt: new Date(),
    };
    current.state = state;
    current.lastCheckedAt = new Date();
    if (reason) current.reason = reason;
    this.statuses.set(agentName, current);
    this.checkpoints?.saveAgentState(
      agentName,
      state,
      reason,
      current.cooldownUntil,
    );
    return current;
  }

  public checkRecovery(agentName: AgentName): boolean {
    const status = this.statuses.get(agentName);
    if (!status) return false;

    // Check if cooldown has elapsed for RATE_LIMITED, MODEL_RATE_LIMITED or WAITING_FOR_FREE_CAPACITY
    if (
      (status.state === "RATE_LIMITED" ||
        status.state === "MODEL_RATE_LIMITED" ||
        status.state === "WAITING_FOR_FREE_CAPACITY") &&
      status.cooldownUntil
    ) {
      if (Date.now() >= status.cooldownUntil.getTime()) {
        status.state = "AVAILABLE";
        status.reason = "Recuperado após término da janela de cooldown";
        status.cooldownUntil = undefined;
        status.consecutiveFailures = 0;
        this.statuses.set(agentName, status);
        this.checkpoints?.saveAgentState(agentName, "AVAILABLE", status.reason);
        return true;
      }
    }
    return status.state === "AVAILABLE";
  }

  public canAssign(agentName: AgentName): boolean {
    const cfg = this.config.agents[agentName];
    if (!cfg || !cfg.enabled) return false;

    const status = this.statuses.get(agentName);
    if (!status) return true;

    // Try cooldown recovery
    this.checkRecovery(agentName);

    return status.state === "AVAILABLE";
  }

  public getAvailableAgents(): AgentName[] {
    const available: AgentName[] = [];
    const entries = Object.keys(this.config.agents) as AgentName[];

    // Sort by priority (1 is highest)
    entries.sort(
      (a, b) => this.config.agents[a].priority - this.config.agents[b].priority,
    );

    for (const name of entries) {
      if (this.canAssign(name)) {
        available.push(name);
      }
    }
    return available;
  }

  public getStatus(agentName: AgentName): AgentRuntimeStatus {
    this.checkRecovery(agentName);
    return (
      this.statuses.get(agentName) || {
        state: "AVAILABLE",
        consecutiveFailures: 0,
        lastCheckedAt: new Date(),
      }
    );
  }

  public getAllStatuses(): Map<AgentName, AgentRuntimeStatus> {
    for (const name of Object.keys(this.config.agents) as AgentName[]) {
      this.checkRecovery(name);
    }
    return new Map(this.statuses);
  }
}
