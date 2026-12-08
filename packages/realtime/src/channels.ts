import { SessionRole } from "@meetstack/contracts";

export const RealtimeChannels = {
  /**
   * Main broadcast room for an entire session (all participants, hosts, and screens).
   */
  session: (sessionId: string): string => `session:${sessionId}`,

  /**
   * Role-segregated room inside a session (e.g. host-only, screen-only).
   */
  sessionRole: (sessionId: string, role: SessionRole): string =>
    `session:${sessionId}:${role}`,

  /**
   * Individual participant connection channel.
   */
  participant: (sessionId: string, participantId: string): string =>
    `session:${sessionId}:p:${participantId}`,
} as const;
