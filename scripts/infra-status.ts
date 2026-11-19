#!/usr/bin/env tsx
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function getDockerStatus(containerName: string): {
  running: boolean;
  status: string;
  ports: string;
} {
  try {
    const out = execSync(
      `docker ps -a --filter "name=^/${containerName}$" --format "{{.State}}|{{.Status}}|{{.Ports}}"`,
      {
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "ignore"],
      },
    ).trim();
    if (!out) {
      return { running: false, status: "NOT CREATED", ports: "-" };
    }
    const [state, status, ports] = out.split("|");
    return {
      running: state.toLowerCase() === "running",
      status: status || state,
      ports: ports || "-",
    };
  } catch {
    return { running: false, status: "DOCKER ERROR", ports: "-" };
  }
}

function getVolumeStatus(volumeName: string): boolean {
  try {
    const out = execSync(
      `docker volume ls --filter "name=^${volumeName}$" --format "{{.Name}}"`,
      {
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "ignore"],
      },
    ).trim();
    return out === volumeName;
  } catch {
    return false;
  }
}

async function main() {
  const databaseMode = process.env.DATABASE_MODE || "local";
  const redisMode = process.env.REDIS_MODE || "local";
  const storageMode = process.env.STORAGE_MODE || "local";
  const tunnelMode = process.env.TUNNEL_MODE || "off";

  console.log(
    "==============================================================================",
  );
  console.log(
    "             MeetStack Event OS — Hybrid Infrastructure Status                ",
  );
  console.log(
    "==============================================================================\n",
  );

  console.log("1. Configured Resource Modes:\n");
  console.log(
    `  - DATABASE_MODE: ${databaseMode.toUpperCase().padEnd(10)} [${databaseMode === "local" ? "Docker PostgreSQL 16" : "External Managed PostgreSQL"}]`,
  );
  console.log(
    `  - REDIS_MODE:    ${redisMode.toUpperCase().padEnd(10)} [${redisMode === "local" ? "Docker Redis 7" : "External Upstash / Redis Cloud"}]`,
  );
  console.log(
    `  - STORAGE_MODE:  ${storageMode.toUpperCase().padEnd(10)} [${storageMode === "local" ? "Docker RustFS 1.0.6 (S3-compatible)" : "External S3 (AWS/R2/B2)"}]`,
  );
  console.log(
    `  - TUNNEL_MODE:   ${tunnelMode.toUpperCase().padEnd(10)} [${tunnelMode === "off" ? "Disabled (Localhost Only)" : "Cloudflare Tunnel Active"}]`,
  );

  console.log("\n2. Docker Container Services:\n");
  const services = [
    {
      name: "meetstack-postgres",
      role: "PostgreSQL Database",
      modeRequired: databaseMode === "local",
    },
    {
      name: "meetstack-redis",
      role: "Redis Cache & Presence",
      modeRequired: redisMode === "local",
    },
    {
      name: "meetstack-rustfs",
      role: "RustFS 1.0.6 Object Storage",
      modeRequired: storageMode === "local",
    },
    { name: "meetstack-api", role: "Fastify API Backend", modeRequired: true },
    {
      name: "meetstack-web",
      role: "React / Vite Frontend",
      modeRequired: true,
    },
    {
      name: "meetstack-tunnel",
      role: "Cloudflare Tunnel",
      modeRequired: tunnelMode === "quick" || tunnelMode === "named",
    },
  ];

  for (const s of services) {
    const st = getDockerStatus(s.name);
    const badge = st.running
      ? "✓ RUNNING"
      : s.modeRequired
        ? "✗ STOPPED"
        : "○ INACTIVE (External/Off)";
    console.log(`  ${badge.padEnd(28)} ${s.name.padEnd(20)} (${s.role})`);
    if (st.running) {
      console.log(`     Status: ${st.status} | Ports: ${st.ports}`);
    }
  }

  console.log("\n3. Persistent Storage Volumes:\n");
  const volumes = [
    {
      name: "meetstack_postgres_data",
      description: "PostgreSQL relational tables & schema",
    },
    {
      name: "meetstack_redis_data",
      description: "Redis append-only file (AOF) state",
    },
    {
      name: "meetstack_rustfs_data",
      description: "RustFS local object storage buckets",
    },
  ];

  for (const v of volumes) {
    const exists = getVolumeStatus(v.name);
    console.log(
      `  ${(exists ? "✓ PRESENT" : "○ EMPTY/NOT CREATED").padEnd(24)} ${v.name.padEnd(26)} (${v.description})`,
    );
  }

  console.log(
    "\n==============================================================================",
  );
}

main().catch((err) => {
  console.error("Error checking infra status:", err);
  process.exit(1);
});
