import {
  RealtimeEnvelope,
  RealtimeEnvelopeSchema,
  SessionRole,
} from "@meetstack/contracts";

export interface CreateEnvelopeOptions {
  sessionId: string;
  toolId: string;
  event: string;
  payload: unknown;
  producerRole: SessionRole;
  version?: number;
}

export function createRealtimeEnvelope(
  options: CreateEnvelopeOptions,
): RealtimeEnvelope {
  const envelope: RealtimeEnvelope = {
    id: globalThis.crypto.randomUUID(),
    sessionId: options.sessionId,
    toolId: options.toolId,
    event: options.event,
    payload: options.payload,
    timestamp: Date.now(),
    version: options.version ?? 1,
    producerRole: options.producerRole,
  };

  return RealtimeEnvelopeSchema.parse(envelope);
}

export function validateRealtimeEnvelope(data: unknown): RealtimeEnvelope {
  return RealtimeEnvelopeSchema.parse(data);
}
