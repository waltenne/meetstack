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

  constructor(config: OrchestrationConfig) {
    this.config = config;
    for (const [name, agentCfg] of Object.entries(config.agents) as [
      AgentName,
      AgentConfig,
    ][]) {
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

  public classifyError(errorInput: unknown): ErrorClassification {
    const message =
      typeof errorInput === "string"
        ? errorInput
        : errorInput instanceof Error
          ? `${errorInput.name}: ${errorInput.message}`
          : JSON.stringify(errorInput);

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
      classification.state === "QUOTA_EXHAUSTED" ||
      classification.state === "AUTH_ERROR" ||
      classification.state === "OFFLINE"
    ) {
      current.state = classification.state;
      if (classification.state === "RATE_LIMITED") {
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
    return current;
  }

  public checkRecovery(agentName: AgentName): boolean {
    const status = this.statuses.get(agentName);
    if (!status) return false;

    // Check if cooldown has elapsed for RATE_LIMITED or DEGRADED
    if (status.state === "RATE_LIMITED" && status.cooldownUntil) {
      if (Date.now() >= status.cooldownUntil.getTime()) {
        status.state = "AVAILABLE";
        status.reason = "Recuperado após término da janela de cooldown";
        status.cooldownUntil = undefined;
        status.consecutiveFailures = 0;
        this.statuses.set(agentName, status);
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
