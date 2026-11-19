import { z } from "zod";
import type { OrchestrationConfig } from "./types.js";

export const AgentConfigSchema = z.object({
  enabled: z.boolean().default(true),
  priority: z.number().int().min(1).max(10),
  role: z.enum([
    "orchestrator",
    "backend_database_security",
    "architecture_review_docs",
  ]),
  agentId: z.string().min(2),
  name: z.string().min(1),
  cli: z.string().min(1),
  model: z.string().optional(),
  effort: z.enum(["low", "medium", "high"]).optional(),
  cooldownSeconds: z.number().int().positive().optional(),
});

export const OrchestrationConfigSchema = z.object({
  provider: z.literal("facade").default("facade"),
  dynamic_assignment: z.boolean().default(true),
  agents: z.object({
    antigravity: AgentConfigSchema,
    codex: AgentConfigSchema,
    claude: AgentConfigSchema,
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
