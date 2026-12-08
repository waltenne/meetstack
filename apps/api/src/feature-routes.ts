import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  KillSwitchInputSchema,
  RollbackFeatureInputSchema,
  UpdateFeatureConfigurationInputSchema,
  WorkspaceFeatureOverrideInputSchema,
} from "@meetstack/contracts";
import {
  FeatureAccessService,
  FeatureNotFoundError,
  SystemCriticalFeatureError,
} from "@meetstack/core/server";
import { extractFeatureContext } from "./feature-guard.js";
import { requireAdmin } from "./admin-auth.js";

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const val = headers[name];
  if (Array.isArray(val)) return val[0];
  return typeof val === "string" && val.trim().length > 0
    ? val.trim()
    : undefined;
}

function extractActor(request: FastifyRequest) {
  return {
    actorId: readHeader(request.headers, "x-user-id") ?? "admin",
    actorRole: readHeader(request.headers, "x-user-role") ?? "admin",
  };
}

function handleFeatureError(err: unknown, reply: FastifyReply) {
  if (err instanceof FeatureNotFoundError) {
    return reply.code(404).send({
      error: err.message,
      code: "FEATURE_NOT_FOUND",
    });
  }
  if (err instanceof SystemCriticalFeatureError) {
    return reply.code(403).send({
      error: err.message,
      code: "SYSTEM_CRITICAL_PROTECTED",
    });
  }
  if (err instanceof Error && err.message.includes("rollback")) {
    return reply.code(400).send({
      error: err.message,
      code: "ROLLBACK_UNAVAILABLE",
    });
  }
  throw err;
}

export function registerFeatureRoutes(
  app: FastifyInstance,
  featureAccess: FeatureAccessService,
): void {
  // Public/User Capabilities endpoint (sanitized — never exposes internal tester lists or audit logs)
  app.get("/api/me/capabilities", async (request) => {
    const ctx = extractFeatureContext(request);
    return featureAccess.getUserCapabilities(ctx);
  });

  // Admin: List all modules and features with configurations & active sessions
  app.get("/api/admin/modules", async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    const workspaceId =
      readHeader(request.headers, "x-workspace-id") ?? "default";
    return {
      environment: featureAccess.getEnvironment(),
      version: featureAccess.getVersion(),
      modules: featureAccess.listAdminSummaries(workspaceId),
    };
  });

  app.get<{ Params: { moduleKey: string } }>(
    "/api/admin/modules/:moduleKey",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const workspaceId =
        readHeader(request.headers, "x-workspace-id") ?? "default";
      const all = featureAccess.listAdminSummaries(workspaceId);
      const target = all.find(
        (item) => item.definition.key === request.params.moduleKey,
      );
      if (!target) {
        return reply.code(404).send({
          error: `Module '${request.params.moduleKey}' not found`,
          code: "FEATURE_NOT_FOUND",
        });
      }
      const children = all.filter(
        (item) => item.definition.parentKey === request.params.moduleKey,
      );
      return {
        module: target,
        children,
        impact: featureAccess.getImpact(request.params.moduleKey),
      };
    },
  );

  app.get("/api/admin/features", async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    const workspaceId =
      readHeader(request.headers, "x-workspace-id") ?? "default";
    return {
      environment: featureAccess.getEnvironment(),
      version: featureAccess.getVersion(),
      features: featureAccess.listAdminSummaries(workspaceId),
    };
  });

  app.get<{ Params: { featureKey: string } }>(
    "/api/admin/features/:featureKey",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const workspaceId =
        readHeader(request.headers, "x-workspace-id") ?? "default";
      const summary = featureAccess
        .listAdminSummaries(workspaceId)
        .find((item) => item.definition.key === request.params.featureKey);
      if (!summary) {
        return reply.code(404).send({
          error: `Feature '${request.params.featureKey}' not found`,
          code: "FEATURE_NOT_FOUND",
        });
      }
      return summary;
    },
  );

  app.patch<{ Params: { featureKey: string } }>(
    "/api/admin/features/:featureKey/configuration",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const parsed = UpdateFeatureConfigurationInputSchema.safeParse(
        request.body,
      );
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid feature configuration payload",
          details: parsed.error.flatten(),
        });
      }
      try {
        const configuration = featureAccess.updateConfiguration(
          request.params.featureKey,
          parsed.data,
          extractActor(request),
        );
        return {
          configuration,
          version: featureAccess.getVersion(),
        };
      } catch (err) {
        return handleFeatureError(err, reply);
      }
    },
  );

  app.get<{ Params: { featureKey: string } }>(
    "/api/admin/features/:featureKey/dependencies",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const def = featureAccess.registry.get(request.params.featureKey);
      if (!def) {
        return reply.code(404).send({
          error: `Feature '${request.params.featureKey}' not found`,
          code: "FEATURE_NOT_FOUND",
        });
      }
      return {
        featureKey: def.key,
        parentKey: def.parentKey,
        dependencies: def.dependencies,
        dependencyChain: featureAccess.registry.getDependencyChain(def.key),
        directDependents: featureAccess.registry.getDirectDependents(def.key),
        transitiveDependents: featureAccess.registry.getTransitiveDependents(
          def.key,
        ),
      };
    },
  );

  app.get<{ Params: { featureKey: string } }>(
    "/api/admin/features/:featureKey/impact",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      try {
        return featureAccess.getImpact(request.params.featureKey);
      } catch (err) {
        return handleFeatureError(err, reply);
      }
    },
  );

  app.get<{ Params: { featureKey: string } }>(
    "/api/admin/features/:featureKey/history",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      if (!featureAccess.registry.has(request.params.featureKey)) {
        return reply.code(404).send({
          error: `Feature '${request.params.featureKey}' not found`,
          code: "FEATURE_NOT_FOUND",
        });
      }
      return {
        featureKey: request.params.featureKey,
        events: featureAccess.getHistory(request.params.featureKey),
      };
    },
  );

  app.get("/api/admin/features-history", async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    return {
      events: featureAccess.getHistory(),
    };
  });

  app.post<{ Params: { featureKey: string } }>(
    "/api/admin/features/:featureKey/rollback",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const parsed = RollbackFeatureInputSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid rollback payload",
          details: parsed.error.flatten(),
        });
      }
      try {
        const configuration = featureAccess.rollbackFeature(
          request.params.featureKey,
          parsed.data,
          extractActor(request),
        );
        return {
          configuration,
          version: featureAccess.getVersion(),
        };
      } catch (err) {
        return handleFeatureError(err, reply);
      }
    },
  );

  app.post<{ Params: { featureKey: string } }>(
    "/api/admin/features/:featureKey/kill-switch",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const parsed = KillSwitchInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid kill-switch payload",
          details: parsed.error.flatten(),
        });
      }
      try {
        const configuration = featureAccess.setKillSwitch(
          request.params.featureKey,
          parsed.data,
          extractActor(request),
        );
        return {
          configuration,
          version: featureAccess.getVersion(),
        };
      } catch (err) {
        return handleFeatureError(err, reply);
      }
    },
  );

  app.get<{ Params: { workspaceId: string } }>(
    "/api/admin/workspaces/:workspaceId/features",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      return {
        workspaceId: request.params.workspaceId,
        capabilities: featureAccess.getUserCapabilities({
          workspaceId: request.params.workspaceId,
          role: "admin",
          isInternalTester: true,
        }),
        modules: featureAccess.listAdminSummaries(request.params.workspaceId),
      };
    },
  );

  app.patch<{ Params: { workspaceId: string; featureKey: string } }>(
    "/api/admin/workspaces/:workspaceId/features/:featureKey",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const parsed = WorkspaceFeatureOverrideInputSchema.safeParse(
        request.body,
      );
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid workspace override payload",
          details: parsed.error.flatten(),
        });
      }
      try {
        const configuration = featureAccess.setWorkspaceOverride(
          request.params.workspaceId,
          request.params.featureKey,
          parsed.data,
          extractActor(request),
        );
        return {
          workspaceId: request.params.workspaceId,
          featureKey: request.params.featureKey,
          configuration,
          version: featureAccess.getVersion(),
        };
      } catch (err) {
        return handleFeatureError(err, reply);
      }
    },
  );
}
