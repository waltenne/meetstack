export type AgentName = "antigravity" | "codex" | "claude" | "opencode";

export type AgentAvailabilityState =
  | "AVAILABLE"
  | "BUSY"
  | "RATE_LIMITED"
  | "MODEL_RATE_LIMITED"
  | "ALL_FREE_MODELS_EXHAUSTED"
  | "WAITING_FOR_FREE_CAPACITY"
  | "QUOTA_EXHAUSTED"
  | "AUTH_ERROR"
  | "OFFLINE"
  | "DEGRADED"
  | "DISABLED";

export type AgentRole =
  | "orchestrator"
  | "backend_database_security"
  | "architecture_review_docs"
  | "documentation_testing_refactor";

export interface ModelPricing {
  input: number;
  output: number;
  cache_read?: number;
  cache_write?: number;
}

export interface FreeModelMetadata {
  id: string;
  name: string;
  provider: string;
  status: "active" | "deprecated" | "locked";
  cost?: ModelPricing;
  tool_call: boolean;
  contextLimit?: number;
  outputLimit?: number;
  lastChecked: string;
  cooldownUntil?: string;
  failureCount: number;
}

export interface OpenCodeConfig {
  enabled: boolean;
  priority: number;
  role: AgentRole;
  agentId: string;
  name: string;
  cli: string;
  provider_policy: "FREE_ONLY";
  allowed_providers: string[];
  models: {
    discovery: "dynamic";
    require_zero_input_cost: boolean;
    require_zero_output_cost: boolean;
    reject_unknown_pricing: boolean;
    allow_paid_fallback: boolean;
    initial_candidates: string[];
  };
  scheduler: {
    strategy: "ordered_fallback";
    skip_rate_limited: boolean;
    respect_shared_provider_limits: boolean;
  };
  exhaustion: {
    action: "suspend";
    state: "WAITING_FOR_FREE_CAPACITY";
    preserve_checkpoints: boolean;
    resume_when_available: boolean;
  };
  recovery: {
    respect_retry_after: boolean;
    cooldown_seconds: number;
    exponential_backoff: boolean;
    backoff_multiplier: number;
    max_cooldown_seconds: number;
    max_attempts: number;
  };
  billing: {
    paid_models: false;
    use_paid_credits: false;
    automatic_topup: false;
  };
  privacy: {
    restrict_sensitive_data: boolean;
    disallow_env_files: boolean;
    disallow_participant_pii: boolean;
  };
}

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
  opencodeConfig?: OpenCodeConfig;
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
  assignedModel?: string;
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
      activeModel?: string;
      availableFreeModels?: string[];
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
