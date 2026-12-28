import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  AgentAvailabilityManager,
  CheckpointStore,
  TaskScheduler,
  type OrchestrationConfig,
  type TaskCheckpoint,
} from "../src/orchestration/index.js";

const testConfig: OrchestrationConfig = {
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
      enabled: false,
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
    cooldown_seconds: 5, // Short 5s for unit test speed
    max_retries: 3,
    circuit_breaker: {
      failure_threshold: 3,
      reset_timeout_seconds: 5,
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
};

const TEST_CHECKPOINT_PATH = path.resolve(
  process.cwd(),
  ".test-orchestration-checkpoints.json",
);

describe("MeetStack Multi-Agent Orchestration & Availability Manager", () => {
  let availability: AgentAvailabilityManager;
  let checkpoints: CheckpointStore;
  let scheduler: TaskScheduler;

  beforeEach(() => {
    if (fs.existsSync(TEST_CHECKPOINT_PATH)) {
      fs.unlinkSync(TEST_CHECKPOINT_PATH);
    }
    availability = new AgentAvailabilityManager(testConfig);
    checkpoints = new CheckpointStore(TEST_CHECKPOINT_PATH);
    scheduler = new TaskScheduler(testConfig, availability, checkpoints);
  });

  afterEach(() => {
    if (fs.existsSync(TEST_CHECKPOINT_PATH)) {
      fs.unlinkSync(TEST_CHECKPOINT_PATH);
    }
  });

  // 1. Três agentes disponíveis
  it("Scenario 1: should coordinate across all 3 available agents according to specialization", () => {
    const available = availability.getAvailableAgents();
    expect(available).toHaveLength(3);
    expect(available).toEqual(["antigravity", "codex", "claude"]);

    const resFrontend = scheduler.scheduleTask({
      taskId: "task-fe-1",
      title: "Desenvolver tela do participante",
      category: "frontend_infra",
    });
    expect(resFrontend.assigned).toBe(true);
    expect(resFrontend.agent).toBe("antigravity");

    const resBackend = scheduler.scheduleTask({
      taskId: "task-be-1",
      title: "Otimizar locks de sorteio PostgreSQL",
      category: "backend_database",
    });
    expect(resBackend.assigned).toBe(true);
    expect(resBackend.agent).toBe("codex");

    const resReview = scheduler.scheduleTask({
      taskId: "task-rev-1",
      title: "Revisar ADR de segurança e arquitetura",
      category: "review_architecture_docs",
    });
    expect(resReview.assigned).toBe(true);
    expect(resReview.agent).toBe("claude");
  });

  // 2. Claude configurado com freellm-fallback e medium
  it("Scenario 2: should validate Claude configured with freellm-fallback and medium effort", () => {
    const claudeCfg = testConfig.agents.claude;
    expect(claudeCfg.model).toBe("freellm-fallback");
    expect(claudeCfg.effort).toBe("medium");
    expect(claudeCfg.cli).toBe("claude");
    expect(claudeCfg.agentId).toBe("#a8");
  });

  // 3. Codex sem limite disponível
  it("Scenario 3: should exclude rate-limited Codex and redistribute tasks to Antigravity and Claude", () => {
    // Codex hits rate limit 429
    availability.recordFailure(
      "codex",
      "429 Too Many Requests: usage limit reached",
    );
    expect(availability.canAssign("codex")).toBe(false);

    const available = availability.getAvailableAgents();
    expect(available).toEqual(["antigravity", "claude"]);

    // Backend task fallback: goes to claude (next in chain) or antigravity
    const res = scheduler.scheduleTask({
      taskId: "task-be-fallback",
      title: "Escrever endpoint de sorteio",
      category: "backend_database",
    });
    expect(res.assigned).toBe(true);
    expect(res.agent).toBe("claude");
  });

  // 4. Claude sem limite disponível
  it("Scenario 4: should exclude rate-limited Claude and redistribute review tasks to Antigravity and Codex", () => {
    // Claude hits quota exhaustion
    availability.recordFailure(
      "claude",
      "insufficient_quota: credit balance zero",
    );
    expect(availability.canAssign("claude")).toBe(false);

    const available = availability.getAvailableAgents();
    expect(available).toEqual(["antigravity", "codex"]);

    const res = scheduler.scheduleTask({
      taskId: "task-rev-fallback",
      title: "Auditoria de segurança",
      category: "review_architecture_docs",
    });
    expect(res.assigned).toBe(true);
    expect(res.agent).toBe("antigravity");
  });

  // 5. Antigravity indisponível
  it("Scenario 5: should safely redistribute frontend and orchestrator tasks when Antigravity is offline", () => {
    availability.recordFailure(
      "antigravity",
      "ECONNREFUSED: process not found",
    );
    expect(availability.canAssign("antigravity")).toBe(false);

    const available = availability.getAvailableAgents();
    expect(available).toEqual(["codex", "claude"]);

    const res = scheduler.scheduleTask({
      taskId: "task-fe-fallback",
      title: "Atualizar layout mobile",
      category: "frontend_infra",
    });
    expect(res.assigned).toBe(true);
    expect(res.agent).toBe("claude");
  });

  // 6. Dois agentes indisponíveis (apenas 1 ativo)
  it("Scenario 6: should execute sequentially when only a single agent is available", () => {
    availability.recordFailure("antigravity", "429 Too Many Requests");
    availability.recordFailure("codex", "insufficient_quota");

    const available = availability.getAvailableAgents();
    expect(available).toHaveLength(1);
    expect(available[0]).toBe("claude");

    const res = scheduler.scheduleTask({
      taskId: "task-solo-1",
      title: "Atualizar documentação e testes",
      category: "review_architecture_docs",
      requiresIndependentReview: false,
    });
    expect(res.assigned).toBe(true);
    expect(res.agent).toBe("claude");
  });

  // 7. Todos os agentes indisponíveis
  it("Scenario 7: should safely suspend execution and preserve checkpoints when all agents are unavailable", () => {
    availability.recordFailure("antigravity", "429 Too Many Requests");
    availability.recordFailure("codex", "429 Too Many Requests");
    availability.recordFailure("claude", "insufficient_quota");

    expect(availability.getAvailableAgents()).toHaveLength(0);

    const res = scheduler.scheduleTask({
      taskId: "task-blocked-all",
      title: "Nova feature crítica",
      category: "backend_database",
    });

    expect(res.assigned).toBe(false);
    expect(res.task.state).toBe("BLOCKED");
    expect(res.task.blockedReason).toContain("Nenhum agente disponível");

    // Checkpoint must be saved
    const saved = checkpoints.getCheckpoint("task-blocked-all");
    expect(saved).toBeDefined();
    expect(saved?.state).toBe("BLOCKED");
  });

  // 8. Esgotamento de limite durante uma tarefa
  it("Scenario 8: should preserve modified files and state when agent hits limit during task execution", () => {
    const init = scheduler.scheduleTask({
      taskId: "task-interrupted",
      title: "Migração de esquema Drizzle",
      category: "backend_database",
      affectedFiles: ["packages/core/src/db/schema.ts"],
    });
    expect(init.assigned).toBe(true);
    expect(init.agent).toBe("codex");

    // During execution, Codex fails with 429
    const failureRes = scheduler.handleTaskFailure(
      "task-interrupted",
      "codex",
      "429 Rate limit exceeded",
      {
        affectedFiles: ["packages/core/drizzle/0002_migration.sql"],
        summary: "Migration SQL criada parcialmente antes do erro",
      },
    );

    expect(failureRes.assigned).toBe(true);
    expect(failureRes.agent).toBe("claude"); // Preserves backend review specialization
    expect(failureRes.task.previousAgents).toContain("codex");
    expect(failureRes.task.affectedFiles).toEqual([
      "packages/core/src/db/schema.ts",
      "packages/core/drizzle/0002_migration.sql",
    ]);
    expect(failureRes.task.partialResult).toContain("Migration SQL criada");
  });

  // 9. Handoff para outro agente
  it("Scenario 9: should generate structured handoff payload when transferring task", () => {
    scheduler.scheduleTask({
      taskId: "task-handoff-test",
      title: "Configurar Nginx no Docker",
      category: "frontend_infra",
    });

    const handoff = scheduler.handleTaskFailure(
      "task-handoff-test",
      "antigravity",
      "429 Slow down",
      {
        affectedFiles: ["apps/web/nginx.conf"],
        summary: "Proxy configurado, pendente teste de cache",
      },
    );

    expect(handoff.assigned).toBe(true);
    expect(handoff.handoffContext).toContain("[Handoff Automático]");
    expect(handoff.handoffContext).toContain("apps/web/nginx.conf");
  });

  // 10. Recuperação após cooldown
  it("Scenario 10: should restore rate-limited agent to AVAILABLE after cooldown window elapses", () => {
    // Put antigravity in rate limit with 1s cooldown
    availability.recordFailure("antigravity", "429: retry-after=1");
    expect(availability.canAssign("antigravity")).toBe(false);

    // Fast-forward cooldown artificially
    const status = availability.getStatus("antigravity");
    status.cooldownUntil = new Date(Date.now() - 100); // 100ms in the past

    // Check recovery
    expect(availability.canAssign("antigravity")).toBe(true);
    expect(availability.getStatus("antigravity").state).toBe("AVAILABLE");
  });

  // 11. Diferenciação entre rate limit e falha de autenticação
  it("Scenario 11: should strictly differentiate RATE_LIMITED from AUTH_ERROR", () => {
    const rateLimitClass = availability.classifyError(
      "Error 429: Rate limit hit",
    );
    expect(rateLimitClass.state).toBe("RATE_LIMITED");
    expect(rateLimitClass.retryAfterSeconds).toBeDefined();

    const authErrorClass = availability.classifyError(
      "401 Unauthorized: invalid_api_key",
    );
    expect(authErrorClass.state).toBe("AUTH_ERROR");
    expect(authErrorClass.retryAfterSeconds).toBeUndefined();

    // Verify status tracking
    availability.recordFailure("codex", "401 Invalid API token");
    expect(availability.getStatus("codex").state).toBe("AUTH_ERROR");
  });

  // 12. Bloqueio de fallback pago não autorizado
  it("Scenario 12: should strictly block unapproved paid fallback attempts", () => {
    scheduler.scheduleTask({
      taskId: "task-paid-attempt",
      title: "Tentativa com modelo pago",
      category: "backend_database",
    });

    const result = scheduler.handleTaskFailure(
      "task-paid-attempt",
      "codex",
      "Billing required: add payment method to continue",
    );

    expect(result.assigned).toBe(false);
    expect(result.task.state).toBe("BLOCKED");
    expect(result.reason).toContain(
      "bloqueada estritamente pela política de custos",
    );
  });

  // 13. Prevenção de execução duplicada
  it("Scenario 13: should prevent concurrent or duplicate execution of running/completed tasks", () => {
    scheduler.scheduleTask({
      taskId: "task-dedup",
      title: "Task única",
      category: "frontend_infra",
    });

    // Manually mark running
    const task = checkpoints.getCheckpoint("task-dedup")!;
    task.state = "RUNNING";
    checkpoints.saveCheckpoint(task);

    // Second schedule attempt must be rejected
    const dupRes = scheduler.scheduleTask({
      taskId: "task-dedup",
      title: "Task única repetida",
      category: "frontend_infra",
    });

    expect(dupRes.assigned).toBe(false);
    expect(dupRes.reason).toContain("já está em execução");
  });

  // 14. Continuidade após reinício do orquestrador
  it("Scenario 14: should persist and reload checkpoints after orchestrator restart", () => {
    const task: TaskCheckpoint = {
      taskId: "task-persisted",
      title: "Sincronização de Estado",
      state: "ASSIGNED",
      assignedAgent: "codex",
      affectedFiles: ["packages/core/src/state.ts"],
      dependencies: [],
      requiresIndependentReview: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    checkpoints.saveCheckpoint(task);

    // Create brand new CheckpointStore instance pointing to the same file
    const reloadedStore = new CheckpointStore(TEST_CHECKPOINT_PATH);
    const loaded = reloadedStore.getCheckpoint("task-persisted");

    expect(loaded).toBeDefined();
    expect(loaded?.taskId).toBe("task-persisted");
    expect(loaded?.assignedAgent).toBe("codex");
    expect(loaded?.affectedFiles).toContain("packages/core/src/state.ts");
  });

  // 15. Revisão cruzada com dois ou mais agentes
  it("Scenario 15: should support cross-review by an independent agent and forbid self-review", () => {
    scheduler.scheduleTask({
      taskId: "task-cross-review",
      title: "Refatoração de concorrência",
      category: "backend_database",
      requiresIndependentReview: true,
    });

    // Codex was assigned
    // Attempt self-review by Codex -> must be rejected
    expect(() => {
      scheduler.submitReview("task-cross-review", "codex", true);
    }).toThrow(/Não é permitida a auto-revisão/);

    // Independent review by Claude -> approved
    const reviewed = scheduler.submitReview(
      "task-cross-review",
      "claude",
      true,
      "Arquitetura verificada e aprovada",
    );
    expect(reviewed.state).toBe("VALIDATED");
    expect(reviewed.reviewedBy).toBe("claude");

    // Now task can be completed
    const completed = scheduler.completeTask("task-cross-review", {
      passed: true,
      testCount: 15,
    });
    expect(completed.state).toBe("COMPLETED");
  });

  // 16. Bloqueio de homologação crítica sem revisão independente
  it("Scenario 16: should block completion of critical tasks when only 1 agent is available and peer review is missing", () => {
    // Only 1 agent available
    availability.recordFailure("codex", "429 Too Many Requests");
    availability.recordFailure("claude", "429 Too Many Requests");

    scheduler.scheduleTask({
      taskId: "task-critical-unreviewed",
      title: "Alteração de transações críticas",
      category: "frontend_infra",
      requiresIndependentReview: true,
    });

    // Try to complete without peer review
    const result = scheduler.completeTask("task-critical-unreviewed", {
      passed: true,
      testCount: 10,
    });

    expect(result.state).toBe("BLOCKED");
    expect(result.blockedReason).toContain(
      "não possui aprovação de revisão independente",
    );
  });

  it("Scenario 17: should block completion when provided evidence failed", () => {
    scheduler.scheduleTask({
      taskId: "task-failed-evidence",
      title: "Executar quality gates",
      category: "documentation_testing_refactor",
    });

    const result = scheduler.completeTask("task-failed-evidence", {
      passed: false,
      testCount: 2,
    });

    expect(result.state).toBe("BLOCKED");
    expect(result.testEvidence?.passed).toBe(false);
    expect(result.blockedReason).toContain("testes ou gates");
  });
});
