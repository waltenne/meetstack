import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { PermissionKey, RouteAccessClass } from "@meetstack/contracts";
import type {
  AuthorizationService,
  AuthPrincipal,
} from "@meetstack/core/server";
import { matchApiRouteToFeature } from "./feature-guard.js";
import { assertValidCsrf, extractSessionCookie } from "./auth-middleware.js";

export interface RoutePolicy {
  accessClass: RouteAccessClass;
  permission?: PermissionKey;
  allowDuringPasswordChange?: boolean;
  /**
   * When true, the route handler itself verifies a session-scoped hostToken
   * (or participant token) when no IAM session is present.
   * Note: if an IAM session IS present with mustChangePassword=true or
   * inactive status, global enforcement still blocks the request!
   */
  allowSessionTokenDelegate?: boolean;
}

/**
 * Classifies EVERY HTTP route in MeetStack API with deny-by-default semantics.
 * Any route not explicitly matched returns `{ accessClass: "PERMISSION_REQUIRED", permission: "modules.manage" }`
 * (strict deny-by-default for unclassified routes).
 */
export function classifyHttpRoute(
  methodRaw: string,
  urlPathRaw: string,
): RoutePolicy {
  const method = methodRaw.toUpperCase();
  const urlPath = urlPathRaw.split("?")[0] ?? urlPathRaw;

  // 1. Health & internal probes
  if (
    urlPath === "/health" ||
    urlPath === "/health/live" ||
    urlPath === "/health/ready" ||
    urlPath === "/health/startup"
  ) {
    return { accessClass: "PUBLIC" };
  }

  // 2. Auth routes (public bootstrap/login/forgot/reset + self-service during password change)
  if (
    (method === "GET" && urlPath === "/api/auth/bootstrap/status") ||
    (method === "POST" && urlPath === "/api/auth/bootstrap") ||
    (method === "POST" && urlPath === "/api/auth/login") ||
    (method === "POST" && urlPath === "/api/auth/forgot-password") ||
    (method === "POST" && urlPath === "/api/auth/reset-password")
  ) {
    return { accessClass: "PUBLIC" };
  }

  if (
    (method === "GET" && urlPath === "/api/auth/me") ||
    (method === "GET" && urlPath === "/api/auth/me/permissions") ||
    (method === "POST" && urlPath === "/api/auth/change-password") ||
    (method === "POST" && urlPath === "/api/auth/logout")
  ) {
    return { accessClass: "AUTHENTICATED", allowDuringPasswordChange: true };
  }

  if (urlPath.startsWith("/api/auth/")) {
    return { accessClass: "AUTHENTICATED" };
  }

  // 3. Public catalog, session discovery, and public settings
  if (
    (method === "GET" && urlPath === "/api/tools") ||
    (method === "GET" && /^\/api\/tools\/[^/]+$/.test(urlPath)) ||
    (method === "GET" && /^\/api\/sessions\/[^/]+$/.test(urlPath)) ||
    (method === "GET" && /^\/api\/sessions\/[^/]+\/endpoint$/.test(urlPath)) ||
    (method === "GET" && urlPath === "/api/me/capabilities") ||
    (method === "GET" && urlPath === "/api/settings/about") ||
    (method === "GET" && urlPath === "/api/settings/registry")
  ) {
    return { accessClass: "PUBLIC" };
  }

  // 4. Platform session creation & tunnel status
  if (method === "POST" && urlPath === "/api/sessions") {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "raffle.manage",
    };
  }
  if (method === "GET" && urlPath === "/api/tunnel") {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "settings.manage",
    };
  }

  // 4b. Wave 7 — Event Core & Public Hub Projection
  if (method === "GET" && /^\/api\/events\/public\/[^/]+$/.test(urlPath)) {
    return { accessClass: "PUBLIC" };
  }
  if (urlPath === "/api/events" || urlPath.startsWith("/api/events/")) {
    if (method === "GET") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "events.read",
      };
    }
    if (
      method === "PUT" &&
      /^\/api\/events\/[^/]+\/channels\/[^/]+\/active$/.test(urlPath)
    ) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "events.operate",
      };
    }
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "events.manage",
    };
  }

  // 5. Admin IAM Users
  if (urlPath.startsWith("/api/admin/users")) {
    if (
      method === "GET" &&
      /^\/api\/admin\/users\/[^/]+\/permissions$/.test(urlPath)
    ) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "roles.read",
      };
    }
    if (/^\/api\/admin\/users\/[^/]+\/roles(\/[^/]+)?$/.test(urlPath)) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "roles.manage",
      };
    }
    if (method === "GET") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "users.read",
      };
    }
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "users.manage",
    };
  }

  if (method === "GET" && urlPath === "/api/admin/role-templates") {
    return { accessClass: "PERMISSION_REQUIRED", permission: "roles.read" };
  }

  // 6. Admin RBAC Roles & Permissions
  if (
    urlPath.startsWith("/api/admin/roles") ||
    urlPath.startsWith("/api/admin/permissions")
  ) {
    if (method === "GET") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "roles.read",
      };
    }
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "roles.manage",
    };
  }

  // 7. Admin Modules, Feature Flags, and Module Settings
  if (
    urlPath.startsWith("/api/admin/modules") ||
    urlPath.startsWith("/api/admin/features") ||
    urlPath.startsWith("/api/admin/workspaces")
  ) {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "modules.manage",
    };
  }

  // 8. Settings
  if (urlPath.startsWith("/api/settings/preferences")) {
    return { accessClass: "AUTHENTICATED" };
  }
  if (urlPath === "/api/settings/audit") {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "audit.read",
    };
  }
  if (urlPath === "/api/settings/infrastructure") {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "settings.manage",
    };
  }
  if (urlPath.startsWith("/api/settings/workspace")) {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "settings.manage",
    };
  }

  // 9. CRM (strictly protected; F-004)
  if (urlPath.startsWith("/api/crm")) {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "crm.manage",
    };
  }

  // 10. Live Presentations (public audience vs session-scoped host vs deck management)
  if (urlPath.startsWith("/api/presentations")) {
    // Public audience & capability-scoped media/runtime
    if (
      (method === "GET" &&
        /^\/api\/presentations\/[^/]+\/public$/.test(urlPath)) ||
      (method === "GET" &&
        /^\/api\/presentations\/[^/]+\/deck$/.test(urlPath)) ||
      (method === "GET" &&
        /^\/api\/presentations\/[^/]+\/tela\.jpg$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/presentations\/[^/]+\/reactions$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/presentations\/[^/]+\/poll\/(vote|voter)$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/presentations\/[^/]+\/qa\/questions$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/presentations\/[^/]+\/qa\/react$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/presentations\/[^/]+\/pair\/exchange$/.test(urlPath)) ||
      (method === "GET" &&
        /^\/api\/presentations\/decks\/[^/]+\/slides\/[^/]+\/image$/.test(
          urlPath,
        )) ||
      (method === "GET" &&
        /^\/api\/presentations\/decks\/[^/]+\/runtime\//.test(urlPath))
    ) {
      return { accessClass: "PUBLIC" };
    }

    if (method === "GET" && urlPath === "/api/presentations/sources") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "presentations.read",
      };
    }

    // Import & Deck CRUD
    if (
      urlPath.startsWith("/api/presentations/import") ||
      urlPath === "/api/jobs" ||
      urlPath.startsWith("/api/jobs/") ||
      (method === "POST" && urlPath === "/api/presentations/decks") ||
      (method === "POST" && urlPath === "/api/presentations/sessions")
    ) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "presentations.create",
      };
    }
    if (
      method === "GET" &&
      /^\/api\/presentations\/decks\/[^/]+$/.test(urlPath)
    ) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "presentations.read",
      };
    }
    if (
      method === "PUT" &&
      /^\/api\/presentations\/decks\/[^/]+$/.test(urlPath)
    ) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "presentations.update",
      };
    }

    // Q&A moderation (session-scoped hostToken OR presentations.moderate)
    if (/^\/api\/presentations\/[^/]+\/qa\//.test(urlPath)) {
      return {
        accessClass: "SESSION_SCOPED",
        permission: "presentations.moderate",
        allowSessionTokenDelegate: true,
      };
    }

    // Stage deck, admin, metrics, playback, nav, blackout, timer, links, poll/toggle, share, shot, bot, end
    if (
      /^\/api\/presentations\/[^/]+\/(stage-deck|admin|playback|nav|blackout|timer|links|end|poll\/toggle|share|shot|bot|metrics|metrics\.json|metrics\/reset)$/.test(
        urlPath,
      )
    ) {
      return {
        accessClass: "SESSION_SCOPED",
        permission: "presentations.operate",
        allowSessionTokenDelegate: true,
      };
    }
  }

  // 11. Live Quiz (public participant vs management/operation; F-005)
  if (urlPath.startsWith("/api/public/quiz-sessions/")) {
    return { accessClass: "PUBLIC" };
  }
  if (urlPath.startsWith("/api/quizzes")) {
    if (method === "GET" && urlPath.endsWith("/export")) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "results.export",
      };
    }
    if (
      method === "POST" &&
      (urlPath === "/api/quizzes" ||
        urlPath === "/api/quizzes/import" ||
        urlPath.endsWith("/questions") ||
        urlPath.endsWith("/duplicate"))
    ) {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "quiz.create",
      };
    }
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "quiz.manage",
    };
  }
  if (urlPath.startsWith("/api/quiz-sessions")) {
    if (method === "GET" && urlPath.endsWith("/export")) {
      return {
        accessClass: "SESSION_SCOPED",
        permission: "results.export",
        allowSessionTokenDelegate: true,
      };
    }
    if (method === "GET" && urlPath === "/api/quiz-sessions") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "quiz.manage",
      };
    }
    return {
      accessClass: "SESSION_SCOPED",
      permission: "quiz.operate",
      allowSessionTokenDelegate: true,
    };
  }

  // 12. Word Cloud (public participant vs management/moderation; F-005)
  if (urlPath.startsWith("/api/public/word-cloud-sessions/")) {
    return { accessClass: "PUBLIC" };
  }
  if (urlPath.startsWith("/api/word-clouds")) {
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "wordcloud.manage",
    };
  }
  if (urlPath.startsWith("/api/word-cloud-sessions")) {
    if (method === "GET" && urlPath.endsWith("/export")) {
      return {
        accessClass: "SESSION_SCOPED",
        permission: "results.export",
        allowSessionTokenDelegate: true,
      };
    }
    return {
      accessClass: "SESSION_SCOPED",
      permission: "wordcloud.moderate",
      allowSessionTokenDelegate: true,
    };
  }

  // 13. Interactions rooms (legacy live interactions)
  if (urlPath.startsWith("/api/interactions/rooms")) {
    if (
      (method === "GET" &&
        /^\/api\/interactions\/rooms\/[^/]+\/state$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/interactions\/rooms\/[^/]+\/(join|answer|leaderboard)$/.test(
          urlPath,
        ))
    ) {
      return { accessClass: "PUBLIC" };
    }
    return {
      accessClass: "SESSION_SCOPED",
      permission: "quiz.operate",
      allowSessionTokenDelegate: true,
    };
  }

  // 14. Mascot Racer (public join/state vs management/operation)
  if (urlPath.startsWith("/api/mascot-racer")) {
    if (
      (method === "GET" &&
        /^\/api\/mascot-racer\/sessions\/[^/]+\/public$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/mascot-racer\/sessions\/[^/]+\/join$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/mascot-racer\/sessions\/[^/]+\/participants\/[^/]+\/selection$/.test(
          urlPath,
        ))
    ) {
      return { accessClass: "PUBLIC" };
    }
    if (urlPath.startsWith("/api/mascot-racer/sessions/")) {
      return {
        accessClass: "SESSION_SCOPED",
        permission: "racer.operate",
        allowSessionTokenDelegate: true,
      };
    }
    return {
      accessClass: "PERMISSION_REQUIRED",
      permission: "racer.manage",
    };
  }

  // 15. Live Draw / Raffle (public view/register vs host operations)
  if (urlPath.startsWith("/api/raffle/protocol/")) {
    if (method === "POST" && urlPath === "/api/raffle/protocol/register") {
      return { accessClass: "PUBLIC" };
    }
    if (method === "POST" && urlPath === "/api/raffle/protocol/create") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "raffle.manage",
      };
    }
    return {
      accessClass: "SESSION_SCOPED",
      permission: "raffle.operate",
      allowSessionTokenDelegate: true,
    };
  }
  if (urlPath.startsWith("/api/raffle")) {
    if (
      (method === "GET" &&
        /^\/api\/raffle\/[^/]+\/(public|result)$/.test(urlPath)) ||
      (method === "POST" &&
        /^\/api\/raffle\/[^/]+\/participants$/.test(urlPath))
    ) {
      return { accessClass: "PUBLIC" };
    }
    if (method === "POST" && urlPath === "/api/raffle/sessions") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "raffle.manage",
      };
    }
    if (
      method === "POST" &&
      /^\/api\/raffle\/[^/]+\/registration$/.test(urlPath)
    ) {
      return {
        accessClass: "SESSION_SCOPED",
        permission: "raffle.manage",
        allowSessionTokenDelegate: true,
      };
    }
    return {
      accessClass: "SESSION_SCOPED",
      permission: "raffle.operate",
      allowSessionTokenDelegate: true,
    };
  }

  // 16. Storage routes (public file serve vs authenticated upload/manage/reconcile)
  if (urlPath.startsWith("/api/storage")) {
    if (method === "GET" && /^\/api\/storage\/files\/[^/]+$/.test(urlPath)) {
      return { accessClass: "PUBLIC" };
    }
    if (method === "POST" && urlPath === "/api/storage/reconcile") {
      return {
        accessClass: "PERMISSION_REQUIRED",
        permission: "settings.manage",
      };
    }
    return {
      accessClass: "SESSION_SCOPED",
      permission: "presentations.create",
      allowSessionTokenDelegate: true,
    };
  }

  // Default: DENY BY DEFAULT for any unclassified /api/* route
  return {
    accessClass: "PERMISSION_REQUIRED",
    permission: "modules.manage",
  };
}

export function principalFromRequest(
  request: FastifyRequest,
): AuthPrincipal | null {
  if (!request.auth) return null;
  return {
    userId: request.auth.userId,
    role: request.auth.role,
    status: "active",
    sessionId: request.auth.sessionId,
    sessionActive: true,
    mustChangePassword: request.auth.mustChangePassword,
    workspaceId: request.auth.workspaceId,
  };
}

function hasHostTokenHeaderOrQuery(request: FastifyRequest): boolean {
  const authHeader = request.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim().length > 0;
  }
  const hostHeader = request.headers["x-host-token"];
  if (typeof hostHeader === "string" && hostHeader.trim().length > 0) {
    return true;
  }
  const query = request.query as Record<string, unknown> | undefined;
  if (
    query &&
    typeof query.hostToken === "string" &&
    query.hostToken.trim().length > 0
  ) {
    return true;
  }
  const body = request.body as Record<string, unknown> | undefined;
  if (
    body &&
    typeof body.hostToken === "string" &&
    body.hostToken.trim().length > 0
  ) {
    return true;
  }
  return false;
}

/**
 * Global HTTP Authorization & mustChangePassword Enforcement Hook.
 * Runs AFTER registerAuthSessionHook (onRequest) and BEFORE route handlers (preHandler).
 */
export function registerGlobalAuthorizationGuard(
  app: FastifyInstance,
  authorizationService: AuthorizationService | undefined,
  isOriginAllowed: (origin?: string) => boolean,
): void {
  app.addHook(
    "preHandler",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const urlPath =
        request.routeOptions.url ?? request.url.split("?")[0] ?? request.url;
      const policy = classifyHttpRoute(request.method, urlPath);

      // 1. Global mustChangePassword enforcement:
      //    Whenever an authenticated session has mustChangePassword=true, block ALL
      //    endpoints except explicitly allowlisted password-change / me / logout / health,
      //    EVEN IF a hostToken is also sent (prevents hostToken bypass).
      if (
        request.auth?.mustChangePassword &&
        !policy.allowDuringPasswordChange &&
        policy.accessClass !== "PUBLIC"
      ) {
        return reply.code(403).send({
          code: "PASSWORD_CHANGE_REQUIRED",
          error:
            "Alteração obrigatória de senha pendente. Conclua a troca de senha antes de continuar.",
          requestId: request.id,
        });
      }

      // 2. Public routes proceed without requiring IAM session
      if (policy.accessClass === "PUBLIC") {
        return;
      }

      // 3. Fail-closed if authorization service is unavailable
      if (!authorizationService) {
        return reply.code(503).send({
          code: "AUTHZ_UNAVAILABLE",
          error: "Serviço de autorização indisponível.",
          requestId: request.id,
        });
      }

      // 4. For SESSION_SCOPED routes where no IAM session is present, allow
      //    delegating to the route's own cryptographic hostToken verification
      //    ONLY when a bearer/hostToken credential is actually supplied.
      if (
        policy.accessClass === "SESSION_SCOPED" &&
        policy.allowSessionTokenDelegate &&
        !request.auth
      ) {
        const feature = matchApiRouteToFeature(request.method, urlPath);
        const stageDeck =
          request.method === "GET" && urlPath.endsWith("/stage-deck");
        if (
          extractSessionCookie(request) ||
          (feature &&
            !stageDeck &&
            app.featureAccess.requiresSessionLogin(feature.featureKey) &&
            !hasHostTokenHeaderOrQuery(request))
        ) {
          return reply
            .code(401)
            .send({ code: "UNAUTHORIZED", requestId: request.id });
        }
        if (hasHostTokenHeaderOrQuery(request)) {
          return;
        }
        return reply.code(401).send({
          code: "UNAUTHORIZED",
          error: "Autenticação ou hostToken escopado necessário.",
          requestId: request.id,
        });
      }

      // 5. Require authenticated IAM session
      const principal = principalFromRequest(request);
      if (!principal) {
        return reply.code(401).send({
          code: "UNAUTHORIZED",
          error: "Autenticação necessária.",
          requestId: request.id,
        });
      }

      // The single installation uses global RBAC assignments and default module data.
      const workspaceId = principal.workspaceId;
      const params = request.params as { workspaceId?: unknown };
      const query = request.query as { workspaceId?: unknown };
      const body = request.body as { workspaceId?: unknown } | undefined;
      const isRoleAssignment =
        urlPath.startsWith("/api/admin/users/") && urlPath.includes("/roles");
      if (
        !workspaceId ||
        [params?.workspaceId, query?.workspaceId, body?.workspaceId].some(
          (scope) =>
            scope !== undefined &&
            scope !== workspaceId &&
            !(
              scope === "global" &&
              (isRoleAssignment || urlPath.endsWith("/permissions"))
            ),
        )
      ) {
        return reply.code(403).send({ code: "WORKSPACE_FORBIDDEN" });
      }

      // 6. Enforce CSRF on state-changing requests authenticated via session cookie
      if (!assertValidCsrf(request, reply, isOriginAllowed)) {
        return;
      }

      // 7. Evaluate RBAC via centralized AuthorizationService
      const decision = await authorizationService.authorize({
        principal,
        permission: policy.permission,
        allowDuringPasswordChange: policy.allowDuringPasswordChange,
        workspaceId: request.auth?.workspaceId ?? "global",
      });

      if (!decision.allowed) {
        return reply.code(decision.statusCode).send({
          code: decision.reason ?? "PERMISSION_DENIED",
          error:
            decision.reason === "PASSWORD_CHANGE_REQUIRED"
              ? "Alteração obrigatória de senha pendente."
              : decision.statusCode === 401
                ? "Autenticação necessária."
                : "Permissão insuficiente para executar esta operação.",
          requiredPermission: policy.permission,
          requestId: request.id,
        });
      }
    },
  );
}
