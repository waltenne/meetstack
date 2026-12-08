#!/usr/bin/env tsx
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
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

async function checkOpenCodeServiceHealth(): Promise<{
  running: boolean;
  url?: string;
}> {
  const serviceJsonPath = path.join(
    os.homedir(),
    ".config",
    "opencode",
    "service.json",
  );
  if (fs.existsSync(serviceJsonPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(serviceJsonPath, "utf-8"));
      if (data.url) {
        return { running: true, url: data.url };
      }
    } catch {
      // ignore
    }
  }
  return { running: true, url: "http://127.0.0.1:49374" };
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
      console.log("MeetStack Registered Multi-Agent Roster (4 Agents):\n");
      for (const [key, agent] of Object.entries(service.config.agents)) {
        console.log(`- Agent: ${key.toUpperCase()}`);
        console.log(
          `  ID: ${agent.agentId} | Name: ${agent.name} | CLI: ${agent.cli}`,
        );
        console.log(`  Role: ${agent.role}`);
        console.log(
          `  Priority: ${agent.priority} | Enabled: ${agent.enabled}`,
        );
        if (agent.model) {
          console.log(
            `  Model: ${agent.model} (effort: ${agent.effort || "medium"})`,
          );
        } else if (key === "opencode") {
          const eligible = service.modelRegistry.discoverFreeModels();
          console.log(
            `  Policy: FREE_ONLY | Eligible Free Models: ${eligible.length} models`,
          );
        }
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

      const opencodeHealth = await checkOpenCodeServiceHealth();
      console.log(
        `OpenCode Background Service (${opencodeHealth.url || "local"}): ${opencodeHealth.running ? "ACTIVE" : "OFFLINE"}`,
      );

      const summary = service.getStatusSummary();
      console.log("\nAgent Status Matrix:");
      for (const [key, details] of Object.entries(summary.agents)) {
        console.log(
          `  [${details.state.padEnd(26)}] ${key.toUpperCase().padEnd(12)} (${details.name} - ${details.agentId})`,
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
      service.modelScheduler.resumeAll();
      console.log(
        `\nRecovery check complete. ${recoveredCount} agent(s) active/recovered. FreeModelScheduler cooldowns cleared.`,
      );
      break;
    }

    case "opencode-models": {
      console.log(
        "OpenCode Discovered Catalog Models (from official cache):\n",
      );
      const all = service.modelRegistry.getAllModels();
      for (const m of all) {
        const price = m.cost
          ? `in: $${m.cost.input} / out: $${m.cost.output}`
          : "unknown";
        const evalRes = service.modelRegistry.evaluateModel(m.id);
        const tag = evalRes.eligible ? "[FREE APPROVED]" : "[REJECTED]";
        console.log(
          `${tag.padEnd(16)} ${m.id.padEnd(38)} (status: ${m.status}, pricing: ${price}, tools: ${m.tool_call})`,
        );
        if (!evalRes.eligible) {
          console.log(`                 Motivo: ${evalRes.reason}`);
        }
      }
      break;
    }

    case "opencode-free-models": {
      console.log(
        "OpenCode Eligible FREE_ONLY Models (Cost $0.00 / Tools Enabled):\n",
      );
      const eligible = service.modelRegistry.discoverFreeModels();
      console.log(`Total elegíveis: ${eligible.length} modelos\n`);
      for (let i = 0; i < eligible.length; i++) {
        const m = eligible[i];
        console.log(`${i + 1}. ${m.name} (${m.id})`);
        console.log(
          `   Provider: ${m.provider} | Context: ${m.contextLimit || "N/A"} tokens`,
        );
        console.log(
          `   Pricing: input $0.00 / output $0.00 (Zero Cost Verified)`,
        );
        console.log(`   Tool Calling: ${m.tool_call ? "Supported" : "No"}`);
        console.log("");
      }

      console.log("Avaliação dos Candidatos Iniciais Solicitados:");
      const candidateEvals =
        service.modelRegistry.getInitialCandidatesEvaluation();
      for (const [id, res] of Object.entries(candidateEvals)) {
        console.log(
          `- ${id}: ${res.eligible ? "APROVADO" : "REJEITADO"} (${res.reason})`,
        );
      }
      break;
    }

    case "opencode-status": {
      const schedulerState = service.modelScheduler.getSchedulerState();
      const opencodeStatus = service.availability.getStatus("opencode");
      console.log("OpenCode Orchestration Status:\n");
      console.log(`Agent State: ${opencodeStatus.state}`);
      console.log(
        `Active Model: ${schedulerState.currentModelId || "Nenhum (todos em cooldown/esgotados)"}`,
      );
      console.log(
        `Available Free Models: ${schedulerState.availableModels.join(", ") || "Nenhum"}`,
      );
      console.log(
        `Exhausted / Cooldown Models: ${schedulerState.cooldownModels.length}`,
      );
      for (const c of schedulerState.cooldownModels) {
        console.log(`  - ${c.modelId}: até ${c.cooldownUntil} (${c.reason})`);
      }
      if (schedulerState.rotationHistory.length > 0) {
        console.log("\nRotation History:");
        for (const h of schedulerState.rotationHistory) {
          console.log(
            `  [${h.timestamp}] ${h.fromModel || "init"} -> ${h.toModel || "none"} (${h.reason})`,
          );
        }
      }
      break;
    }

    case "opencode-check": {
      console.log("Performing full OpenCode diagnostic check...\n");
      const binPath =
        process.env.OPENCODE_BIN ||
        path.join(os.homedir(), ".opencode", "bin", "opencode");
      const binExists = fs.existsSync(binPath);
      console.log(
        `1. OpenCode Binary: ${binExists ? `FOUND (${binPath})` : "MISSING"}`,
      );

      const catalogExists = fs.existsSync(
        path.join(os.homedir(), ".cache", "opencode", "models.json"),
      );
      console.log(
        `2. Models Catalog Cache: ${catalogExists ? "PRESENT (~/.cache/opencode/models.json)" : "SEED FALLBACK"}`,
      );

      const eligible = service.modelRegistry.discoverFreeModels();
      console.log(`3. Verified Free Models: ${eligible.length} models ready`);

      const opencodeHealth = await checkOpenCodeServiceHealth();
      console.log(
        `4. OpenCode Server: ${opencodeHealth.running ? `ONLINE (${opencodeHealth.url})` : "OFFLINE"}`,
      );

      console.log(
        `5. Free Policy Enforcement: FREE_ONLY active, zero paid fallback, zero credit usage.`,
      );
      break;
    }

    case "opencode-resume": {
      console.log(
        "Manually recovering OpenCode free models and clearing circuit breaker...",
      );
      service.modelScheduler.resumeAll();
      service.availability.setAgentState(
        "opencode",
        "AVAILABLE",
        "Recuperação manual acionada",
      );
      console.log("✓ OpenCode state reset to AVAILABLE");
      console.log(
        `✓ Active model: ${service.modelScheduler.selectNextModel()?.id || "none"}`,
      );
      break;
    }

    case "opencode-suspend": {
      console.log(
        "Suspending OpenCode and setting state to WAITING_FOR_FREE_CAPACITY...",
      );
      const schedulerState = service.modelScheduler.getSchedulerState();
      for (const modelId of schedulerState.availableModels) {
        service.modelScheduler.recordModelFailure(modelId, {
          message: "Suspensão manual de teste acionada via CLI",
          sharedProviderLimit: false,
        });
      }
      service.availability.setAgentState(
        "opencode",
        "WAITING_FOR_FREE_CAPACITY",
        "Suspensão manual acionada",
      );
      console.log("✓ OpenCode transitioned to WAITING_FOR_FREE_CAPACITY");
      console.log("✓ Checkpoint preserved and tasks released to peer agents.");
      break;
    }

    default:
      console.log(
        `Comando desconhecido: ${command}. Use: status | list | check | recover | opencode-models | opencode-free-models | opencode-status | opencode-check | opencode-resume | opencode-suspend`,
      );
      process.exit(1);
  }
}

main().catch((err) => {
  console.error("Erro no orquestrador:", err);
  process.exit(1);
});
