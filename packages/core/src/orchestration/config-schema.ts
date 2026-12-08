import { z } from "zod";
import type { OrchestrationConfig } from "./types.js";

export const OpenCodeConfigSchema = z.object({
  enabled: z.boolean().default(true),
  priority: z.number().int().min(1).max(10).default(4),
  role: z
    .literal("documentation_testing_refactor")
    .default("documentation_testing_refactor"),
  agentId: z.string().default("#a10"),
  name: z.string().default("Bit"),
  cli: z.literal("opencode").default("opencode"),
  provider_policy: z.literal("FREE_ONLY").default("FREE_ONLY"),
  allowed_providers: z.array(z.string()).default(["opencode"]),
  models: z.object({
    discovery: z.literal("dynamic").default("dynamic"),
    require_zero_input_cost: z.literal(true).default(true),
    require_zero_output_cost: z.literal(true).default(true),
    reject_unknown_pricing: z.literal(true).default(true),
    allow_paid_fallback: z.literal(false).default(false),
    initial_candidates: z
      .array(z.string())
      .default([
        "opencode/deepseek-v4.1-flash-free",
        "opencode/mimo-v2.6-flash-free",
        "opencode/nemotron-3.5-lightning-free",
        "opencode/big-pickle",
      ]),
  }),
  scheduler: z.object({
    strategy: z.literal("ordered_fallback").default("ordered_fallback"),
    skip_rate_limited: z.boolean().default(true),
    respect_shared_provider_limits: z.boolean().default(true),
  }),
  exhaustion: z.object({
    action: z.literal("suspend").default("suspend"),
    state: z
      .literal("WAITING_FOR_FREE_CAPACITY")
      .default("WAITING_FOR_FREE_CAPACITY"),
    preserve_checkpoints: z.boolean().default(true),
    resume_when_available: z.boolean().default(true),
  }),
  recovery: z.object({
    respect_retry_after: z.boolean().default(true),
    cooldown_seconds: z.number().int().positive().default(600),
    exponential_backoff: z.boolean().default(true),
    backoff_multiplier: z.number().positive().default(2.0),
    max_cooldown_seconds: z.number().int().positive().default(3600),
    max_attempts: z.number().int().min(1).default(3),
  }),
  billing: z.object({
    paid_models: z.literal(false).default(false),
    use_paid_credits: z.literal(false).default(false),
    automatic_topup: z.literal(false).default(false),
  }),
  privacy: z.object({
    restrict_sensitive_data: z.boolean().default(true),
    disallow_env_files: z.boolean().default(true),
    disallow_participant_pii: z.boolean().default(true),
  }),
});

export const AgentConfigSchema = z.object({
  enabled: z.boolean().default(true),
  priority: z.number().int().min(1).max(10),
  role: z.enum([
    "orchestrator",
    "backend_database_security",
    "architecture_review_docs",
    "documentation_testing_refactor",
  ]),
  agentId: z.string().min(2),
  name: z.string().min(1),
  cli: z.string().min(1),
  model: z.string().optional(),
  effort: z.enum(["low", "medium", "high"]).optional(),
  cooldownSeconds: z.number().int().positive().optional(),
  opencodeConfig: OpenCodeConfigSchema.optional(),
});

export const OrchestrationConfigSchema = z.object({
  provider: z.literal("facade").default("facade"),
  dynamic_assignment: z.boolean().default(true),
  agents: z.object({
    antigravity: AgentConfigSchema,
    codex: AgentConfigSchema,
    claude: AgentConfigSchema,
    opencode: AgentConfigSchema.optional(),
  }),
  availability: z.object({
    skip_exhausted_agents: z.boolean().default(true),
    retry_after_cooldown: z.boolean().default(true),
    respect_provider_retry_after: z.boolean().default(true),
    cooldown_seconds: z.number().int().positive().default(300),
    max_retries: z.number().int().min(1).default(3),
    circuit_breaker: z.object({
      failure_threshold: z.number().int().min(1).default(3),
      reset_timeout_seconds: z.number().int().positive().default(300),
    }),
  }),
  fallback: z.object({
    enabled: z.boolean().default(true),
    preserve_checkpoints: z.boolean().default(true),
    allow_single_agent_execution: z.boolean().default(true),
    require_independent_review_for_critical_changes: z.boolean().default(true),
  }),
  costs: z.object({
    allow_unapproved_paid_fallback: z.literal(false).default(false),
    allow_automatic_topup: z.literal(false).default(false),
  }),
});

export function parseOrchestrationConfig(input: unknown): OrchestrationConfig {
  return OrchestrationConfigSchema.parse(input) as OrchestrationConfig;
}
