import type { AgentAvailabilityManager } from "./agent-availability-manager.js";
import type { CheckpointStore } from "./checkpoint-store.js";
import type {
  AgentName,
  OrchestrationConfig,
  TaskCheckpoint,
} from "./types.js";

export interface TaskInput {
  taskId: string;
  title: string;
  category: "frontend_infra" | "backend_database" | "review_architecture_docs";
  affectedFiles?: string[];
  dependencies?: string[];
  requiresIndependentReview?: boolean;
}

export interface AssignmentResult {
  assigned: boolean;
  agent?: AgentName;
  task: TaskCheckpoint;
  handoffContext?: string;
  reason: string;
}

export class TaskScheduler {
  private readonly config: OrchestrationConfig;
  private readonly availability: AgentAvailabilityManager;
  private readonly checkpoints: CheckpointStore;

  constructor(
    config: OrchestrationConfig,
    availability: AgentAvailabilityManager,
    checkpoints: CheckpointStore,
  ) {
    this.config = config;
    this.availability = availability;
    this.checkpoints = checkpoints;
  }

  /**
   * Determine preferred agent based on task category specialization
   */
  public getPreferredAgent(category: TaskInput["category"]): AgentName {
    switch (category) {
      case "frontend_infra":
        return "antigravity";
      case "backend_database":
        return "codex";
      case "review_architecture_docs":
        return "claude";
      default:
        return "antigravity";
    }
  }

  /**
   * Get fallback sequence based on category
   */
  public getFallbackChain(preferred: AgentName): AgentName[] {
    if (preferred === "antigravity") return ["antigravity", "claude", "codex"];
    if (preferred === "codex") return ["codex", "claude", "antigravity"];
    return ["claude", "antigravity", "codex"];
  }

  /**
   * Schedule or assign a task based on available agents
   */
  public scheduleTask(input: TaskInput): AssignmentResult {
    // Check if task exists in checkpoints to avoid duplicate execution
    let task = this.checkpoints.getCheckpoint(input.taskId);
    if (!task) {
      task = {
        taskId: input.taskId,
        title: input.title,
        state: "PENDING",
        affectedFiles: input.affectedFiles || [],
        dependencies: input.dependencies || [],
        requiresIndependentReview: Boolean(input.requiresIndependentReview),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } else if (task.state === "RUNNING") {
      return {
        assigned: false,
        task,
        reason: `Tarefa já está em execução pelo agente ${task.assignedAgent}`,
      };
    } else if (task.state === "COMPLETED") {
      return {
        assigned: false,
        task,
        reason: "Tarefa já foi concluída anteriormente",
      };
    }

    const available = this.availability.getAvailableAgents();

    // 0 agents available: Suspend safely
    if (available.length === 0) {
      task.state = "BLOCKED";
      task.blockedReason =
        "Nenhum agente disponível no momento (limites esgotados ou offline)";
      this.checkpoints.saveCheckpoint(task);
      return {
        assigned: false,
        task,
        reason: "Execução suspensa: todos os agentes estão indisponíveis",
      };
    }

    // Determine target agent
    const preferred = this.getPreferredAgent(input.category);
    const chain = this.getFallbackChain(preferred);

    let selectedAgent: AgentName | undefined = chain.find((agent) =>
      available.includes(agent),
    );

    if (!selectedAgent && available.length > 0) {
      selectedAgent = available[0];
    }

    if (!selectedAgent) {
      task.state = "WAITING_FOR_CAPACITY";
      task.blockedReason = "Aguardando capacidade de agente compatível";
      this.checkpoints.saveCheckpoint(task);
      return {
        assigned: false,
        task,
        reason: "Nenhum agente compatível disponível na fila",
      };
    }

    // Single agent execution constraint check
    if (
      available.length === 1 &&
      input.requiresIndependentReview &&
      task.state === "REVIEW"
    ) {
      task.state = "WAITING_FOR_CAPACITY";
      task.blockedReason =
        "Homologação bloqueada: tarefa crítica requer revisão independente e há apenas 1 agente ativo";
      this.checkpoints.saveCheckpoint(task);
      return {
        assigned: false,
        task,
        reason: task.blockedReason,
      };
    }

    // Assign
    task.state = "ASSIGNED";
    task.assignedAgent = selectedAgent;
    this.checkpoints.saveCheckpoint(task);

    return {
      assigned: true,
      agent: selectedAgent,
      task,
      reason: `Tarefa atribuída a ${selectedAgent} (${available.length} agentes disponíveis)`,
    };
  }

  /**
   * Handle failure or rate-limiting during task execution (Automatic Fallback)
   */
  public handleTaskFailure(
    taskId: string,
    failingAgent: AgentName,
    error: unknown,
    partialResult?: { affectedFiles?: string[]; summary?: string },
  ): AssignmentResult {
    const task = this.checkpoints.getCheckpoint(taskId);
    if (!task) {
      throw new Error(`Tarefa ${taskId} não encontrada nos checkpoints`);
    }

    // Check cost policy enforcement: Reject any paid fallback
    if (this.config.costs.allow_unapproved_paid_fallback === false) {
      const errStr = String(error);
      if (/billing|add payment|credit card|paid tier/i.test(errStr)) {
        task.state = "BLOCKED";
        task.blockedReason =
          "Tentativa de fallback pago bloqueada estritamente pela política de custos";
        this.checkpoints.saveCheckpoint(task);
        return {
          assigned: false,
          task,
          reason: task.blockedReason,
        };
      }
    }

    // Record agent failure
    this.availability.recordFailure(failingAgent, error);

    // Preserve task state and partial progress
    if (partialResult?.affectedFiles) {
      task.affectedFiles = Array.from(
        new Set([...task.affectedFiles, ...partialResult.affectedFiles]),
      );
    }
    if (partialResult?.summary) {
      task.partialResult = partialResult.summary;
    }

    task.previousAgents = Array.from(
      new Set([...(task.previousAgents || []), failingAgent]),
    );
    task.state = "REASSIGNING";
    this.checkpoints.saveCheckpoint(task);

    // Look for substitute
    const available = this.availability
      .getAvailableAgents()
      .filter((a) => a !== failingAgent);

    if (available.length === 0) {
      task.state = "BLOCKED";
      task.blockedReason = `Agente ${failingAgent} falhou e não há substitutos disponíveis`;
      this.checkpoints.saveCheckpoint(task);
      return {
        assigned: false,
        task,
        reason: task.blockedReason,
      };
    }

    // Pick substitute
    const substitute = available[0];
    task.state = "ASSIGNED";
    task.assignedAgent = substitute;
    this.checkpoints.saveCheckpoint(task);

    const handoffContext = `[Handoff Automático] Transferência da tarefa ${task.taskId} de ${failingAgent} para ${substitute}. Arquivos alterados até aqui: ${task.affectedFiles.join(", ") || "nenhum"}. Resumo parcial: ${task.partialResult || "nenhum"}.`;

    return {
      assigned: true,
      agent: substitute,
      task,
      handoffContext,
      reason: `Fallback realizado com sucesso para ${substitute}`,
    };
  }

  /**
   * Complete peer review
   */
  public submitReview(
    taskId: string,
    reviewer: AgentName,
    approved: boolean,
    notes?: string,
  ): TaskCheckpoint {
    const task = this.checkpoints.getCheckpoint(taskId);
    if (!task) throw new Error(`Tarefa ${taskId} não encontrada`);

    if (task.assignedAgent === reviewer) {
      throw new Error(
        "Não é permitida a auto-revisão: o revisor deve ser um agente independente",
      );
    }

    task.reviewedBy = reviewer;
    if (approved) {
      task.state = "VALIDATED";
    } else {
      task.state = "BLOCKED";
      task.blockedReason = `Revisão rejeitada por ${reviewer}: ${notes || "ajustes necessários"}`;
    }
    return this.checkpoints.saveCheckpoint(task);
  }

  /**
   * Complete task with evidence
   */
  public completeTask(
    taskId: string,
    evidence: { testCount: number; passed: boolean },
  ): TaskCheckpoint {
    const task = this.checkpoints.getCheckpoint(taskId);
    if (!task) throw new Error(`Tarefa ${taskId} não encontrada`);

    // Guard: Critical tasks require independent review before completion
    if (task.requiresIndependentReview && !task.reviewedBy) {
      task.state = "BLOCKED";
      task.blockedReason =
        "Homologação impedida: tarefa crítica não possui aprovação de revisão independente";
      return this.checkpoints.saveCheckpoint(task);
    }

    task.state = "COMPLETED";
    task.testEvidence = {
      passed: evidence.passed,
      testCount: evidence.testCount,
      timestamp: new Date().toISOString(),
    };
    return this.checkpoints.saveCheckpoint(task);
  }
}
