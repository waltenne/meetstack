import type { AgentAvailabilityManager } from "./agent-availability-manager.js";
import type { CheckpointStore } from "./checkpoint-store.js";
import type { FreeModelScheduler } from "./free-model-scheduler.js";
import { SensitiveDataFilter } from "./sensitive-data-filter.js";
import type {
  AgentName,
  OrchestrationConfig,
  TaskCheckpoint,
} from "./types.js";

export interface TaskInput {
  taskId: string;
  title: string;
  category:
    | "frontend_infra"
    | "backend_database"
    | "review_architecture_docs"
    | "documentation_testing_refactor";
  description?: string;
  payload?: string;
  affectedFiles?: string[];
  dependencies?: string[];
  requiresIndependentReview?: boolean;
}

export interface AssignmentResult {
  assigned: boolean;
  agent?: AgentName;
  model?: string;
  task: TaskCheckpoint;
  handoffContext?: string;
  reason: string;
}

export class TaskScheduler {
  private readonly config: OrchestrationConfig;
  private readonly availability: AgentAvailabilityManager;
  private readonly checkpoints: CheckpointStore;
  private readonly modelScheduler?: FreeModelScheduler;

  constructor(
    config: OrchestrationConfig,
    availability: AgentAvailabilityManager,
    checkpoints: CheckpointStore,
    modelScheduler?: FreeModelScheduler,
  ) {
    this.config = config;
    this.availability = availability;
    this.checkpoints = checkpoints;
    this.modelScheduler = modelScheduler;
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
      case "documentation_testing_refactor":
        return "opencode";
      default:
        return "antigravity";
    }
  }

  /**
   * Get fallback sequence based on category
   */
  public getFallbackChain(preferred: AgentName): AgentName[] {
    switch (preferred) {
      case "antigravity":
        return ["antigravity", "claude", "codex", "opencode"];
      case "codex":
        return ["codex", "claude", "antigravity", "opencode"];
      case "claude":
        return ["claude", "antigravity", "codex", "opencode"];
      case "opencode":
        return ["opencode", "claude", "antigravity", "codex"];
      default:
        return ["antigravity", "codex", "claude", "opencode"];
    }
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

    // Check privacy and security for free models
    const safetyCheck = SensitiveDataFilter.isSafeForFreeModel({
      title: input.title,
      description: input.description,
      payload: input.payload,
      affectedFiles: input.affectedFiles,
    });

    let selectedAgent: AgentName | undefined = chain.find((agent) => {
      if (agent === "opencode" && !safetyCheck.safe) {
        return false; // Sensitive data blocked from free models!
      }
      return available.includes(agent);
    });

    if (!selectedAgent && available.length > 0) {
      // Find any available agent that respects safety check
      selectedAgent = available.find(
        (a) => a !== "opencode" || safetyCheck.safe,
      );
    }

    if (!selectedAgent) {
      task.state = "WAITING_FOR_CAPACITY";
      task.blockedReason = !safetyCheck.safe
        ? `Bloqueado para modelos gratuitos por conter dados sensíveis (${safetyCheck.reasons.join(", ")}) e nenhum agente seguro disponível`
        : "Aguardando capacidade de agente compatível";
      this.checkpoints.saveCheckpoint(task);
      return {
        assigned: false,
        task,
        reason: task.blockedReason,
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

    // Model selection for OpenCode
    let assignedModel: string | undefined;
    if (selectedAgent === "opencode" && this.modelScheduler) {
      const freeModel = this.modelScheduler.selectNextModel();
      if (!freeModel) {
        // All free models are exhausted! OpenCode enters WAITING_FOR_FREE_CAPACITY
        this.availability.setAgentState(
          "opencode",
          "WAITING_FOR_FREE_CAPACITY",
          "Todos os modelos gratuitos estão esgotados temporariamente",
        );

        // Fallback to next agent in chain
        const substituteAgent = chain.find(
          (a) => a !== "opencode" && available.includes(a),
        );
        if (substituteAgent) {
          selectedAgent = substituteAgent;
        } else {
          task.state = "WAITING_FOR_CAPACITY";
          task.blockedReason =
            "OpenCode em WAITING_FOR_FREE_CAPACITY e nenhum agente substituto disponível";
          this.checkpoints.saveCheckpoint(task);
          return {
            assigned: false,
            task,
            reason: task.blockedReason,
          };
        }
      } else {
        assignedModel = freeModel.id;
      }
    }

    // Assign
    task.state = "ASSIGNED";
    task.assignedAgent = selectedAgent;
    task.assignedModel = assignedModel;
    this.checkpoints.saveCheckpoint(task);

    return {
      assigned: true,
      agent: selectedAgent,
      model: assignedModel,
      task,
      reason: assignedModel
        ? `Tarefa atribuída a ${selectedAgent} com modelo gratuito ${assignedModel}`
        : `Tarefa atribuída a ${selectedAgent} (${available.length} agentes disponíveis)`,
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
   * Rotate model for OpenCode without failing task
   */
  public handleOpenCodeModelFailure(
    taskId: string,
    failingModelId: string,
    errorDetails: {
      message: string;
      code?: number;
      sharedProviderLimit?: boolean;
      retryAfterSeconds?: number;
    },
    partialResult?: { affectedFiles?: string[]; summary?: string },
  ): AssignmentResult {
    const task = this.checkpoints.getCheckpoint(taskId);
    if (!task) {
      throw new Error(`Tarefa ${taskId} não encontrada nos checkpoints`);
    }

    if (!this.modelScheduler) {
      return this.handleTaskFailure(
        taskId,
        "opencode",
        errorDetails.message,
        partialResult,
      );
    }

    // Preserve partial progress
    if (partialResult?.affectedFiles) {
      task.affectedFiles = Array.from(
        new Set([...task.affectedFiles, ...partialResult.affectedFiles]),
      );
    }
    if (partialResult?.summary) {
      task.partialResult = partialResult.summary;
    }

    const rotation = this.modelScheduler.recordModelFailure(
      failingModelId,
      errorDetails,
    );

    if (rotation.allExhausted) {
      // Suspend OpenCode
      this.availability.setAgentState(
        "opencode",
        "WAITING_FOR_FREE_CAPACITY",
        rotation.isSharedProviderLimit
          ? `Limite compartilhado do provedor: ${errorDetails.message}`
          : "Todos os modelos gratuitos elegíveis atingiram limite",
      );

      // Reassign task to peer agent
      return this.handleTaskFailure(
        taskId,
        "opencode",
        errorDetails.message,
        partialResult,
      );
    }

    // Rotate to next free model while keeping OpenCode
    task.state = "RUNNING";
    task.assignedAgent = "opencode";
    task.assignedModel = rotation.rotatedTo;
    this.checkpoints.saveCheckpoint(task);

    const handoffContext = `[Rotação de Modelo OpenCode] Modelo ${failingModelId} atingiu limite. Alternado para ${rotation.rotatedTo}. Arquivos preservados: ${task.affectedFiles.join(", ") || "nenhum"}.`;

    return {
      assigned: true,
      agent: "opencode",
      model: rotation.rotatedTo,
      task,
      handoffContext,
      reason: `Rotação automática para o modelo gratuito ${rotation.rotatedTo}`,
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
