import fs from "fs";
import os from "os";
import path from "path";
import { FreeModelMetadata } from "./types.js";

export interface ModelEvaluationResult {
  modelId: string;
  eligible: boolean;
  reason: string;
  model?: FreeModelMetadata;
}

interface RawCatalogModel {
  name?: string;
  status?: string;
  cost?: {
    input?: number;
    output?: number;
    cache_read?: number;
    cache_write?: number;
  };
  tool_call?: boolean;
  limit?: {
    context?: number;
    output?: number;
  };
}

export class FreeModelRegistry {
  private models: Map<string, FreeModelMetadata> = new Map();
  private allowedProviders: Set<string>;
  private lastChecked: string;
  private catalogPath: string;

  constructor(
    options: {
      allowedProviders?: string[];
      catalogPath?: string;
      customModels?: FreeModelMetadata[];
    } = {},
  ) {
    this.allowedProviders = new Set(options.allowedProviders ?? ["opencode"]);
    this.catalogPath =
      options.catalogPath ??
      path.join(os.homedir(), ".cache", "opencode", "models.json");
    this.lastChecked = new Date().toISOString();

    if (options.customModels && options.customModels.length > 0) {
      for (const m of options.customModels) {
        this.models.set(m.id, m);
      }
    } else {
      this.loadFromCatalog();
    }
  }

  public loadFromCatalog(): void {
    this.lastChecked = new Date().toISOString();
    this.seedDefaultFallbackModels();

    try {
      if (!fs.existsSync(this.catalogPath)) {
        return;
      }

      const content = fs.readFileSync(this.catalogPath, "utf8");
      const catalog = JSON.parse(content);

      for (const providerId of this.allowedProviders) {
        const providerData = catalog[providerId];
        if (!providerData || !providerData.models) continue;

        for (const [rawModelId, rawModel] of Object.entries<RawCatalogModel>(
          providerData.models,
        )) {
          const fullId = `${providerId}/${rawModelId}`;
          const existing = this.models.get(fullId);
          if (existing) {
            if (rawModel.cost) {
              existing.cost = {
                input: Number(rawModel.cost.input),
                output: Number(rawModel.cost.output),
                cache_read: rawModel.cost.cache_read
                  ? Number(rawModel.cost.cache_read)
                  : undefined,
                cache_write: rawModel.cost.cache_write
                  ? Number(rawModel.cost.cache_write)
                  : undefined,
              };
            }
            if (rawModel.status) {
              existing.status =
                rawModel.status === "deprecated"
                  ? "deprecated"
                  : rawModel.status === "locked"
                    ? "locked"
                    : "active";
            }
            if (rawModel.limit) {
              existing.contextLimit =
                rawModel.limit.context ?? existing.contextLimit;
              existing.outputLimit =
                rawModel.limit.output ?? existing.outputLimit;
            }
            if (typeof rawModel.tool_call === "boolean") {
              existing.tool_call = rawModel.tool_call;
            }
          }
        }
      }
    } catch {
      // Falha ao ler catálogo preserva modelos padrão pré-carregados
    }
  }

  private seedDefaultFallbackModels(): void {
    const knownModels: FreeModelMetadata[] = [
      {
        id: "opencode/beam-free",
        name: "Beam Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 200000,
        outputLimit: 128000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/big-pickle",
        name: "Big Pickle",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0, cache_write: 0 },
        tool_call: true,
        contextLimit: 200000,
        outputLimit: 128000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/deepseek-v4.1-flash-free",
        name: "DeepSeek V4.1 Flash Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 160000,
        outputLimit: 64000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/flint-40b-free",
        name: "Flint 40B Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 131072,
        outputLimit: 32000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/hy4-flash-free",
        name: "Hy4 flash Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 256000,
        outputLimit: 64000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/iceman-free",
        name: "Iceman Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 128000,
        outputLimit: 32000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/inkling-2-small-free",
        name: "Inkling 2 Small Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0, cache_write: 0 },
        tool_call: true,
        contextLimit: 131072,
        outputLimit: 32000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/longcat-2.5-free",
        name: "LongCat 2.5 Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 256000,
        outputLimit: 64000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/mimo-v2.6-flash-free",
        name: "MiMo-V2.6-Flash Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 204800,
        outputLimit: 64000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/nemotron-3.5-lightning-free",
        name: "Nemotron 3.5 Lightning Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 204800,
        outputLimit: 128000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/nemotron-3.5-super-vl-free",
        name: "Nemotron 3.5 Super VL Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 204800,
        outputLimit: 128000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/tidepool-alpha-free",
        name: "Tidepool Alpha Free",
        provider: "opencode",
        status: "active",
        cost: { input: 0, output: 0, cache_read: 0 },
        tool_call: true,
        contextLimit: 131072,
        outputLimit: 32000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
      {
        id: "opencode/grok-build-0.1",
        name: "Grok Build 0.1",
        provider: "opencode",
        status: "active",
        cost: { input: 1.0, output: 2.0, cache_read: 0.2 },
        tool_call: true,
        contextLimit: 128000,
        outputLimit: 32000,
        lastChecked: this.lastChecked,
        failureCount: 0,
      },
    ];

    for (const m of knownModels) {
      this.models.set(m.id, m);
    }
  }

  public evaluateModel(modelId: string): ModelEvaluationResult {
    const model = this.models.get(modelId);
    if (!model) {
      return {
        modelId,
        eligible: false,
        reason:
          "Modelo inexistente ou não encontrado no catálogo do provedor autorizado.",
      };
    }

    if (!this.allowedProviders.has(model.provider)) {
      return {
        modelId,
        eligible: false,
        reason: `Provedor '${model.provider}' não está na allowlist de provedores gratuitos autorizados.`,
        model,
      };
    }

    if (model.status === "deprecated") {
      return {
        modelId,
        eligible: false,
        reason:
          "Modelo descontinuado (deprecated) pelo catálogo oficial do OpenCode.",
        model,
      };
    }

    if (model.status === "locked") {
      return {
        modelId,
        eligible: false,
        reason: "Modelo bloqueado temporariamente pelo serviço.",
        model,
      };
    }

    if (!model.cost) {
      return {
        modelId,
        eligible: false,
        reason:
          "Preço desconhecido ou ausente no catálogo; política FREE_ONLY rejeita precificação não confirmada.",
        model,
      };
    }

    if (model.cost.input !== 0 || model.cost.output !== 0) {
      return {
        modelId,
        eligible: false,
        reason: `Modelo pago: custo de entrada ($${model.cost.input}) ou saída ($${model.cost.output}) é maior que zero.`,
        model,
      };
    }

    if (!model.tool_call) {
      return {
        modelId,
        eligible: false,
        reason:
          "Modelo não suporta tool calling (ferramentas obrigatórias para agentes de código).",
        model,
      };
    }

    return {
      modelId,
      eligible: true,
      reason:
        "Modelo 100% gratuito (custo 0), ativo, com suporte a tool calls e pertencente a provedor autorizado.",
      model,
    };
  }

  public discoverFreeModels(): FreeModelMetadata[] {
    const eligible: FreeModelMetadata[] = [];
    for (const modelId of this.models.keys()) {
      const evaluation = this.evaluateModel(modelId);
      if (evaluation.eligible && evaluation.model) {
        eligible.push(evaluation.model);
      }
    }

    return eligible.sort((a, b) => {
      const contextA = a.contextLimit || 0;
      const contextB = b.contextLimit || 0;
      return contextB - contextA;
    });
  }

  public getInitialCandidatesEvaluation(): Record<
    string,
    ModelEvaluationResult
  > {
    const candidates = [
      "opencode/beam-free",
      "opencode/big-pickle",
      "opencode/deepseek-v4.1-flash-free",
      "opencode/flint-40b-free",
      "opencode/grok-build-0.1",
      "opencode/hy4-flash-free",
      "opencode/iceman-free",
      "opencode/inkling-2-small-free",
      "opencode/longcat-2.5-free",
      "opencode/mimo-v2.6-flash-free",
      "opencode/nemotron-3.5-lightning-free",
      "opencode/nemotron-3.5-super-vl-free",
      "opencode/tidepool-alpha-free",
    ];

    const results: Record<string, ModelEvaluationResult> = {};
    for (const candidate of candidates) {
      results[candidate] = this.evaluateModel(candidate);
    }
    return results;
  }

  public registerModel(model: FreeModelMetadata): void {
    this.models.set(model.id, model);
  }

  public removeModel(modelId: string): boolean {
    return this.models.delete(modelId);
  }

  public markModelDeprecated(modelId: string): void {
    const m = this.models.get(modelId);
    if (m) {
      m.status = "deprecated";
    }
  }

  public getModel(modelId: string): FreeModelMetadata | undefined {
    return this.models.get(modelId);
  }

  public getAllModels(): FreeModelMetadata[] {
    return Array.from(this.models.values());
  }

  public getLastChecked(): string {
    return this.lastChecked;
  }
}
