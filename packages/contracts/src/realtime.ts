import { z } from "zod";
import { SessionRoleSchema } from "./session.js";

export const RealtimeEnvelopeSchema = z.object({
  id: z.string().uuid("Message ID must be a UUID"),
  sessionId: z.string().uuid("Session ID must be a UUID"),
  toolId: z.string().min(2),
  event: z.string().min(1),
  payload: z.unknown(),
  timestamp: z.number().int().positive(),
  version: z.number().int().nonnegative().default(1),
  producerRole: SessionRoleSchema,
});
export type RealtimeEnvelope = z.infer<typeof RealtimeEnvelopeSchema>;

export const RealtimeSystemEvents = {
  CONNECT: "system:connect",
  DISCONNECT: "system:disconnect",
  RECONNECT: "system:reconnect",
  SESSION_JOINED: "session:joined",
  SESSION_STATE_SYNC: "session:state_sync",
  SESSION_CLOSED: "session:closed",
  ERROR: "system:error",
  PING: "system:ping",
  PONG: "system:pong",
} as const;

export type RealtimeSystemEvent =
  (typeof RealtimeSystemEvents)[keyof typeof RealtimeSystemEvents];
