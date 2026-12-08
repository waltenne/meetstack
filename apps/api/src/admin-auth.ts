import { timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name];
  if (Array.isArray(value)) return value[0];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function hasValidAdminToken(request: FastifyRequest): boolean {
  const configured = process.env.MEETSTACK_ADMIN_TOKEN?.trim();
  if (!configured) return false;
  const authorization = readHeader(request.headers, "authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authorization.slice(7).trim());
  const expected = Buffer.from(configured);
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}

export function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
): boolean {
  const configuredToken = process.env.MEETSTACK_ADMIN_TOKEN?.trim();
  if (!configuredToken) {
    request.log.warn(
      {
        requestId: request.id,
        method: request.method,
        endpoint: request.routeOptions.url,
        workspaceId: readHeader(request.headers, "x-workspace-id") ?? "default",
        policy: "administrative-bearer-token",
        requiredPermission: "system:admin",
        authorizationResult: "denied",
        reason: "admin_token_not_configured",
      },
      "Administrative authorization denied",
    );
    void reply.header("WWW-Authenticate", "Bearer").code(401).send({
      error: "Valid admin bearer token required",
      code: "ADMIN_REQUIRED",
      requestId: request.id,
    });
    return false;
  }
  if (!hasValidAdminToken(request)) {
    request.log.warn(
      {
        requestId: request.id,
        method: request.method,
        endpoint: request.routeOptions.url,
        workspaceId: readHeader(request.headers, "x-workspace-id") ?? "default",
        policy: "administrative-bearer-token",
        requiredPermission: "system:admin",
        authorizationResult: "denied",
        reason: "missing_or_invalid_admin_token",
      },
      "Administrative authorization denied",
    );
    void reply.header("WWW-Authenticate", "Bearer").code(401).send({
      error: "Valid admin bearer token required",
      code: "ADMIN_REQUIRED",
      requestId: request.id,
    });
    return false;
  }
  return true;
}
