import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  FreeModelRegistry,
  FreeModelScheduler,
  SensitiveDataFilter,
  AgentAvailabilityManager,
  CheckpointStore,
  TaskScheduler,
  parseOrchestrationConfig,
  type OrchestrationConfig,
  type FreeModelMetadata,
} from "../src/orchestration/index.js";

describe("OpenCode Free Multi-Model Orchestration & Fallback (Prompt 05)", () => {
  let tmpDir: string;
  let testConfig: OrchestrationConfig;
  let registry: FreeModelRegistry;
  let scheduler: FreeModelScheduler;
  let checkpoints: CheckpointStore;
  let availability: AgentAvailabilityManager;
  let taskScheduler: TaskScheduler;

  const getSampleModels = (): FreeModelMetadata[] => [
    {
      id: "opencode/big-pickle",
      name: "Big Pickle",
      provider: "opencode",
      status: "active",
      cost: { input: 0, output: 0, cache_read: 0, cache_write: 0 },
      tool_call: true,
      contextLimit: 200000,
      outputLimit: 128000,
      lastChecked: new Date().toISOString(),
      failureCount: 0,
    },
    {
      id: "opencode/nemotron-3-super-free",
      name: "Nemotron 3 Super Free",
      provider: "opencode",
      status: "active",
      cost: { input: 0, output: 0, cache_read: 0 },
      tool_call: true,
      contextLimit: 204800,
      outputLimit: 128000,
      lastChecked: new Date().toISOString(),
      failureCount: 0,
    },
    {
      id: "opencode/minimax-m2.5-free",
      name: "MiniMax M2.5 Free",
      provider: "opencode",
      status: "active",
      cost: { input: 0, output: 0, cache_read: 0 },
      tool_call: true,
      contextLimit: 204800,
      outputLimit: 131072,
      lastChecked: new Date().toISOString(),
      failureCount: 0,
    },
  ];

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "meetstack-opencode-test-"));
    testConfig = parseOrchestrationConfig({
      provider: "facade",
      dynamic_assignment: true,
      agents: {
        antigravity: {
          enabled: true,
          priority: 1,
          role: "orchestrator",
          agentId: "#a5",
          name: "Strut",
          cli: "agy",
        },
        codex: {
          enabled: true,
          priority: 2,
          role: "backend_database_security",
          agentId: "#a4",
          name: "Nickel",
          cli: "codex",
        },
        claude: {
          enabled: true,
          priority: 3,
          role: "architecture_review_docs",
          agentId: "#a8",
          name: "Rover",
          cli: "claude",
          model: "freellm-fallback",
          effort: "medium",
        },
        opencode: {
          enabled: true,
          priority: 4,
          role: "documentation_testing_refactor",
          agentId: "#a10",
          name: "Bit",
          cli: "opencode",
        },
      },
      availability: {
        skip_exhausted_agents: true,
        retry_after_cooldown: true,
        respect_provider_retry_after: true,
        cooldown_seconds: 60,
        max_retries: 3,
        circuit_breaker: {
          failure_threshold: 3,
          reset_timeout_seconds: 60,
        },
      },
      fallback: {
        enabled: true,
        preserve_checkpoints: true,
        allow_single_agent_execution: true,
        require_independent_review_for_critical_changes: true,
      },
      costs: {
        allow_unapproved_paid_fallback: false,
        allow_automatic_topup: false,
      },
    });

    registry = new FreeModelRegistry({
      customModels: getSampleModels(),
    });
    scheduler = new FreeModelScheduler(registry, {
      baseCooldownSeconds: 60,
      backoffMultiplier: 2.0,
      maxCooldownSeconds: 3600,
    });
    checkpoints = new CheckpointStore(path.join(tmpDir, "checkpoints.json"));
    availability = new AgentAvailabilityManager(testConfig);
    taskScheduler = new TaskScheduler(
      testConfig,
      availability,
      checkpoints,
      scheduler,
    );
  });

  // 1. OpenCode com múltiplos modelos gratuitos
  it("Cenário 1: OpenCode com múltiplos modelos gratuitos disponíveis", () => {
    const freeModels = registry.discoverFreeModels();
    expect(freeModels.length).toBeGreaterThanOrEqual(3);
    expect(
      freeModels.every((m) => m.cost?.input === 0 && m.cost?.output === 0),
    ).toBe(true);
    expect(freeModels.every((m) => m.tool_call === true)).toBe(true);
  });

  // 2. Descoberta de novo modelo gratuito
  it("Cenário 2: Descoberta dinâmica de novo modelo gratuito", () => {
    const newModel: FreeModelMetadata = {
      id: "opencode/qwen-2.5-coder-free",
      name: "Qwen 2.5 Coder Free",
      provider: "opencode",
      status: "active",
      cost: { input: 0, output: 0 },
      tool_call: true,
      contextLimit: 128000,
      lastChecked: new Date().toISOString(),
      failureCount: 0,
    };

    registry.registerModel(newModel);
    const discovered = registry.discoverFreeModels();
    expect(
      discovered.some((m) => m.id === "opencode/qwen-2.5-coder-free"),
    ).toBe(true);
  });

  // 3. Exclusão de modelo pago
  it("Cenário 3: Exclusão estrita de modelo com custo maior que zero", () => {
    const paidModel: FreeModelMetadata = {
      id: "opencode/gpt-5-premium",
      name: "GPT-5 Premium",
      provider: "opencode",
      status: "active",
      cost: { input: 2.5, output: 10 },
      tool_call: true,
      lastChecked: new Date().toISOString(),
      failureCount: 0,
    };

    registry.registerModel(paidModel);
    const evalRes = registry.evaluateModel("opencode/gpt-5-premium");
    expect(evalRes.eligible).toBe(false);
    expect(evalRes.reason).toContain("Modelo pago");

    const freeModels = registry.discoverFreeModels();
    expect(freeModels.some((m) => m.id === "opencode/gpt-5-premium")).toBe(
      false,
    );
  });

  // 4. Exclusão de modelo com preço desconhecido
  it("Cenário 4: Exclusão de modelo com preço ausente ou desconhecido", () => {
    const unknownPricingModel: FreeModelMetadata = {
      id: "opencode/mysterious-model",
      name: "Mysterious Model",
      provider: "opencode",
      status: "active",
      cost: undefined,
      tool_call: true,
      lastChecked: new Date().toISOString(),
      failureCount: 0,
    };

    registry.registerModel(unknownPricingModel);
    const evalRes = registry.evaluateModel("opencode/mysterious-model");
    expect(evalRes.eligible).toBe(false);
    expect(evalRes.reason).toContain("Preço desconhecido ou ausente");
  });

  // 5. Remoção de modelo descontinuado
  it("Cenário 5: Remoção ou desqualificação de modelo marcado como deprecated", () => {
    registry.markModelDeprecated("opencode/minimax-m2.5-free");
    const evalRes = registry.evaluateModel("opencode/minimax-m2.5-free");
    expect(evalRes.eligible).toBe(false);
    expect(evalRes.reason).toContain("descontinuado");

    const freeModels = registry.discoverFreeModels();
    expect(freeModels.some((m) => m.id === "opencode/minimax-m2.5-free")).toBe(
      false,
    );
  });

  // 6. Limite atingido no primeiro modelo
  it("Cenário 6: Limite de taxa (429) no primeiro modelo coloca-o em cooldown", () => {
    const firstModel = scheduler.selectNextModel();
    expect(firstModel).toBeDefined();

    const failureRes = scheduler.recordModelFailure(firstModel!.id, {
      message: "429 Too Many Requests - Rate limit reached",
      code: 429,
    });

    expect(failureRes.allExhausted).toBe(false);
    const state = scheduler.getSchedulerState();
    expect(state.cooldownModels.some((m) => m.modelId === firstModel!.id)).toBe(
      true,
    );
  });

  // 7. Rotação para o segundo modelo
  it("Cenário 7: Rotação automática para o segundo modelo após falha do primeiro", () => {
    const firstModel = scheduler.selectNextModel();
    scheduler.recordModelFailure(firstModel!.id, {
      message: "Rate limit reached",
    });

    const secondModel = scheduler.selectNextModel();
    expect(secondModel).toBeDefined();
    expect(secondModel!.id).not.toBe(firstModel!.id);
  });

  // 8. Limite atingido no segundo modelo
  it("Cenário 8: Limite no segundo modelo aciona rotação para o terceiro", () => {
    const model1 = scheduler.selectNextModel();
    scheduler.recordModelFailure(model1!.id, { message: "Quota 1 exceeded" });

    const model2 = scheduler.selectNextModel();
    scheduler.recordModelFailure(model2!.id, { message: "Quota 2 exceeded" });

    const model3 = scheduler.selectNextModel();
    expect(model3).toBeDefined();
    expect(model3!.id).not.toBe(model1!.id);
    expect(model3!.id).not.toBe(model2!.id);
  });

  // 9. Continuidade pelos demais modelos elegíveis
  it("Cenário 9: Continuidade da execução da tarefa pelos modelos restantes", () => {
    const taskInput = {
      taskId: "task-test-rot",
      title: "Write documentation for module",
      category: "documentation_testing_refactor" as const,
    };

    const initialAssign = taskScheduler.scheduleTask(taskInput);
    expect(initialAssign.assigned).toBe(true);
    expect(initialAssign.agent).toBe("opencode");
    const initialModel = initialAssign.model;

    const rotation = taskScheduler.handleOpenCodeModelFailure(
      "task-test-rot",
      initialModel!,
      { message: "Rate limit reached" },
      { affectedFiles: ["docs/guide.md"], summary: "Introdução escrita" },
    );

    expect(rotation.assigned).toBe(true);
    expect(rotation.agent).toBe("opencode");
    expect(rotation.model).not.toBe(initialModel);
    expect(rotation.task.affectedFiles).toContain("docs/guide.md");
    expect(rotation.task.partialResult).toBe("Introdução escrita");
  });

  // 10. Limite compartilhado pelo provedor
  it("Cenário 10: Limite compartilhado do provedor suspende todos os modelos do grupo", () => {
    const res = scheduler.recordModelFailure("opencode/big-pickle", {
      message: "Provider quota exceeded: shared account rate limit reached",
      sharedProviderLimit: true,
    });

    expect(res.isSharedProviderLimit).toBe(true);
    const state = scheduler.getSchedulerState();
    expect(state.isAllExhausted).toBe(true);
    expect(scheduler.selectNextModel()).toBeNull();
  });

  // 11. Esgotamento de todos os modelos gratuitos
  it("Cenário 11: Esgotamento de todos os modelos gratuitos do catálogo", () => {
    const eligible = scheduler.getEligibleModels();
    for (const m of eligible) {
      scheduler.recordModelFailure(m.id, { message: "Exhausted" });
    }

    expect(scheduler.isAllExhausted()).toBe(true);
    expect(scheduler.selectNextModel()).toBeNull();
  });

  // 12. Suspensão automática do OpenCode (WAITING_FOR_FREE_CAPACITY)
  it("Cenário 12: Suspensão automática do OpenCode em WAITING_FOR_FREE_CAPACITY", () => {
    const eligible = scheduler.getEligibleModels();
    for (const m of eligible) {
      scheduler.recordModelFailure(m.id, { message: "Limit reached" });
    }

    const taskInput = {
      taskId: "task-doc-01",
      title: "Generate API reference",
      category: "documentation_testing_refactor" as const,
    };

    // OpenCode should enter WAITING_FOR_FREE_CAPACITY and task is reassigned
    const result = taskScheduler.scheduleTask(taskInput);
    expect(availability.getStatus("opencode").state).toBe(
      "WAITING_FOR_FREE_CAPACITY",
    );
    // Fallback reassigned to peer agent (e.g. Claude)
    expect(result.assigned).toBe(true);
    expect(result.agent).toBe("claude");
  });

  // 13. Persistência dos checkpoints
  it("Cenário 13: Persistência de checkpoints no disco durante rotação e suspensão", () => {
    const taskInput = {
      taskId: "task-disk-check",
      title: "Write unit tests",
      category: "documentation_testing_refactor" as const,
      affectedFiles: ["packages/core/test/unit.test.ts"],
    };

    taskScheduler.scheduleTask(taskInput);
    const loaded = checkpoints.getCheckpoint("task-disk-check");
    expect(loaded).toBeDefined();
    expect(loaded?.title).toBe("Write unit tests");
    expect(loaded?.affectedFiles).toContain("packages/core/test/unit.test.ts");
  });

  // 14. Retomada após recuperação
  it("Cenário 14: Retomada após expiração de cooldown reabilita o modelo e agente", () => {
    const model = scheduler.selectNextModel();
    scheduler.recordModelFailure(model!.id, {
      message: "429 Limit",
      retryAfterSeconds: 1, // 1 second cooldown for test
    });

    expect(scheduler.selectNextModel()?.id).not.toBe(model!.id);

    // Simulate passage of time
    const future = new Date(Date.now() + 2000);
    const recovered = scheduler.checkAndRecoverCooldowns(future);
    expect(recovered).toContain(model!.id);
  });

  // 15. Preservação do contexto ao trocar modelos
  it("Cenário 15: Preservação de arquivos afetados e contexto parcial na rotação", () => {
    const taskInput = {
      taskId: "task-context-save",
      title: "Refactor utility methods",
      category: "documentation_testing_refactor" as const,
      affectedFiles: ["packages/core/src/util.ts"],
    };

    const assigned = taskScheduler.scheduleTask(taskInput);
    const rotation = taskScheduler.handleOpenCodeModelFailure(
      "task-context-save",
      assigned.model!,
      { message: "Too many tokens" },
      {
        affectedFiles: ["packages/core/src/extra.ts"],
        summary: "50% concluído",
      },
    );

    expect(rotation.task.affectedFiles).toContain("packages/core/src/util.ts");
    expect(rotation.task.affectedFiles).toContain("packages/core/src/extra.ts");
    expect(rotation.task.partialResult).toBe("50% concluído");
  });

  // 16. Ausência de duplicação de tarefas
  it("Cenário 16: Prevenção de claim duplicado para tarefa já em execução ou concluída", () => {
    const taskInput = {
      taskId: "task-no-dupe",
      title: "Single run task",
      category: "documentation_testing_refactor" as const,
    };

    const first = taskScheduler.scheduleTask(taskInput);
    expect(first.assigned).toBe(true);

    first.task.state = "RUNNING";
    checkpoints.saveCheckpoint(first.task);

    const duplicateAttempt = taskScheduler.scheduleTask(taskInput);
    expect(duplicateAttempt.assigned).toBe(false);
    expect(duplicateAttempt.reason).toContain("já está em execução");
  });

  // 17. Proibição de fallback pago
  it("Cenário 17: Proibição estrita de qualquer fallback pago ou consumo de créditos", () => {
    const taskInput = {
      taskId: "task-no-paid",
      title: "Security test",
      category: "documentation_testing_refactor" as const,
    };

    taskScheduler.scheduleTask(taskInput);

    const paidFallbackAttempt = taskScheduler.handleTaskFailure(
      "task-no-paid",
      "opencode",
      "Please add credit card or activate billing for paid tier fallback",
    );

    expect(paidFallbackAttempt.assigned).toBe(false);
    expect(paidFallbackAttempt.task.state).toBe("BLOCKED");
    expect(paidFallbackAttempt.reason).toContain("fallback pago bloqueada");
  });

  // 18. Continuidade dos demais agentes pelo Facade
  it("Cenário 18: Continuidade de Antigravity, Codex e Claude quando OpenCode está esgotado", () => {
    availability.setAgentState(
      "opencode",
      "WAITING_FOR_FREE_CAPACITY",
      "Free quota reached",
    );

    const available = availability.getAvailableAgents();
    expect(available).toContain("antigravity");
    expect(available).toContain("codex");
    expect(available).toContain("claude");
    expect(available).not.toContain("opencode");

    // Task can still be assigned to remaining agents
    const taskResult = taskScheduler.scheduleTask({
      taskId: "task-peer-run",
      title: "Backend migration review",
      category: "backend_database",
    });
    expect(taskResult.assigned).toBe(true);
    expect(taskResult.agent).toBe("codex");
  });

  // 19. Suspensão global quando todos os agentes estiverem indisponíveis
  it("Cenário 19: Suspensão global segura quando todos os 4 agentes estão indisponíveis", () => {
    availability.setAgentState("antigravity", "RATE_LIMITED");
    availability.setAgentState("codex", "QUOTA_EXHAUSTED");
    availability.setAgentState("claude", "RATE_LIMITED");
    availability.setAgentState("opencode", "WAITING_FOR_FREE_CAPACITY");

    expect(availability.getAvailableAgents().length).toBe(0);

    const result = taskScheduler.scheduleTask({
      taskId: "task-global-stall",
      title: "Global suspended task",
      category: "frontend_infra",
    });

    expect(result.assigned).toBe(false);
    expect(result.task.state).toBe("BLOCKED");
    expect(result.reason).toContain("todos os agentes estão indisponíveis");
  });

  // 20. Bloqueio de envio de dados sensíveis a modelos gratuitos
  it("Cenário 20: Bloqueio de delegação de tarefas com credenciais ou .env para OpenCode", () => {
    const sensitiveTask = {
      taskId: "task-secret-audit",
      title: "Review database secrets in .env.production",
      category: "documentation_testing_refactor" as const,
      affectedFiles: [".env.production", "packages/core/src/db.ts"],
      description:
        "Check postgres://user:password@localhost/meetstack connection string",
    };

    const safety = SensitiveDataFilter.isSafeForFreeModel(sensitiveTask);
    expect(safety.safe).toBe(false);
    expect(safety.reasons.length).toBeGreaterThan(0);

    // Scheduler must NOT assign this task to OpenCode, must route to a secure peer (Claude/Codex/Antigravity)
    const result = taskScheduler.scheduleTask(sensitiveTask);
    expect(result.assigned).toBe(true);
    expect(result.agent).not.toBe("opencode");
  });

  // 21. Catálogo oficial de 12 modelos 100% gratuitos (Prompt 05 Free Beam update)
  it("Cenário 21: Catálogo oficial de 12 modelos gratuitos autorizados com custo $0.00", () => {
    const defaultRegistry = new FreeModelRegistry();
    const freeModels = defaultRegistry.discoverFreeModels();

    expect(freeModels.length).toBe(12);

    const expectedModelIds = [
      "opencode/beam-free",
      "opencode/big-pickle",
      "opencode/deepseek-v4.1-flash-free",
      "opencode/flint-40b-free",
      "opencode/hy4-flash-free",
      "opencode/iceman-free",
      "opencode/inkling-2-small-free",
      "opencode/longcat-2.5-free",
      "opencode/mimo-v2.6-flash-free",
      "opencode/nemotron-3.5-lightning-free",
      "opencode/nemotron-3.5-super-vl-free",
      "opencode/tidepool-alpha-free",
    ];

    for (const id of expectedModelIds) {
      const evalRes = defaultRegistry.evaluateModel(id);
      expect(evalRes.eligible).toBe(true);
      expect(evalRes.model?.cost?.input).toBe(0);
      expect(evalRes.model?.cost?.output).toBe(0);
      expect(evalRes.model?.tool_call).toBe(true);
    }
  });

  // 22. Rejeição explícita do modelo pago grok-build-0.1
  it("Cenário 22: Rejeição estrita de grok-build-0.1 devido a custo diferente de zero", () => {
    const defaultRegistry = new FreeModelRegistry();
    const evalRes = defaultRegistry.evaluateModel("opencode/grok-build-0.1");

    expect(evalRes.eligible).toBe(false);
    expect(evalRes.reason).toContain("Modelo pago");
    expect(evalRes.reason).toContain("maior que zero");

    const freeModels = defaultRegistry.discoverFreeModels();
    expect(freeModels.some((m) => m.id === "opencode/grok-build-0.1")).toBe(
      false,
    );
  });
});
