import { FreeModelRegistry } from "./free-model-registry.js";
import { FreeModelMetadata } from "./types.js";

export interface ModelFailureDetails {
  message: string;
  code?: number;
  sharedProviderLimit?: boolean;
  retryAfterSeconds?: number;
}

export interface ModelSchedulerState {
  currentModelId?: string;
  availableModels: string[];
  cooldownModels: Array<{
    modelId: string;
    cooldownUntil: string;
    reason: string;
    isSharedProviderLimit: boolean;
  }>;
  isAllExhausted: boolean;
  rotationHistory: Array<{
    fromModel?: string;
    toModel?: string;
    reason: string;
    timestamp: string;
  }>;
}

export class FreeModelScheduler {
  private registry: FreeModelRegistry;
  private modelCooldowns: Map<
    string,
    {
      cooldownUntil: Date;
      reason: string;
      failureCount: number;
      isSharedProviderLimit: boolean;
    }
  > = new Map();

  private currentModelIndex: number = 0;
  private rotationHistory: Array<{
    fromModel?: string;
    toModel?: string;
    reason: string;
    timestamp: string;
  }> = [];

  private baseCooldownSeconds: number;
  private backoffMultiplier: number;
  private maxCooldownSeconds: number;

  constructor(
    registry: FreeModelRegistry,
    options: {
      baseCooldownSeconds?: number;
      backoffMultiplier?: number;
      maxCooldownSeconds?: number;
    } = {},
  ) {
    this.registry = registry;
    this.baseCooldownSeconds = options.baseCooldownSeconds ?? 60;
    this.backoffMultiplier = options.backoffMultiplier ?? 2.0;
    this.maxCooldownSeconds = options.maxCooldownSeconds ?? 3600;
  }

  public getEligibleModels(): FreeModelMetadata[] {
    return this.registry.discoverFreeModels();
  }

  public checkAndRecoverCooldowns(now: Date = new Date()): string[] {
    const recovered: string[] = [];
    for (const [modelId, details] of this.modelCooldowns.entries()) {
      if (now >= details.cooldownUntil) {
        this.modelCooldowns.delete(modelId);
        recovered.push(modelId);
      }
    }
    return recovered;
  }

  public selectNextModel(now: Date = new Date()): FreeModelMetadata | null {
    this.checkAndRecoverCooldowns(now);

    const eligible = this.getEligibleModels();
    if (eligible.length === 0) {
      return null;
    }

    const available = eligible.filter((m) => {
      const cooldown = this.modelCooldowns.get(m.id);
      return !cooldown || now >= cooldown.cooldownUntil;
    });

    if (available.length === 0) {
      return null;
    }

    if (this.currentModelIndex >= available.length) {
      this.currentModelIndex = 0;
    }

    return available[this.currentModelIndex] || null;
  }

  public recordModelFailure(
    modelId: string,
    details: ModelFailureDetails,
    now: Date = new Date(),
  ): {
    rotatedTo?: string;
    allExhausted: boolean;
    isSharedProviderLimit: boolean;
  } {
    const lowerMessage = details.message.toLowerCase();
    const isShared = Boolean(
      details.sharedProviderLimit ||
      lowerMessage.includes("shared provider limit") ||
      lowerMessage.includes("provider quota exceeded") ||
      lowerMessage.includes("account limit reached") ||
      lowerMessage.includes("global quota"),
    );

    const targetModel = this.registry.getModel(modelId);
    const provider = targetModel?.provider || modelId.split("/")[0];

    const currentFailureCount =
      (this.modelCooldowns.get(modelId)?.failureCount ?? 0) + 1;

    let cooldownSeconds = details.retryAfterSeconds;
    if (!cooldownSeconds) {
      cooldownSeconds = Math.min(
        this.baseCooldownSeconds *
          Math.pow(this.backoffMultiplier, currentFailureCount - 1),
        this.maxCooldownSeconds,
      );
      // Small jitter (+/- 10%)
      const jitter = (Math.random() * 0.2 - 0.1) * cooldownSeconds;
      cooldownSeconds = Math.round(cooldownSeconds + jitter);
    }

    const cooldownUntil = new Date(now.getTime() + cooldownSeconds * 1000);

    if (isShared) {
      const eligible = this.getEligibleModels();
      for (const m of eligible) {
        if (m.provider === provider) {
          this.modelCooldowns.set(m.id, {
            cooldownUntil,
            reason: `Limite compartilhado do provedor '${provider}': ${details.message}`,
            failureCount: currentFailureCount,
            isSharedProviderLimit: true,
          });
        }
      }
    } else {
      this.modelCooldowns.set(modelId, {
        cooldownUntil,
        reason: details.message,
        failureCount: currentFailureCount,
        isSharedProviderLimit: false,
      });
    }

    const nextModel = this.selectNextModel(now);
    const allExhausted = nextModel === null;

    this.rotationHistory.push({
      fromModel: modelId,
      toModel: nextModel?.id,
      reason: details.message,
      timestamp: now.toISOString(),
    });

    return {
      rotatedTo: nextModel?.id,
      allExhausted,
      isSharedProviderLimit: isShared,
    };
  }

  public recordModelSuccess(modelId: string): void {
    this.modelCooldowns.delete(modelId);
  }

  public isAllExhausted(now: Date = new Date()): boolean {
    return this.selectNextModel(now) === null;
  }

  public resumeModel(modelId: string): boolean {
    return this.modelCooldowns.delete(modelId);
  }

  public resumeAll(): void {
    this.modelCooldowns.clear();
    this.currentModelIndex = 0;
  }

  public getSchedulerState(now: Date = new Date()): ModelSchedulerState {
    this.checkAndRecoverCooldowns(now);
    const eligible = this.getEligibleModels();

    const available: string[] = [];
    const inCooldown: ModelSchedulerState["cooldownModels"] = [];

    for (const m of eligible) {
      const cd = this.modelCooldowns.get(m.id);
      if (cd && now < cd.cooldownUntil) {
        inCooldown.push({
          modelId: m.id,
          cooldownUntil: cd.cooldownUntil.toISOString(),
          reason: cd.reason,
          isSharedProviderLimit: cd.isSharedProviderLimit,
        });
      } else {
        available.push(m.id);
      }
    }

    const currentModel = this.selectNextModel(now);

    return {
      currentModelId: currentModel?.id,
      availableModels: available,
      cooldownModels: inCooldown,
      isAllExhausted: available.length === 0,
      rotationHistory: [...this.rotationHistory],
    };
  }
}
