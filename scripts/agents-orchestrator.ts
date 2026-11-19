#!/usr/bin/env tsx
import http from "node:http";
import { OrchestrationService } from "../packages/core/src/orchestration/index.js";

async function checkFreeLLMHealth(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(
      "http://127.0.0.1:3001/api/ping",
      { timeout: 3000 },
      (res) => {
        resolve(res.statusCode === 200);
      },
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function main() {
  const service = new OrchestrationService();
  const args = process.argv.slice(2);
  const command = args[0] || "status";

  switch (command) {
    case "status": {
      console.log(service.formatStatusOutput());
      break;
    }

    case "list": {
      console.log("MeetStack Registered Multi-Agent Roster:\n");
      for (const [key, agent] of Object.entries(service.config.agents)) {
        console.log(`- Agent: ${key.toUpperCase()}`);
        console.log(
          `  ID: ${agent.agentId} | Name: ${agent.name} | CLI: ${agent.cli}`,
        );
        console.log(`  Role: ${agent.role}`);
        console.log(
          `  Priority: ${agent.priority} | Enabled: ${agent.enabled}`,
        );
        if (agent.model)
          console.log(
            `  Model: ${agent.model} (effort: ${agent.effort || "medium"})`,
          );
        console.log("");
      }
      break;
    }

    case "check": {
      console.log("Checking live agents connectivity...\n");
      const freeLLMOk = await checkFreeLLMHealth();
      console.log(
        `FreeLLMAPI Gateway (127.0.0.1:3001): ${freeLLMOk ? "HEALTHY (auto:freellm-fallback available)" : "OFFLINE"}`,
      );

      const summary = service.getStatusSummary();
      console.log("\nAgent Status Matrix:");
      for (const [key, details] of Object.entries(summary.agents)) {
        console.log(
          `  [${details.state.padEnd(14)}] ${key.toUpperCase().padEnd(12)} (${details.name} - ${details.agentId})`,
        );
      }
      break;
    }

    case "recover": {
      console.log("Re-evaluating agent cooldowns and recovery policies...\n");
      let recoveredCount = 0;
      for (const name of Object.keys(service.config.agents) as any[]) {
        const recovered = service.availability.checkRecovery(name);
        if (recovered) {
          console.log(`✓ Agent ${name} is now AVAILABLE`);
          recoveredCount += 1;
        } else {
          const status = service.availability.getStatus(name);
          console.log(
            `- Agent ${name} status: ${status.state} (${status.reason || "em espera"})`,
          );
        }
      }
      console.log(
        `\nRecovery check complete. ${recoveredCount} agent(s) active/recovered.`,
      );
      break;
    }

    default:
      console.log(
        `Comando desconhecido: ${command}. Use: status | list | check | recover`,
      );
      process.exit(1);
  }
}

main().catch((err) => {
  console.error("Erro no orquestrador:", err);
  process.exit(1);
});
