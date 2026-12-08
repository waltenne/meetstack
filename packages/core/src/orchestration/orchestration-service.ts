import fs from "node:fs";
import path from "node:path";
import { AgentAvailabilityManager } from "./agent-availability-manager.js";
import { CheckpointStore } from "./checkpoint-store.js";
import { parseOrchestrationConfig } from "./config-schema.js";
import { FreeModelRegistry } from "./free-model-registry.js";
import { FreeModelScheduler } from "./free-model-scheduler.js";
import { TaskScheduler } from "./task-scheduler.js";
import type {
  AgentConfig,
  AgentName,
  OrchestrationConfig,
  OrchestrationStatusSummary,
} from "./types.js";

export class OrchestrationService {
  public readonly config: OrchestrationConfig;
  public readonly availability: AgentAvailabilityManager;
  public readonly checkpoints: CheckpointStore;
  public readonly modelRegistry: FreeModelRegistry;
  public readonly modelScheduler: FreeModelScheduler;
  public readonly scheduler: TaskScheduler;

  constructor(
    customConfig?: OrchestrationConfig,
    storagePath?: string,
    customRegistry?: FreeModelRegistry,
  ) {
    if (customConfig) {
      this.config = customConfig;
    } else {
      const configPath = path.resolve(
        process.cwd(),
        "orchestration.config.json",
      );
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, "utf-8");
        this.config = parseOrchestrationConfig(JSON.parse(raw));
      } else {
        // Fallback default config with opencode included
        this.config = parseOrchestrationConfig({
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
            cooldown_seconds: 300,
            max_retries: 3,
            circuit_breaker: {
              failure_threshold: 3,
              reset_timeout_seconds: 300,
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
      }
    }

    this.checkpoints = new CheckpointStore(storagePath);
    this.availability = new AgentAvailabilityManager(
      this.config,
      this.checkpoints,
    );
    this.modelRegistry = customRegistry || new FreeModelRegistry();
    this.modelScheduler = new FreeModelScheduler(this.modelRegistry, {
      baseCooldownSeconds: 60,
      backoffMultiplier: 2.0,
      maxCooldownSeconds: 3600,
    });
    this.scheduler = new TaskScheduler(
      this.config,
      this.availability,
      this.checkpoints,
      this.modelScheduler,
    );
  }

  public getStatusSummary(): OrchestrationStatusSummary {
    const allStatuses = this.availability.getAllStatuses();
    const allCheckpoints = this.checkpoints.getAllCheckpoints();
    const schedulerState = this.modelScheduler.getSchedulerState();

    let activeCount = 0;
    const agentSummaries = {} as OrchestrationStatusSummary["agents"];

    for (const [name, cfg] of Object.entries(this.config.agents) as [
      AgentName,
      AgentConfig,
    ][]) {
      const status = allStatuses.get(name);
      const isAvailable = status?.state === "AVAILABLE";
      if (isAvailable && cfg.enabled) activeCount += 1;

      let activeModel = cfg.model;
      if (name === "opencode") {
        activeModel = schedulerState.currentModelId;
      }

      agentSummaries[name] = {
        state: status?.state || "OFFLINE",
        agentId: cfg.agentId,
        name: cfg.name,
        cli: cfg.cli,
        model: activeModel,
        effort: cfg.effort,
        cooldownUntil: status?.cooldownUntil?.toISOString(),
        reason: status?.reason,
        activeModel,
        availableFreeModels:
          name === "opencode" ? schedulerState.availableModels : undefined,
      };
    }

    const pendingTasks = allCheckpoints.filter(
      (t) => t.state === "PENDING" || t.state === "ASSIGNED",
    ).length;
    const runningTasks = allCheckpoints.filter(
      (t) => t.state === "RUNNING",
    ).length;

    const availableAgents = this.availability.getAvailableAgents();
    let nextAssignment: { agent: AgentName; reason: string } | undefined;
    const topAgent = availableAgents[0];
    if (topAgent) {
      nextAssignment = {
        agent: topAgent,
        reason: `Maior prioridade disponível (${this.config.agents[topAgent].role})`,
      };
    }

    return {
      agents: agentSummaries,
      activeCount,
      totalCount: Object.keys(this.config.agents).length,
      pendingTasks,
      runningTasks,
      nextAssignment,
    };
  }

  public formatStatusOutput(): string {
    const summary = this.getStatusSummary();
    const lines: string[] = [];

    lines.push("MeetStack Agent Orchestration\n");

    const formatAgentName = (name: string) =>
      name.charAt(0).toUpperCase() + name.slice(1);

    for (const [key, details] of Object.entries(summary.agents) as [
      AgentName,
      OrchestrationStatusSummary["agents"][AgentName],
    ][]) {
      const padName = formatAgentName(key).padEnd(13, " ");
      let modelInfo = "";
      if (details.model) {
        modelInfo = ` (${details.model}${details.effort ? ` / ${details.effort}` : ""})`;
      } else if (key === "opencode") {
        const availableCount = details.availableFreeModels?.length || 0;
        modelInfo = ` (Free Models: ${availableCount} disponíveis)`;
      }
      lines.push(`${padName} ${details.state}${modelInfo}`);
    }

    lines.push("");
    lines.push(`Active agents: ${summary.activeCount}/${summary.totalCount}`);
    lines.push(`Pending tasks: ${summary.pendingTasks}`);
    lines.push(`Running tasks: ${summary.runningTasks}`);

    // Details for non-available agents
    for (const [key, details] of Object.entries(summary.agents) as [
      AgentName,
      OrchestrationStatusSummary["agents"][AgentName],
    ][]) {
      if (details.state !== "AVAILABLE") {
        lines.push("");
        lines.push(`${formatAgentName(key)}:`);
        lines.push(`  Reason: ${details.reason || "Indisponível"}`);
        if (details.cooldownUntil) {
          lines.push(`  Retry: after cooldown (${details.cooldownUntil})`);
        }
      }
    }

    if (summary.nextAssignment) {
      lines.push("");
      lines.push("Next assignment:");
      lines.push(`  Agent: ${formatAgentName(summary.nextAssignment.agent)}`);
      lines.push(`  Policy: ${summary.nextAssignment.reason}`);
    }

    return lines.join("\n");
  }
}
