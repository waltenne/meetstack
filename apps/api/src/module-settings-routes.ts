import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  PRESENTATION_SOURCE_CATALOG,
  UpdateModuleSettingsInputSchema,
} from "@meetstack/contracts";
import {
  ModuleSettingsConflictError,
  ModuleSettingsNotFoundError,
  type ModuleSettingsService,
} from "@meetstack/core/server";
import { requireAdmin } from "./admin-auth.js";

const header = (request: FastifyRequest, name: string) => {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
};

function errorReply(error: unknown, reply: FastifyReply) {
  if (error instanceof ModuleSettingsNotFoundError)
    return reply.code(404).send({
      code: "MODULE_SETTINGS_NOT_FOUND",
      message: "Module settings schema not found",
    });
  if (error instanceof ModuleSettingsConflictError)
    return reply
      .code(409)
      .send({ code: "MODULE_SETTINGS_CONFLICT", message: error.message });
  throw error;
}

export function registerModuleSettingsRoutes(
  app: FastifyInstance,
  service: ModuleSettingsService,
) {
  app.get<{ Params: { moduleKey: string } }>(
    "/api/admin/modules/:moduleKey/settings",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      try {
        return {
          moduleKey: request.params.moduleKey,
          catalog: PRESENTATION_SOURCE_CATALOG,
          ...service.get(
            request.params.moduleKey,
            header(request, "x-workspace-id"),
          ),
        };
      } catch (error) {
        return errorReply(error, reply);
      }
    },
  );

  app.put<{ Params: { moduleKey: string } }>(
    "/api/admin/modules/:moduleKey/settings",
    async (request, reply) => {
      if (!requireAdmin(request, reply)) return;
      const parsed = UpdateModuleSettingsInputSchema.safeParse(request.body);
      if (!parsed.success)
        return reply.code(400).send({
          code: "INVALID_MODULE_SETTINGS",
          details: parsed.error.flatten(),
        });
      try {
        const result = service.update({
          moduleKey: request.params.moduleKey,
          scopeType: "GLOBAL",
          scopeId: "global",
          ...parsed.data,
          actorId: header(request, "x-user-id") ?? "admin",
          actorRole: header(request, "x-user-role") ?? "admin",
        });
        return {
          result,
          effective: service.get(request.params.moduleKey).effective,
        };
      } catch (error) {
        return errorReply(error, reply);
      }
    },
  );

  app.get("/api/presentations/sources", async (request) => {
    const workspaceId = header(request, "x-workspace-id");
    return {
      catalog: PRESENTATION_SOURCE_CATALOG,
      settings: service.get("presentations", workspaceId).effective,
    };
  });
}
