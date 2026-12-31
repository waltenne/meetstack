import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { FeatureDecision } from "@meetstack/contracts";
import type {
  FeatureAccessService,
  FeatureResolutionContext,
} from "@meetstack/core/server";

/**
 * Derives feature resolution context strictly from server-verified IAM session
 * (`request.auth`). Client-supplied `x-user-role`, `x-user-id`, `x-workspace-id`
 * and `x-internal-tester` headers are NEVER trusted in any environment (F-002).
 */
export function extractFeatureContext(
  request: FastifyRequest,
  options: { operation?: string; isActiveSession?: boolean } = {},
): FeatureResolutionContext {
  const auth = request.auth;

  const internalAllowlist = (process.env.MEETSTACK_INTERNAL_TESTERS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const userId = auth?.userId ?? "anonymous";
  const role = auth?.role ?? "user";
  const workspaceId = auth?.workspaceId ?? "default";
  const isInternalTester =
    Boolean(auth?.userId) && internalAllowlist.includes(auth!.userId);

  return {
    workspaceId,
    userId,
    role,
    isInternalTester,
    operation: options.operation,
    isActiveSession: options.isActiveSession,
  };
}

export function statusForDecision(decision: FeatureDecision): number {
  switch (decision.reasonCode) {
    case "FEATURE_NOT_FOUND":
      return 404;
    case "FEATURE_MAINTENANCE":
      return 503;
    default:
      return 403;
  }
}

export function messageForDecision(decision: FeatureDecision): string {
  switch (decision.reasonCode) {
    case "FEATURE_KILL_SWITCH_ACTIVE":
      return `Feature '${decision.featureKey}' is temporarily blocked by emergency kill switch`;
    case "FEATURE_MAINTENANCE":
      return (
        decision.maintenanceMessage ??
        `Feature '${decision.featureKey}' is currently under maintenance`
      );
    case "FEATURE_INTERNAL_ONLY":
      return `Feature '${decision.featureKey}' is restricted to internal testers`;
    case "FEATURE_DEPENDENCY_DISABLED":
      return `Feature '${decision.featureKey}' is unavailable because dependency '${decision.blockedByKey}' is disabled`;
    case "FEATURE_PARENT_DISABLED":
      return `Feature '${decision.featureKey}' is unavailable because parent module '${decision.blockedByKey}' is disabled`;
    case "FEATURE_OPERATION_RESTRICTED":
      return `Operation is restricted on feature '${decision.featureKey}'`;
    case "FEATURE_WORKSPACE_DISABLED":
      return `Feature '${decision.featureKey}' is disabled for this workspace`;
    case "FEATURE_ACCESS_DENIED":
      return `Access denied for feature '${decision.featureKey}'`;
    case "FEATURE_NOT_FOUND":
      return `Feature '${decision.featureKey}' not found`;
    default:
      return `Feature '${decision.featureKey}' is disabled`;
  }
}

export function sendFeatureDenied(
  reply: FastifyReply,
  decision: FeatureDecision,
) {
  return reply.code(statusForDecision(decision)).send({
    error: messageForDecision(decision),
    code: decision.reasonCode,
    featureKey: decision.featureKey,
    availabilityMode: decision.availabilityMode,
    maintenanceMessage: decision.maintenanceMessage,
    blockedByKey: decision.blockedByKey,
  });
}

export function requireFeature(
  featureAccess: FeatureAccessService,
  featureKey: string,
  options: { operation?: string; isActiveSession?: boolean } = {},
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractFeatureContext(request, options);
    const decision = featureAccess.resolveAccess(featureKey, ctx);
    if (!decision.allowed) {
      return sendFeatureDenied(reply, decision);
    }
  };
}

interface RouteFeatureMatch {
  featureKey: string;
  operation?: string;
  isActiveSession: boolean;
}

export function matchApiRouteToFeature(
  method: string,
  urlPath: string,
): RouteFeatureMatch | null {
  if (
    urlPath.startsWith("/health") ||
    urlPath.startsWith("/api/me/") ||
    urlPath.startsWith("/api/admin/") ||
    urlPath === "/api/tools"
  ) {
    return null;
  }

  if (urlPath.startsWith("/api/crm")) {
    const op =
      method === "DELETE"
        ? "delete"
        : method === "POST"
          ? "create"
          : method === "PUT" || method === "PATCH"
            ? "update"
            : "view";
    return { featureKey: "crm", operation: op, isActiveSession: false };
  }

  if (urlPath.startsWith("/api/erp")) {
    return { featureKey: "erp", isActiveSession: false };
  }

  // Wave 7 Event Core (/api/events) is a core platform capability governed by IAM/RBAC.

  if (urlPath.startsWith("/api/presentations")) {
    const isActive =
      urlPath.includes("/join") ||
      urlPath.includes("/state") ||
      urlPath.includes("/slide");
    return { featureKey: "presentations", isActiveSession: isActive };
  }

  if (urlPath.startsWith("/api/mascot-racer")) {
    const isSessionInteraction = urlPath.startsWith(
      "/api/mascot-racer/sessions/",
    );
    return {
      featureKey: "mascot_racer",
      isActiveSession: isSessionInteraction,
    };
  }

  if (
    urlPath.startsWith("/api/raffle") ||
    urlPath.startsWith("/api/sessions")
  ) {
    const isCreation =
      method === "POST" &&
      (urlPath === "/api/sessions" || urlPath === "/api/raffle/sessions");
    return { featureKey: "draws", isActiveSession: !isCreation };
  }

  if (urlPath.startsWith("/api/interactions")) {
    return { featureKey: "interactions", isActiveSession: false };
  }

  if (urlPath.startsWith("/api/quizzes") && urlPath.includes("/export")) {
    return {
      featureKey: "quiz.export",
      operation: "export",
      isActiveSession: false,
    };
  }

  if (
    urlPath.startsWith("/api/quiz-sessions") &&
    urlPath.includes("/analytics")
  ) {
    return {
      featureKey: "quiz.analytics",
      operation: "view",
      isActiveSession: false,
    };
  }

  if (
    urlPath.startsWith("/api/quizzes") ||
    urlPath.startsWith("/api/quiz-sessions") ||
    urlPath.startsWith("/api/public/quiz-sessions") ||
    urlPath.startsWith("/api/quiz")
  ) {
    const isSessionInteraction =
      (urlPath.startsWith("/api/quiz-sessions/") ||
        urlPath.startsWith("/api/public/quiz-sessions/")) &&
      !(method === "POST" && urlPath === "/api/quiz-sessions");
    return { featureKey: "quiz", isActiveSession: isSessionInteraction };
  }

  if (
    urlPath.startsWith("/api/wordcloud") ||
    urlPath.startsWith("/api/word-clouds") ||
    urlPath.startsWith("/api/word-cloud-sessions") ||
    urlPath.startsWith("/api/public/word-cloud-sessions")
  ) {
    const isSessionInteraction =
      (urlPath.startsWith("/api/wordcloud/sessions/") ||
        urlPath.startsWith("/api/word-cloud-sessions/") ||
        urlPath.startsWith("/api/public/word-cloud-sessions/")) &&
      !(
        method === "POST" &&
        (urlPath === "/api/wordcloud/sessions" ||
          urlPath === "/api/word-cloud-sessions" ||
          urlPath === "/api/public/word-cloud-sessions")
      );
    return { featureKey: "word_cloud", isActiveSession: isSessionInteraction };
  }

  return null;
}

export function registerGlobalFeatureApiGuard(
  app: FastifyInstance,
  featureAccess: FeatureAccessService,
): void {
  app.addHook("preHandler", async (request, reply) => {
    const urlPath =
      request.routeOptions.url ?? request.url.split("?")[0] ?? request.url;
    const match = matchApiRouteToFeature(request.method, urlPath);
    if (!match) return;

    const ctx = extractFeatureContext(request, {
      operation: match.operation,
      isActiveSession: match.isActiveSession,
    });
    const decision = featureAccess.resolveAccess(match.featureKey, ctx);
    if (!decision.allowed) {
      return sendFeatureDenied(reply, decision);
    }
  });
}
