export type AgentName = "antigravity" | "codex" | "claude";

export type AgentAvailabilityState =
  | "AVAILABLE"
  | "BUSY"
  | "RATE_LIMITED"
  | "QUOTA_EXHAUSTED"
  | "AUTH_ERROR"
  | "OFFLINE"
  | "DEGRADED"
  | "DISABLED";

export type AgentRole =
  "orchestrator" | "backend_database_security" | "architecture_review_docs";

export interface AgentConfig {
  enabled: boolean;
  priority: number;
  role: AgentRole;
  agentId: string;
  name: string;
  cli: string;
  model?: string;
  effort?: "low" | "medium" | "high";
  cooldownSeconds?: number;
}

export interface AvailabilityPolicy {
  skip_exhausted_agents: boolean;
  retry_after_cooldown: boolean;
  respect_provider_retry_after: boolean;
  cooldown_seconds: number;
  max_retries: number;
  circuit_breaker: {
    failure_threshold: number;
    reset_timeout_seconds: number;
  };
}

export interface FallbackPolicy {
  enabled: boolean;
  preserve_checkpoints: boolean;
  allow_single_agent_execution: boolean;
  require_independent_review_for_critical_changes: boolean;
}

export interface CostPolicy {
  allow_unapproved_paid_fallback: boolean;
  allow_automatic_topup: boolean;
}

export interface OrchestrationConfig {
  provider: "facade";
  dynamic_assignment: boolean;
  agents: Record<AgentName, AgentConfig>;
  availability: AvailabilityPolicy;
  fallback: FallbackPolicy;
  costs: CostPolicy;
}

export type TaskState =
  | "PENDING"
  | "ASSIGNED"
  | "RUNNING"
  | "REVIEW"
  | "VALIDATED"
  | "COMPLETED"
  | "BLOCKED"
  | "REASSIGNING"
  | "WAITING_FOR_CAPACITY"
  | "FAILED";

export interface TaskCheckpoint {
  taskId: string;
  title: string;
  state: TaskState;
  assignedAgent?: AgentName;
  previousAgents?: AgentName[];
  affectedFiles: string[];
  dependencies: string[];
  requiresIndependentReview: boolean;
  reviewedBy?: AgentName;
  testEvidence?: {
    passed: boolean;
    testCount: number;
    timestamp: string;
  };
  partialResult?: string;
  blockedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrchestrationStatusSummary {
  agents: Record<
    AgentName,
    {
      state: AgentAvailabilityState;
      agentId: string;
      name: string;
      cli: string;
      model?: string;
      effort?: string;
      cooldownUntil?: string;
      reason?: string;
    }
  >;
  activeCount: number;
  totalCount: number;
  pendingTasks: number;
  runningTasks: number;
  nextAssignment?: {
    agent: AgentName;
    reason: string;
  };
}
